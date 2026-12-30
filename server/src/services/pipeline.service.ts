import path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import { env, getDefaultProvider, hasGeminiKey } from '../config/env.js';
import { getModelPricing } from '../config/pricing.js';
import type { AnalysisJob, PipelineStage } from '../schemas/job.schema.js';
import type { QcReport, StageCoverage } from '../schemas/report.schema.js';
import {
  ConsolidationOutputSchema,
  ExecutiveSummaryOutputSchema,
  StageAudioOutputSchema,
  StageCaptionOutputSchema,
  StageContextualOutputSchema,
  StageVisualOutputSchema,
  type RawAiViolation,
  type TranscriptSegment,
  type Violation,
} from '../schemas/violation.schema.js';
import {
  captureThumbnail,
  extractChunkAudio,
  extractChunkFrames,
  extractEmbeddedSubtitles,
  probeVideoMetadata,
  runDeterministicMediaChecks,
  type ExtractedFrame,
} from './ffmpeg.service.js';
import { geminiService, UsageTracker } from './gemini.service.js';
import {
  mockAudioAnalysis,
  mockCaptionAnalysis,
  mockContextualAnalysis,
  mockVisualAnalysis,
} from './mockProvider.service.js';
import { persistence } from './persistence.service.js';
import { buildAudioAnalysisPrompt } from '../prompts/audioAnalysis.prompt.js';
import { buildVisualAnalysisPrompt } from '../prompts/visualAnalysis.prompt.js';
import { buildCaptionAnalysisPrompt } from '../prompts/captionAnalysis.prompt.js';
import { buildContextualAnalysisPrompt } from '../prompts/contextualAnalysis.prompt.js';
import { buildConsolidationPrompt } from '../prompts/consolidation.prompt.js';
import { buildReportSummaryPrompt } from '../prompts/reportSummary.prompt.js';
import { planVideoChunks } from '../utils/chunking.js';
import { mapWithConcurrency } from '../utils/concurrency.js';
import { calculateActualCostUsd } from '../utils/costEstimator.js';
import { deduplicateViolations, sortViolationsBySeverityAndTime } from '../utils/deduplication.js';
import { ensureDir, safeRemove } from '../utils/fileCleanup.js';
import { calculateComplianceScore } from '../utils/scoring.js';
import { findCaptionGaps, parseSubtitles, type SubtitleCue } from '../utils/subtitleParser.js';
import { clampRange, formatTimestampRange, mapChunkTimestampToGlobal } from '../utils/timestamp.js';

export interface PipelineEventCallback {
  onStageStart: (stage: PipelineStage, message: string, progressPct: number) => Promise<void>;
  onStageComplete: (
    stage: PipelineStage,
    status: 'completed' | 'warning' | 'skipped' | 'failed',
    message: string,
    progressPct: number
  ) => Promise<void>;
  onLog: (level: 'info' | 'warn' | 'error', stage: string, message: string) => Promise<void>;
}

function resolveEffectiveProvider(requested: 'auto' | 'gemini' | 'mock'): 'gemini' | 'mock' {
  if (requested === 'mock') {
    if (!env.ALLOW_MOCK_PROVIDER) {
      throw new Error('Mock demo provider is disabled by server configuration.');
    }
    return 'mock';
  }
  if (requested === 'gemini') {
    if (!hasGeminiKey()) {
      throw new Error(
        'Gemini provider selected, but GEMINI_API_KEY is not configured in .env.'
      );
    }
    return 'gemini';
  }
  const def = getDefaultProvider();
  if (def === 'gemini') return 'gemini';
  if (def === 'mock') return 'mock';
  throw new Error(
    'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to .env for real AI analysis, or explicitly select the Mock Demo provider for UI preview.'
  );
}

function convertRawViolationToGlobal(
  raw: RawAiViolation,
  params: {
    chunkOffsetSec: number;
    totalDurationSec: number;
    detectionMethod: Violation['detectionMethod'];
    isMock: boolean;
    forceDeterministic?: boolean;
  }
): Violation {
  const mappedStart = mapChunkTimestampToGlobal(raw.startTimeSec, params.chunkOffsetSec, params.totalDurationSec);
  const mappedEnd = mapChunkTimestampToGlobal(
    Math.max(raw.startTimeSec, raw.endTimeSec),
    params.chunkOffsetSec,
    params.totalDurationSec
  );
  const clamped = clampRange(mappedStart, mappedEnd, params.totalDurationSec);

  // Separate AI confidence from deterministic verification status
  let verificationStatus: Violation['verificationStatus'] = 'needs_review';
  if (params.forceDeterministic) {
    verificationStatus = 'confirmed';
  } else if (params.isMock) {
    verificationStatus = 'needs_review';
  } else if (raw.isObservedEvidence && raw.confidenceScore >= 0.8 && raw.confidenceLevel === 'high') {
    verificationStatus = 'confirmed';
  } else if (raw.isObservedEvidence && raw.confidenceScore >= 0.55) {
    verificationStatus = 'likely';
  }

  return {
    id: `v-${uuidv4().slice(0, 8)}`,
    guidelineId: raw.guidelineId || 'unmapped',
    category: raw.category,
    title: raw.title.slice(0, 200),
    description: raw.description.slice(0, 2000),
    startTimeSec: clamped.startTimeSec,
    endTimeSec: clamped.endTimeSec,
    timestampLabel: formatTimestampRange(clamped.startTimeSec, clamped.endTimeSec),
    severity: raw.severity,
    confidenceLevel: raw.confidenceLevel,
    confidenceScore: Number(raw.confidenceScore.toFixed(2)),
    evidenceType: raw.evidenceType,
    evidenceDescription: raw.evidenceDescription.slice(0, 2000),
    evidenceExcerpt: raw.evidenceExcerpt?.slice(0, 1000),
    recommendedCorrection: raw.recommendedCorrection.slice(0, 1500),
    detectionMethod: params.isMock && !params.forceDeterministic ? 'mock_demo_provider' : params.detectionMethod,
    verificationStatus,
    isDeterministic: Boolean(params.forceDeterministic),
    uncertaintyNote: raw.uncertaintyNote?.slice(0, 800),
  };
}

export async function runVideoQcPipeline(
  job: AnalysisJob,
  events: PipelineEventCallback,
  abortSignal: AbortSignal
): Promise<QcReport> {
  const startWall = Date.now();
  const provider = resolveEffectiveProvider(job.config.provider);
  const isMock = provider === 'mock';
  const activeModel = job.config.model || env.GEMINI_MODEL;
  const complexModel = job.config.complexModel || env.GEMINI_COMPLEX_MODEL;
  const usageTracker = new UsageTracker();

  const videoPath = persistence.getVideoFilePath(job.video);
  const jobTempDir = path.join(env.TEMP_DIR, `job-${job.id}`);
  const jobThumbDir = path.join(persistence.thumbnailsDir, job.id);
  await ensureDir(jobTempDir);
  await ensureDir(jobThumbDir);

  const coverage: StageCoverage[] = [];
  const unverifiedChecks: string[] = [];
  const limitations: string[] = [
    'AI-reported confidence scores are qualitative model heuristics, not mathematically calibrated probabilities.',
    'Visual analysis inspects adaptively sampled frames; very brief (<1-2s) flashes between sampled frames may be missed.',
    'Human editorial/legal review is required before publishing high-risk or regulated campaigns.',
  ];

  if (isMock) {
    limitations.unshift(
      'MOCK DEMO MODE ACTIVE: No Gemini API calls were executed. AI-stage findings are placeholders for UI preview only; FFmpeg metadata & deterministic technical checks are real.'
    );
    unverifiedChecks.push(
      'Real AI audio transcription, visual logo/object analysis, caption accuracy comparison, and semantic claim verification were skipped (Mock Demo mode).'
    );
  }

  const candidateViolations: Violation[] = [];
  const allTranscript: TranscriptSegment[] = [];
  const visualNotes: string[] = [];
  const deterministicNotes: string[] = [];
  let brandLogoGloballyDetected: boolean | null = null;
  let ctaGloballyDetected: boolean | null = null;
  let captionSource: QcReport['captionSource'] = 'none';
  let subtitleText: string | null = null;
  let subtitleCues: SubtitleCue[] = [];
  let transcriptStatus = job.video.hasAudio ? 'not_available' : 'not_available';
  let totalFramesAnalyzed = 0;

  try {
    const checkAbort = () => {
      if (abortSignal.aborted) throw new Error('Job cancelled by user.');
    };

    // --- Stage: Metadata verification ---
    await events.onStageStart('metadata_extraction', 'Verifying video metadata via FFprobe...', 8);
    const tMeta = Date.now();
    const freshMeta = await probeVideoMetadata(videoPath, {
      id: job.video.id,
      originalFilename: job.video.originalFilename,
      storedFilename: job.video.storedFilename,
      mimeType: job.video.mimeType,
      sizeBytes: job.video.sizeBytes,
    });
    await events.onStageComplete(
      'metadata_extraction',
      'completed',
      `${freshMeta.durationSec}s • ${freshMeta.width}×${freshMeta.height} • ${freshMeta.frameRate} fps • Audio: ${freshMeta.hasAudio ? freshMeta.audioCodec : 'none'}`,
      12
    );
    checkAbort();

    // --- Stage 1: Preprocessing + Deterministic FFmpeg Checks ---
    await events.onStageStart(
      'video_preprocessing',
      'Chunking video, extracting compressed audio/frames, and running deterministic checks...',
      18
    );
    const tPrep = Date.now();
    const chunks = planVideoChunks(
      freshMeta.durationSec,
      job.config.chunkDurationSec,
      job.config.chunkOverlapSec
    );
    await events.onLog(
      'info',
      'video_preprocessing',
      `Planned ${chunks.length} chunk(s) (chunk=${job.config.chunkDurationSec}s, overlap=${job.config.chunkOverlapSec}s, interval=${job.config.frameIntervalSec}s)`
    );

    const chunkAssets = new Map<number, { audioPath: string | null; frames: ExtractedFrame[] }>();

    // Extract frames & audio per chunk sequentially to avoid CPU thrashing
    for (const chunk of chunks) {
      checkAbort();
      const framesDir = path.join(jobTempDir, `frames_${chunk.index}`);
      const frames = await extractChunkFrames(
        videoPath,
        framesDir,
        chunk,
        job.config.frameIntervalSec,
        job.config.maxFramesPerChunk
      );
      totalFramesAnalyzed += frames.length;

      let audioPath: string | null = null;
      if (freshMeta.hasAudio && job.config.enableAudioAnalysis) {
        audioPath = path.join(jobTempDir, `audio_${chunk.index}.mp3`);
        try {
          await extractChunkAudio(videoPath, audioPath, chunk.startSec, chunk.durationSec);
        } catch (err) {
          audioPath = null;
          await events.onLog(
            'warn',
            'video_preprocessing',
            `Audio extraction failed for chunk ${chunk.index + 1}: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }
      chunkAssets.set(chunk.index, { audioPath, frames });
    }

    // Check external or embedded subtitles
    if (job.config.externalSubtitleText?.trim()) {
      captionSource = job.config.externalSubtitleFormat === 'vtt' ? 'uploaded_vtt' : 'uploaded_srt';
      subtitleText = job.config.externalSubtitleText.trim();
      subtitleCues = parseSubtitles(subtitleText, job.config.externalSubtitleFormat);
      await events.onLog(
        'info',
        'video_preprocessing',
        `Loaded ${subtitleCues.length} subtitle cues from uploaded ${captionSource.toUpperCase()} file.`
      );
    } else if (freshMeta.embeddedSubtitleStreams.length > 0) {
      const firstSub = freshMeta.embeddedSubtitleStreams[0];
      const extracted = await extractEmbeddedSubtitles(
        videoPath,
        firstSub.index,
        path.join(jobTempDir, 'embedded.srt')
      );
      if (extracted) {
        captionSource = 'embedded';
        subtitleText = extracted;
        subtitleCues = parseSubtitles(extracted, 'srt');
        await events.onLog(
          'info',
          'video_preprocessing',
          `Extracted embedded subtitle track (${firstSub.codec}) with ${subtitleCues.length} cue(s).`
        );
      }
    }

    coverage.push({
      stage: 'preprocessing',
      status: 'completed',
      message: `Created ${chunks.length} chunk(s), extracted ${totalFramesAnalyzed} adaptive frames.`,
      durationMs: Date.now() - tPrep,
    });

    // Deterministic technical checks
    const tDet = Date.now();
    const detSignals = await runDeterministicMediaChecks(videoPath, freshMeta);
    for (const sig of detSignals) {
      deterministicNotes.push(`${sig.type} [${sig.startTimeSec}s-${sig.endTimeSec}s]: ${sig.description}`);

      const matchingRule =
        sig.type === 'missing_audio' || sig.type === 'prolonged_silence'
          ? job.rubric.rules.find((r) => r.category === 'audio_quality')
          : job.rubric.rules.find((r) => r.category === 'visual_quality');

      // Only elevate to violation if matching rule exists or it is a clear technical defect
      const sev =
        sig.type === 'missing_audio'
          ? matchingRule?.severity ?? 'high'
          : sig.type === 'black_frame'
          ? matchingRule?.severity ?? 'medium'
          : matchingRule?.severity ?? 'low';

      candidateViolations.push({
        id: `v-${uuidv4().slice(0, 8)}`,
        guidelineId: matchingRule?.id ?? 'technical-quality',
        category: sig.type === 'missing_audio' || sig.type === 'prolonged_silence' ? 'audio_quality' : 'visual_quality',
        title:
          sig.type === 'missing_audio'
            ? 'Missing audio stream'
            : sig.type === 'prolonged_silence'
            ? 'Prolonged silence detected'
            : sig.type === 'black_frame'
            ? 'Black video frames detected'
            : 'Static/frozen video segment detected',
        description: sig.description,
        startTimeSec: sig.startTimeSec,
        endTimeSec: sig.endTimeSec,
        timestampLabel: formatTimestampRange(sig.startTimeSec, sig.endTimeSec),
        severity: sev,
        confidenceLevel: 'high',
        confidenceScore: 0.99,
        evidenceType: 'technical',
        evidenceDescription: sig.description,
        recommendedCorrection:
          sig.type === 'missing_audio'
            ? 'Verify whether video is intended to be silent; otherwise re-export with an active audio stream.'
            : sig.type === 'prolonged_silence'
            ? 'Check timeline for unintended audio dropout, muted track, or excessive dead air.'
            : sig.type === 'black_frame'
            ? 'Trim unintended black leader/gap or verify transition timing.'
            : 'Verify whether the still hold is an intentional title card or an encoding/export freeze.',
        detectionMethod: 'deterministic_ffmpeg',
        verificationStatus: 'confirmed',
        isDeterministic: true,
      });
    }

    coverage.push({
      stage: 'deterministic_checks',
      status: 'completed',
      message: `FFmpeg technical scan completed (${detSignals.length} signal(s) found).`,
      durationMs: Date.now() - tDet,
    });

    await events.onStageComplete(
      'video_preprocessing',
      'completed',
      `Preprocessed ${chunks.length} chunk(s), ${totalFramesAnalyzed} frames, ${detSignals.length} technical signal(s)`,
      30
    );
    checkAbort();

    // --- Stage 2: Audio & Speech Analysis ---
    const tAudio = Date.now();
    if (!job.config.enableAudioAnalysis) {
      coverage.push({ stage: 'audio_analysis', status: 'skipped', message: 'Disabled in run configuration.', durationMs: 0 });
      unverifiedChecks.push('Audio & speech analysis was disabled by user configuration.');
      await events.onStageComplete('audio_analysis', 'skipped', 'Disabled in config', 46);
    } else if (!freshMeta.hasAudio) {
      coverage.push({ stage: 'audio_analysis', status: 'skipped', message: 'Video contains no audio stream.', durationMs: 0 });
      unverifiedChecks.push('Spoken dialogue, restricted spoken claims, and audio language rules could not be checked (no audio stream).');
      await events.onStageComplete('audio_analysis', 'warning', 'Skipped — video has no audio track', 46);
    } else {
      await events.onStageStart('audio_analysis', `Analyzing audio across ${chunks.length} chunk(s)...`, 34);
      let failedChunks = 0;
      let sawConfirmed = false;
      let sawLowConf = false;
      let sawSpeech = false;

      await mapWithConcurrency(chunks, env.MAX_CONCURRENCY, async (chunk) => {
        checkAbort();
        const assets = chunkAssets.get(chunk.index);
        if (!assets?.audioPath) {
          failedChunks += 1;
          return;
        }
        try {
          const result = isMock
            ? mockAudioAnalysis(job.rubric, chunk.durationSec, chunk.offsetSec, freshMeta.hasAudio)
            : await geminiService.generateStructuredJson({
                stage: 'audio_analysis',
                model: activeModel,
                prompt: buildAudioAnalysisPrompt({
                  rubric: job.rubric,
                  chunkDurationSec: chunk.durationSec,
                  chunkIndex: chunk.index,
                  chunkStartGlobalSec: chunk.offsetSec,
                }),
                media: [{ filePath: assets.audioPath, mimeType: 'audio/mp3' }],
                schema: StageAudioOutputSchema,
                usageTracker,
                signal: abortSignal,
              });

          if (result.transcriptStatus === 'confirmed') sawConfirmed = true;
          if (result.transcriptStatus === 'low_confidence' || result.transcriptStatus === 'partial') sawLowConf = true;
          if (result.transcriptSegments.length > 0) sawSpeech = true;

          for (const seg of result.transcriptSegments) {
            allTranscript.push({
              ...seg,
              startTimeSec: mapChunkTimestampToGlobal(seg.startTimeSec, chunk.offsetSec, freshMeta.durationSec),
              endTimeSec: mapChunkTimestampToGlobal(seg.endTimeSec, chunk.offsetSec, freshMeta.durationSec),
            });
          }

          for (const rv of result.violations) {
            candidateViolations.push(
              convertRawViolationToGlobal(rv, {
                chunkOffsetSec: chunk.offsetSec,
                totalDurationSec: freshMeta.durationSec,
                detectionMethod: 'ai_audio_analysis',
                isMock,
              })
            );
          }

          for (const note of result.insufficientEvidenceNotes) {
            unverifiedChecks.push(`[Audio chunk ${chunk.index + 1}] ${note}`);
          }
        } catch (err) {
          failedChunks += 1;
          const msg = err instanceof Error ? err.message : String(err);
          await events.onLog('error', 'audio_analysis', `Chunk ${chunk.index + 1} failed: ${msg}`);
          unverifiedChecks.push(`Audio analysis failed on chunk ${chunk.index + 1} (${chunk.startSec}s-${chunk.endSec}s): ${msg}`);
        }
      });

      allTranscript.sort((a, b) => a.startTimeSec - b.startTimeSec);
      transcriptStatus =
        failedChunks === chunks.length
          ? 'not_available'
          : !sawSpeech
          ? 'no_speech'
          : sawConfirmed && !sawLowConf
          ? 'confirmed'
          : sawLowConf
          ? 'low_confidence'
          : 'partial';

      const status = failedChunks === 0 ? 'completed' : failedChunks < chunks.length ? 'partial' : 'failed';
      coverage.push({
        stage: 'audio_analysis',
        status,
        message: `Analyzed ${chunks.length - failedChunks}/${chunks.length} chunk(s); ${allTranscript.length} transcript segment(s).`,
        durationMs: Date.now() - tAudio,
      });
      await events.onStageComplete(
        'audio_analysis',
        status === 'completed' ? 'completed' : status === 'partial' ? 'warning' : 'failed',
        `Transcript: ${transcriptStatus} (${allTranscript.length} segments)`,
        48
      );
    }
    checkAbort();

    // --- Stage 3: Visual Analysis ---
    const tVisual = Date.now();
    if (!job.config.enableVisualAnalysis) {
      coverage.push({ stage: 'visual_analysis', status: 'skipped', message: 'Disabled in run configuration.', durationMs: 0 });
      unverifiedChecks.push('Visual frame analysis was disabled by user configuration.');
      await events.onStageComplete('visual_analysis', 'skipped', 'Disabled in config', 66);
    } else {
      await events.onStageStart('visual_analysis', `Inspecting ${totalFramesAnalyzed} sampled frame(s) across ${chunks.length} chunk(s)...`, 52);
      let failedChunks = 0;

      await mapWithConcurrency(chunks, env.MAX_CONCURRENCY, async (chunk) => {
        checkAbort();
        const assets = chunkAssets.get(chunk.index);
        if (!assets || assets.frames.length === 0) {
          failedChunks += 1;
          return;
        }
        const isLastChunk = chunk.index === chunks.length - 1;
        try {
          const result = isMock
            ? mockVisualAnalysis(job.rubric, chunk.durationSec, isLastChunk, chunk.offsetSec)
            : await geminiService.generateStructuredJson({
                stage: 'visual_analysis',
                model: activeModel,
                prompt: buildVisualAnalysisPrompt({
                  rubric: job.rubric,
                  chunkDurationSec: chunk.durationSec,
                  chunkIndex: chunk.index,
                  chunkStartGlobalSec: chunk.offsetSec,
                  isLastChunk,
                  totalDurationSec: freshMeta.durationSec,
                  frameTimestampsLocal: assets.frames.map((f) => f.localTimeSec),
                }),
                media: assets.frames.map((f) => ({ filePath: f.filePath, mimeType: 'image/jpeg' })),
                schema: StageVisualOutputSchema,
                usageTracker,
                signal: abortSignal,
              });

          if (result.brandLogoDetected === true) brandLogoGloballyDetected = true;
          else if (result.brandLogoDetected === false && brandLogoGloballyDetected === null) {
            brandLogoGloballyDetected = false;
          }

          if (result.ctaDetected === true) ctaGloballyDetected = true;
          else if (result.ctaDetected === false && ctaGloballyDetected === null && isLastChunk) {
            ctaGloballyDetected = false;
          }

          for (const ev of result.observedEvents) {
            const gStart = mapChunkTimestampToGlobal(ev.startTimeSec, chunk.offsetSec, freshMeta.durationSec);
            const gEnd = mapChunkTimestampToGlobal(ev.endTimeSec, chunk.offsetSec, freshMeta.durationSec);
            visualNotes.push(
              `[${gStart.toFixed(1)}s-${gEnd.toFixed(1)}s] ${ev.summary}${ev.visibleText.length ? ` | Text: ${ev.visibleText.join(', ')}` : ''}${ev.detectedLogosOrBrands.length ? ` | Brands: ${ev.detectedLogosOrBrands.join(', ')}` : ''}`
            );
          }

          for (const rv of result.violations) {
            candidateViolations.push(
              convertRawViolationToGlobal(rv, {
                chunkOffsetSec: chunk.offsetSec,
                totalDurationSec: freshMeta.durationSec,
                detectionMethod: 'ai_visual_analysis',
                isMock,
              })
            );
          }

          for (const note of result.insufficientEvidenceNotes) {
            unverifiedChecks.push(`[Visual chunk ${chunk.index + 1}] ${note}`);
          }
        } catch (err) {
          failedChunks += 1;
          const msg = err instanceof Error ? err.message : String(err);
          await events.onLog('error', 'visual_analysis', `Chunk ${chunk.index + 1} failed: ${msg}`);
          unverifiedChecks.push(`Visual analysis failed on chunk ${chunk.index + 1}: ${msg}`);
        }
      });

      const status = failedChunks === 0 ? 'completed' : failedChunks < chunks.length ? 'partial' : 'failed';
      coverage.push({
        stage: 'visual_analysis',
        status,
        message: `Analyzed ${chunks.length - failedChunks}/${chunks.length} chunk(s), ${totalFramesAnalyzed} frames.`,
        durationMs: Date.now() - tVisual,
      });
      await events.onStageComplete(
        'visual_analysis',
        status === 'completed' ? 'completed' : status === 'partial' ? 'warning' : 'failed',
        `Inspected ${chunks.length - failedChunks}/${chunks.length} chunk(s)`,
        68
      );
    }
    checkAbort();

    // --- Stage 4: Caption & Subtitle Analysis ---
    const tCap = Date.now();
    const captionNotes: string[] = [];
    if (!job.config.enableCaptionAnalysis) {
      coverage.push({ stage: 'caption_analysis', status: 'skipped', message: 'Disabled in run configuration.', durationMs: 0 });
      unverifiedChecks.push('Caption and subtitle accuracy checks were disabled.');
      await events.onStageComplete('caption_analysis', 'skipped', 'Disabled in config', 78);
    } else {
      await events.onStageStart('caption_analysis', 'Verifying captions and subtitles against dialogue...', 72);
      try {
        // Deterministic subtitle gap detection if SRT/VTT available
        if (subtitleCues.length > 0) {
          const gaps = findCaptionGaps(subtitleCues, freshMeta.durationSec, 3.0);
          const capRule = job.rubric.rules.find((r) => r.category === 'caption_accuracy');
          for (const g of gaps) {
            // Flag deterministically when speech overlaps, OR when transcript is not fully confirmed
            const overlappingSpeech = allTranscript.some(
              (s) => s.startTimeSec < g.endTimeSec && s.endTimeSec > g.startTimeSec && s.text.trim().length > 0
            );
            const transcriptUnconfirmed = transcriptStatus !== 'confirmed';
            if (overlappingSpeech || allTranscript.length === 0 || transcriptUnconfirmed) {
              candidateViolations.push({
                id: `v-${uuidv4().slice(0, 8)}`,
                guidelineId: capRule?.id ?? 'caption-gap',
                category: 'caption_accuracy',
                title: `Missing caption segment (${g.gapSec.toFixed(1)}s gap)`,
                description: `Deterministic subtitle inspection detected a ${g.gapSec.toFixed(1)}s interval with no subtitle cue${overlappingSpeech ? ' while spoken dialogue was detected' : ''}.`,
                startTimeSec: g.startTimeSec,
                endTimeSec: g.endTimeSec,
                timestampLabel: formatTimestampRange(g.startTimeSec, g.endTimeSec),
                severity: capRule?.severity ?? 'medium',
                confidenceLevel: overlappingSpeech ? 'high' : 'medium',
                confidenceScore: overlappingSpeech ? 0.92 : 0.72,
                evidenceType: 'caption',
                evidenceDescription: `No ${captionSource.toUpperCase()} cue between ${g.startTimeSec.toFixed(1)}s and ${g.endTimeSec.toFixed(1)}s.`,
                recommendedCorrection: 'Add accurate synchronized captions for spoken words during this gap.',
                detectionMethod: 'deterministic_subtitle_diff',
                verificationStatus: overlappingSpeech ? 'confirmed' : 'needs_review',
                isDeterministic: true,
              });
            }
          }
        }

        // Send sample evenly-spaced frames (max 8) if no subtitle track exists for burned-in OCR check
        const ocrFrames: ExtractedFrame[] = [];
        if (!subtitleText && !isMock) {
          const allFrames = chunks.flatMap((c) => chunkAssets.get(c.index)?.frames ?? []);
          const step = Math.max(1, Math.floor(allFrames.length / 8));
          for (let i = 0; i < allFrames.length && ocrFrames.length < 8; i += step) {
            ocrFrames.push(allFrames[i]);
          }
        }

        const capResult = isMock
          ? mockCaptionAnalysis(job.rubric, subtitleCues, freshMeta.durationSec)
          : await geminiService.generateStructuredJson({
              stage: 'caption_analysis',
              model: activeModel,
              prompt: buildCaptionAnalysisPrompt({
                rubric: job.rubric,
                transcriptSegments: allTranscript,
                subtitleText,
                subtitleSource: captionSource,
                videoDurationSec: freshMeta.durationSec,
                hasFramesAttached: ocrFrames.length > 0,
              }),
              media: ocrFrames.map((f) => ({ filePath: f.filePath, mimeType: 'image/jpeg' })),
              schema: StageCaptionOutputSchema,
              usageTracker,
              signal: abortSignal,
            });

        if (capResult.extractedOnScreenCaptions.length > 0 && captionSource === 'none') {
          captionSource = 'on_screen_ocr';
        }
        captionNotes.push(`Status: ${capResult.captionVerificationStatus} (source=${captionSource})`);
        if (
          capResult.captionVerificationStatus === 'not_verifiable' ||
          capResult.captionVerificationStatus === 'partially_verifiable'
        ) {
          unverifiedChecks.push(
            `Caption accuracy marked "${capResult.captionVerificationStatus}" — verify captions manually.`
          );
        }
        for (const note of capResult.insufficientEvidenceNotes) {
          unverifiedChecks.push(`[Caption] ${note}`);
        }
        for (const rv of capResult.violations) {
          candidateViolations.push(
            convertRawViolationToGlobal(rv, {
              chunkOffsetSec: 0,
              totalDurationSec: freshMeta.durationSec,
              detectionMethod: 'ai_caption_analysis',
              isMock,
            })
          );
        }

        coverage.push({
          stage: 'caption_analysis',
          status: capResult.captionVerificationStatus === 'not_verifiable' ? 'partial' : 'completed',
          message: `Caption verification: ${capResult.captionVerificationStatus} (source: ${captionSource}).`,
          durationMs: Date.now() - tCap,
        });
        await events.onStageComplete(
          'caption_analysis',
          capResult.captionVerificationStatus === 'not_verifiable' ? 'warning' : 'completed',
          `${capResult.captionVerificationStatus} (${captionSource})`,
          80
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        unverifiedChecks.push(`Caption analysis failed: ${msg}`);
        coverage.push({ stage: 'caption_analysis', status: 'failed', message: msg, durationMs: Date.now() - tCap });
        await events.onStageComplete('caption_analysis', 'failed', msg, 80);
      }
    }
    checkAbort();

    // --- Stage 5: Contextual & Semantic Analysis ---
    const tCtx = Date.now();
    if (!job.config.enableContextualAnalysis) {
      coverage.push({ stage: 'contextual_analysis', status: 'skipped', message: 'Disabled in run configuration.', durationMs: 0 });
      await events.onStageComplete('context_analysis', 'skipped', 'Disabled in config', 87);
    } else {
      await events.onStageStart('context_analysis', 'Running cross-modal contextual & claim analysis...', 83);
      try {
        let ctxResult;
        if (isMock) {
          ctxResult = mockContextualAnalysis();
        } else {
          const ctxPrompt = buildContextualAnalysisPrompt({
            rubric: job.rubric,
            videoDurationSec: freshMeta.durationSec,
            transcriptSegments: allTranscript,
            visualSummary: visualNotes.join('\n'),
            captionSummary: captionNotes.join('\n'),
            brandLogoGloballyDetected,
            ctaGloballyDetected,
            deterministicNotes,
          });
          try {
            ctxResult = await geminiService.generateStructuredJson({
              stage: 'contextual_analysis',
              model: complexModel,
              prompt: ctxPrompt,
              schema: StageContextualOutputSchema,
              usageTracker,
              signal: abortSignal,
            });
          } catch (primaryErr) {
            if (complexModel === activeModel || abortSignal.aborted) {
              throw primaryErr;
            }
            const errMsg = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
            await events.onLog(
              'warn',
              'context_analysis',
              `Model ${complexModel} failed (${errMsg.slice(0, 140)}). Falling back to ${activeModel}.`
            );
            ctxResult = await geminiService.generateStructuredJson({
              stage: 'contextual_analysis',
              model: activeModel,
              prompt: ctxPrompt,
              schema: StageContextualOutputSchema,
              usageTracker,
              signal: abortSignal,
            });
          }
        }

        for (const rv of ctxResult.violations) {
          candidateViolations.push(
            convertRawViolationToGlobal(rv, {
              chunkOffsetSec: 0,
              totalDurationSec: freshMeta.durationSec,
              detectionMethod: 'ai_contextual_analysis',
              isMock,
            })
          );
        }
        for (const note of ctxResult.insufficientEvidenceNotes) {
          unverifiedChecks.push(`[Context] ${note}`);
        }
        coverage.push({
          stage: 'contextual_analysis',
          status: 'completed',
          message: 'Cross-modal narrative and compliance verification completed.',
          durationMs: Date.now() - tCtx,
        });
        await events.onStageComplete('context_analysis', 'completed', 'Cross-modal check finished', 88);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        unverifiedChecks.push(`Contextual analysis failed: ${msg}`);
        coverage.push({ stage: 'contextual_analysis', status: 'failed', message: msg, durationMs: Date.now() - tCtx });
        await events.onStageComplete('context_analysis', 'failed', msg, 88);
      }
    }
    checkAbort();

    // --- Stage 6: Violation Consolidation ---
    const tCons = Date.now();
    await events.onStageStart('consolidation', 'Deduplicating, merging, and ranking findings...', 91);

    let finalViolations = deduplicateViolations(candidateViolations, 2.5);

    if (!isMock && job.config.enableAiConsolidation && finalViolations.length > 1) {
      try {
        const cons = await geminiService.generateStructuredJson({
          stage: 'consolidation',
          model: activeModel,
          prompt: buildConsolidationPrompt(job.rubric, finalViolations),
          schema: ConsolidationOutputSchema,
          usageTracker,
          signal: abortSignal,
        });

        const byId = new Map(finalViolations.map((v) => [v.id, v]));
        const consumed = new Set<string>();
        const refined: Violation[] = [];

        for (const dec of cons.decisions) {
          const sources = dec.sourceIds.map((id) => byId.get(id)).filter((x): x is Violation => Boolean(x));
          if (sources.length === 0) continue;

          if (dec.action === 'drop_duplicate' || dec.action === 'drop_contradictory' || dec.action === 'drop_unsubstantiated') {
            // Never drop deterministic checks unless exact duplicate
            for (const s of sources) {
              if (s.isDeterministic && dec.action !== 'drop_duplicate') {
                refined.push(s);
              }
              consumed.add(s.id);
            }
            continue;
          }

          // Always promote a deterministic finding to primary so exact intervals & verification flags are preserved
          const primary = sources.find((s) => s.isDeterministic) ?? sources[0];
          for (const s of sources) consumed.add(s.id);

          const startTimeSec = primary.isDeterministic
            ? primary.startTimeSec
            : Math.min(...sources.map((s) => s.startTimeSec));
          const endTimeSec = primary.isDeterministic
            ? primary.endTimeSec
            : Math.max(...sources.map((s) => s.endTimeSec));
          refined.push({
            ...primary,
            title: dec.refinedTitle || primary.title,
            description: dec.refinedDescription || primary.description,
            recommendedCorrection: dec.refinedRecommendation || primary.recommendedCorrection,
            severity: dec.refinedSeverity || primary.severity,
            verificationStatus: primary.isDeterministic
              ? primary.verificationStatus
              : dec.refinedVerificationStatus || primary.verificationStatus,
            startTimeSec,
            endTimeSec,
            timestampLabel: formatTimestampRange(startTimeSec, endTimeSec),
            mergedFromIds: sources.length > 1 ? sources.map((s) => s.id) : primary.mergedFromIds,
            detectionMethod: primary.isDeterministic ? primary.detectionMethod : 'ai_consolidated',
          });
        }

        // Preserve any untouched items
        for (const v of finalViolations) {
          if (!consumed.has(v.id)) refined.push(v);
        }

        finalViolations = sortViolationsBySeverityAndTime(deduplicateViolations(refined, 2.0));
      } catch (err) {
        await events.onLog(
          'warn',
          'consolidation',
          `AI consolidation skipped (falling back to deterministic dedupe): ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }

    coverage.push({
      stage: 'consolidation',
      status: 'completed',
      message: `Consolidated ${candidateViolations.length} raw candidate(s) into ${finalViolations.length} finding(s).`,
      durationMs: Date.now() - tCons,
    });
    await events.onStageComplete('consolidation', 'completed', `${finalViolations.length} consolidated finding(s)`, 94);

    // --- Stage 7: Report Generation & Evidence Thumbnails ---
    await events.onStageStart('report_generation', 'Capturing evidence thumbnails and compiling report...', 96);

    // Capture evidence thumbnails for visual/contextual/caption/technical violations (cap 20 to keep fast)
    for (const v of finalViolations.slice(0, 20)) {
      if (v.evidenceType === 'audio') continue;
      const thumbFile = `${v.id}.jpg`;
      const thumbPath = path.join(jobThumbDir, thumbFile);
      const captureAt = Math.min(freshMeta.durationSec - 0.1, Math.max(0, (v.startTimeSec + v.endTimeSec) / 2));
      const captured = await captureThumbnail(videoPath, thumbPath, captureAt);
      if (captured) {
        v.evidenceThumbnailUrl = `/api/media/thumbnails/${job.id}/${thumbFile}`;
      }
    }

    const mandatoryIds = new Set(job.rubric.rules.filter((r) => r.mandatory).map((r) => r.id));
    const uniqueUnverified = Array.from(new Set(unverifiedChecks));
    const scoring = calculateComplianceScore(finalViolations, {
      mandatoryGuidelineIds: mandatoryIds,
      hasUnverifiedChecks: uniqueUnverified.length > 0,
    });

    const violationsBySeverity = { critical: 0, high: 0, medium: 0, low: 0 };
    const violationsByCategory: Record<string, number> = {};
    for (const v of finalViolations) {
      violationsBySeverity[v.severity] += 1;
      violationsByCategory[v.category] = (violationsByCategory[v.category] ?? 0) + 1;
    }

    // Executive summary
    let executiveSummary = isMock
      ? `Mock Demo Report generated for "${freshMeta.originalFilename}". Real FFmpeg metadata extraction and deterministic technical checks completed (${detSignals.length} signal(s)), while AI stages produced labeled demo placeholders because Mock Demo Mode was selected.`
      : `Automated QC analyzed "${freshMeta.originalFilename}" (${freshMeta.durationSec}s) against "${job.rubric.name}" and found ${finalViolations.length} issue(s), resulting in a compliance score of ${scoring.complianceScore}/100 (${scoring.finalRecommendation.replace('_', ' ').toUpperCase()}).`;
    let keyRisks: string[] = [];
    let prioritizedActions: string[] = [];

    if (!isMock) {
      try {
        const sumOut = await geminiService.generateStructuredJson({
          stage: 'report_summary',
          model: activeModel,
          prompt: buildReportSummaryPrompt({
            rubric: job.rubric,
            videoFilename: freshMeta.originalFilename,
            durationSec: freshMeta.durationSec,
            complianceScore: scoring.complianceScore,
            finalRecommendation: scoring.finalRecommendation,
            violations: finalViolations,
            unverifiedChecks: uniqueUnverified,
          }),
          schema: ExecutiveSummaryOutputSchema,
          usageTracker,
          signal: abortSignal,
        });
        executiveSummary = sumOut.executiveSummary;
        keyRisks = sumOut.keyRisks;
        prioritizedActions = sumOut.prioritizedActions;
      } catch {
        // Fallback summary already prepared
      }
    }

    // Cost calculation strictly from actual reported usageMetadata
    let estimatedCostUsd: number | null = isMock ? 0 : 0;
    let pricingNote = isMock
      ? 'Mock Demo mode — $0.00 (no Gemini API calls made).'
      : 'Calculated from actual API usageMetadata tokens.';

    if (!isMock) {
      let allKnown = true;
      let totalUsd = 0;
      const usedModels = new Set<string>();
      for (const st of Object.values(usageTracker.byStage)) {
        usedModels.add(st.model);
        const cost = calculateActualCostUsd(st.model, st.inputTokens, st.outputTokens);
        if (cost === null) {
          allKnown = false;
        } else {
          totalUsd += cost;
        }
      }
      if (allKnown) {
        estimatedCostUsd = Number(totalUsd.toFixed(6));
        const rateParts = Array.from(usedModels).map((mid) => {
          const p = getModelPricing(mid);
          return p
            ? `${p.displayName} ($${p.inputPerMillionUsd}/1M in, $${p.outputPerMillionUsd}/1M out)`
            : mid;
        });
        pricingNote = `Computed from API usageMetadata using: ${rateParts.join(' + ')} (verified 2026-12-30).`;
      } else {
        estimatedCostUsd = null;
        pricingNote = 'Pricing unavailable for configured custom model; token counts are exact from usageMetadata.';
      }
    }

    const report: QcReport = {
      reportId: `rpt-${uuidv4().slice(0, 10)}`,
      jobId: job.id,
      generatedAt: new Date().toISOString(),
      provider,
      isMockReport: isMock,
      video: freshMeta,
      rubric: job.rubric,
      executiveSummary,
      keyRisks,
      prioritizedActions,
      totalViolations: finalViolations.length,
      violationsBySeverity,
      violationsByCategory,
      complianceScore: scoring.complianceScore,
      scoringBreakdown: scoring.scoringBreakdown,
      finalRecommendation: scoring.finalRecommendation,
      violations: finalViolations,
      transcript: allTranscript,
      transcriptStatus,
      captionSource,
      analysisCoverage: coverage,
      unverifiedChecks: uniqueUnverified,
      limitations,
      processingTimeMs: Date.now() - startWall,
      chunkCount: chunks.length,
      framesAnalyzed: totalFramesAnalyzed,
      apiUsage: {
        provider,
        isMockData: isMock,
        model: isMock ? 'mock-demo-provider' : activeModel,
        totalCalls: usageTracker.totalCalls,
        inputTokens: usageTracker.inputTokens,
        outputTokens: usageTracker.outputTokens,
        totalTokens: usageTracker.inputTokens + usageTracker.outputTokens,
        estimatedCostUsd,
        pricingNote,
        byStage: usageTracker.byStage,
      },
    };

    await events.onStageComplete('report_generation', 'completed', `Report ready (score ${report.complianceScore}/100)`, 100);
    return report;
  } finally {
    // Always remove temporary chunk audio/frame files
    await safeRemove(jobTempDir);
  }
}
