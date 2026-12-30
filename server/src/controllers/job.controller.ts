import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { CreateJobRequestSchema } from '../schemas/job.schema.js';
import { generateReportCsv, generateReportPdfBuffer } from '../services/export.service.js';
import { jobQueue } from '../services/jobQueue.service.js';
import { persistence } from '../services/persistence.service.js';
import { estimateAnalysisCost } from '../utils/costEstimator.js';

export async function createJob(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const body = CreateJobRequestSchema.parse(req.body);
    const video = await persistence.getVideo(body.videoId);
    if (!video) {
      res.status(404).json({ error: `Video "${body.videoId}" not found.` });
      return;
    }

    if (
      body.rubric.rules.length === 0 &&
      !body.rubric.naturalLanguageGuidelines.trim()
    ) {
      res.status(400).json({
        error: 'Client rubric must include at least one structured rule or natural-language guideline.',
      });
      return;
    }

    const config = {
      provider: body.config?.provider ?? 'auto',
      model: body.config?.model || env.GEMINI_MODEL,
      complexModel: body.config?.complexModel || env.GEMINI_COMPLEX_MODEL,
      chunkDurationSec: body.config?.chunkDurationSec ?? env.CHUNK_DURATION_SEC,
      chunkOverlapSec: body.config?.chunkOverlapSec ?? env.CHUNK_OVERLAP_SEC,
      frameIntervalSec: body.config?.frameIntervalSec ?? env.FRAME_INTERVAL_SEC,
      maxFramesPerChunk: body.config?.maxFramesPerChunk ?? env.MAX_FRAMES_PER_CHUNK,
      enableAudioAnalysis: body.config?.enableAudioAnalysis ?? true,
      enableVisualAnalysis: body.config?.enableVisualAnalysis ?? true,
      enableCaptionAnalysis: body.config?.enableCaptionAnalysis ?? true,
      enableContextualAnalysis: body.config?.enableContextualAnalysis ?? true,
      enableAiConsolidation: body.config?.enableAiConsolidation ?? true,
      externalSubtitleText: body.config?.externalSubtitleText,
      externalSubtitleFormat: body.config?.externalSubtitleFormat,
    };

    const job = await jobQueue.enqueueJob(video, body.rubric, config);
    res.status(201).json({ job });
  } catch (err) {
    next(err);
  }
}

export async function listJobs(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const jobs = await persistence.listJobs();
    res.json({ jobs });
  } catch (err) {
    next(err);
  }
}

export async function getJob(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const job = await persistence.getJob(String(req.params.jobId));
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json({ job });
  } catch (err) {
    next(err);
  }
}

export async function streamJobEvents(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const jobId = String(req.params.jobId);
    const job = await persistence.getJob(jobId);
    if (!job) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const send = (payload: unknown) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    send(job);

    if (
      job.status === 'completed' ||
      job.status === 'completed_with_warnings' ||
      job.status === 'failed' ||
      job.status === 'cancelled'
    ) {
      res.end();
      return;
    }

    const listener = (updated: typeof job) => {
      send(updated);
      if (
        updated.status === 'completed' ||
        updated.status === 'completed_with_warnings' ||
        updated.status === 'failed' ||
        updated.status === 'cancelled'
      ) {
        jobQueue.off(`job:${jobId}`, listener);
        res.end();
      }
    };

    const heartbeat = setInterval(() => {
      res.write(': keepalive\n\n');
    }, 15000);

    jobQueue.on(`job:${jobId}`, listener);
    req.on('close', () => {
      clearInterval(heartbeat);
      jobQueue.off(`job:${jobId}`, listener);
    });
  } catch (err) {
    next(err);
  }
}

export async function cancelJob(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const updated = await jobQueue.cancelJob(String(req.params.jobId));
    if (!updated) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json({ job: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteJob(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const ok = await persistence.deleteJobAndReport(String(req.params.jobId));
    if (!ok) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
}

export async function getReportByJob(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const report = await persistence.getReportByJobId(String(req.params.jobId));
    if (!report) {
      res.status(404).json({ error: 'Report not found for this job.' });
      return;
    }
    res.json({ report });
  } catch (err) {
    next(err);
  }
}

export async function exportReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const format = String(req.query.format || 'json').toLowerCase();
    const report = await persistence.getReportByJobId(String(req.params.jobId));
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }

    const baseName = `qc-report-${report.reportId}`;
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.csv"`);
      res.send(generateReportCsv(report));
      return;
    }
    if (format === 'pdf') {
      const pdfBuf = await generateReportPdfBuffer(report);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.pdf"`);
      res.send(pdfBuf);
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${baseName}.json"`);
    res.send(JSON.stringify(report, null, 2));
  } catch (err) {
    next(err);
  }
}

const EstimateSchema = z.object({
  model: z.string().optional(),
  durationSec: z.number().min(1).max(3600),
  chunkDurationSec: z.number().min(15).max(300).default(60),
  chunkOverlapSec: z.number().min(0).max(15).default(3),
  frameIntervalSec: z.number().min(0.5).max(15).default(2),
  maxFramesPerChunk: z.number().min(4).max(60).default(24),
  hasAudio: z.boolean().default(true),
  enableCaptionAnalysis: z.boolean().default(true),
  enableContextualAnalysis: z.boolean().default(true),
});

export function estimateJobCost(req: Request, res: Response, next: NextFunction): void {
  try {
    const parsed = EstimateSchema.parse(req.body);
    const estimate = estimateAnalysisCost({
      model: parsed.model || env.GEMINI_MODEL,
      durationSec: parsed.durationSec,
      chunkDurationSec: parsed.chunkDurationSec,
      chunkOverlapSec: parsed.chunkOverlapSec,
      frameIntervalSec: parsed.frameIntervalSec,
      maxFramesPerChunk: parsed.maxFramesPerChunk,
      hasAudio: parsed.hasAudio,
      enableCaptionAnalysis: parsed.enableCaptionAnalysis,
      enableContextualAnalysis: parsed.enableContextualAnalysis,
    });
    res.json({ estimate });
  } catch (err) {
    next(err);
  }
}
