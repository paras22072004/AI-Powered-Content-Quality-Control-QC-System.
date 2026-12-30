import { EventEmitter } from 'node:events';
import { v4 as uuidv4 } from 'uuid';
import type { AnalysisJob, JobConfig, JobStageRecord, PipelineStage } from '../schemas/job.schema.js';
import type { ClientRubric } from '../schemas/rubric.schema.js';
import type { VideoMetadata } from '../schemas/report.schema.js';
import { persistence } from './persistence.service.js';
import { runVideoQcPipeline } from './pipeline.service.js';

const INITIAL_STAGES: JobStageRecord[] = [
  { stage: 'uploading', status: 'completed', message: 'Video uploaded and validated.' },
  { stage: 'metadata_extraction', status: 'pending', message: 'Waiting to inspect metadata.' },
  { stage: 'video_preprocessing', status: 'pending', message: 'Waiting for preprocessing.' },
  { stage: 'audio_analysis', status: 'pending', message: 'Waiting for audio analysis.' },
  { stage: 'visual_analysis', status: 'pending', message: 'Waiting for visual analysis.' },
  { stage: 'caption_analysis', status: 'pending', message: 'Waiting for caption analysis.' },
  { stage: 'context_analysis', status: 'pending', message: 'Waiting for context analysis.' },
  { stage: 'consolidation', status: 'pending', message: 'Waiting for consolidation.' },
  { stage: 'report_generation', status: 'pending', message: 'Waiting for report generation.' },
];

class JobQueueService extends EventEmitter {
  private abortControllers = new Map<string, AbortController>();
  private queue: string[] = [];
  private active = 0;
  private readonly maxConcurrentJobs = 2;

  async enqueueJob(video: VideoMetadata, rubric: ClientRubric, config: JobConfig): Promise<AnalysisJob> {
    const job: AnalysisJob = {
      id: `job-${uuidv4().slice(0, 10)}`,
      videoId: video.id,
      video,
      rubric,
      config,
      status: 'queued',
      currentStage: 'queued',
      progressPct: 4,
      stages: INITIAL_STAGES.map((s) => ({ ...s })),
      logs: [
        {
          timestamp: new Date().toISOString(),
          level: 'info',
          stage: 'queued',
          message: `Job queued for "${video.originalFilename}" using rubric "${rubric.name}".`,
        },
      ],
      createdAt: new Date().toISOString(),
    };

    await persistence.saveJob(job);
    this.queue.push(job.id);
    this.emitUpdate(job);
    void this.drain();
    return job;
  }

  private async drain(): Promise<void> {
    while (this.active < this.maxConcurrentJobs && this.queue.length > 0) {
      const nextId = this.queue.shift()!;
      this.active += 1;
      void this.executeJob(nextId).finally(() => {
        this.active -= 1;
        void this.drain();
      });
    }
  }

  private updateStageRecord(
    job: AnalysisJob,
    stage: PipelineStage,
    patch: Partial<JobStageRecord>
  ): void {
    const existing = job.stages.find((s) => s.stage === stage);
    if (existing) {
      Object.assign(existing, patch);
    }
  }

  private emitUpdate(job: AnalysisJob): void {
    this.emit(`job:${job.id}`, job);
  }

  private async executeJob(jobId: string): Promise<void> {
    const job = await persistence.getJob(jobId);
    if (!job || job.status === 'cancelled') return;

    const controller = new AbortController();
    this.abortControllers.set(jobId, controller);

    job.status = 'running';
    job.startedAt = new Date().toISOString();
    await persistence.saveJob(job);
    this.emitUpdate(job);

    try {
      const report = await runVideoQcPipeline(
        job,
        {
          onStageStart: async (stage, message, progressPct) => {
            job.currentStage = stage;
            job.progressPct = Math.max(job.progressPct, progressPct);
            this.updateStageRecord(job, stage, {
              status: 'in_progress',
              message,
              startedAt: new Date().toISOString(),
            });
            job.logs.push({ timestamp: new Date().toISOString(), level: 'info', stage, message });
            await persistence.saveJob(job);
            this.emitUpdate(job);
          },
          onStageComplete: async (stage, status, message, progressPct) => {
            job.progressPct = Math.max(job.progressPct, progressPct);
            this.updateStageRecord(job, stage, {
              status,
              message,
              completedAt: new Date().toISOString(),
            });
            job.logs.push({
              timestamp: new Date().toISOString(),
              level: status === 'failed' ? 'error' : status === 'warning' ? 'warn' : 'info',
              stage,
              message,
            });
            await persistence.saveJob(job);
            this.emitUpdate(job);
          },
          onLog: async (level, stage, message) => {
            job.logs.push({ timestamp: new Date().toISOString(), level, stage, message });
            await persistence.saveJob(job);
            this.emitUpdate(job);
          },
        },
        controller.signal
      );

      await persistence.saveReport(report);
      const hasWarnings =
        report.unverifiedChecks.length > 0 ||
        report.analysisCoverage.some((c) => c.status === 'failed' || c.status === 'partial');

      job.status = hasWarnings ? 'completed_with_warnings' : 'completed';
      job.currentStage = job.status;
      job.progressPct = 100;
      job.reportId = report.reportId;
      job.completedAt = new Date().toISOString();
      job.summary = {
        complianceScore: report.complianceScore,
        finalRecommendation: report.finalRecommendation,
        totalViolations: report.totalViolations,
        isMockReport: report.isMockReport,
      };
      await persistence.saveJob(job);
      this.emitUpdate(job);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isCancel = controller.signal.aborted || msg.toLowerCase().includes('cancelled');
      job.status = isCancel ? 'cancelled' : 'failed';
      job.currentStage = job.status;
      job.error = isCancel ? 'Cancelled by user.' : msg;
      job.completedAt = new Date().toISOString();
      job.logs.push({
        timestamp: new Date().toISOString(),
        level: isCancel ? 'warn' : 'error',
        stage: job.currentStage,
        message: job.error,
      });
      await persistence.saveJob(job);
      this.emitUpdate(job);
    } finally {
      this.abortControllers.delete(jobId);
    }
  }

  async cancelJob(jobId: string): Promise<AnalysisJob | null> {
    const job = await persistence.getJob(jobId);
    if (!job) return null;

    const qIdx = this.queue.indexOf(jobId);
    if (qIdx !== -1) this.queue.splice(qIdx, 1);

    const ctrl = this.abortControllers.get(jobId);
    if (ctrl) ctrl.abort();

    if (job.status === 'queued' || job.status === 'running') {
      job.status = 'cancelled';
      job.currentStage = 'cancelled';
      job.error = 'Cancelled by user.';
      job.completedAt = new Date().toISOString();
      await persistence.saveJob(job);
      this.emitUpdate(job);
    }
    return job;
  }
}

export const jobQueue = new JobQueueService();
