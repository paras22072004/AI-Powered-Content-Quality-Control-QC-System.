import { z } from 'zod';
import { ClientRubricSchema, SeverityEnum } from './rubric.schema.js';
import { TranscriptSegmentSchema, ViolationSchema } from './violation.schema.js';

export const VideoMetadataSchema = z.object({
  id: z.string(),
  originalFilename: z.string(),
  storedFilename: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number(),
  durationSec: z.number(),
  width: z.number(),
  height: z.number(),
  frameRate: z.number(),
  videoCodec: z.string(),
  audioCodec: z.string().nullable(),
  hasAudio: z.boolean(),
  bitrateBps: z.number().nullable(),
  formatName: z.string(),
  embeddedSubtitleStreams: z.array(
    z.object({
      index: z.number(),
      codec: z.string(),
      language: z.string().optional(),
      title: z.string().optional(),
    })
  ),
  uploadedAt: z.string(),
});

export type VideoMetadata = z.infer<typeof VideoMetadataSchema>;

export const StageCoverageSchema = z.object({
  stage: z.enum([
    'preprocessing',
    'deterministic_checks',
    'audio_analysis',
    'visual_analysis',
    'caption_analysis',
    'contextual_analysis',
    'consolidation',
  ]),
  status: z.enum(['completed', 'partial', 'skipped', 'failed']),
  message: z.string(),
  durationMs: z.number(),
});

export type StageCoverage = z.infer<typeof StageCoverageSchema>;

export const ApiUsageSummarySchema = z.object({
  provider: z.enum(['gemini', 'mock']),
  isMockData: z.boolean(),
  model: z.string(),
  totalCalls: z.number(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  totalTokens: z.number(),
  estimatedCostUsd: z.number().nullable(),
  pricingNote: z.string(),
  byStage: z
    .record(
      z.string(),
      z.object({
        calls: z.number(),
        inputTokens: z.number(),
        outputTokens: z.number(),
        model: z.string(),
      })
    )
    .default({}),
});

export type ApiUsageSummary = z.infer<typeof ApiUsageSummarySchema>;

export const FinalRecommendationEnum = z.enum(['pass', 'needs_review', 'fail']);
export type FinalRecommendation = z.infer<typeof FinalRecommendationEnum>;

export const ScoringBreakdownSchema = z.object({
  formulaDescription: z.string(),
  baseScore: z.number(),
  totalPenalty: z.number(),
  penaltiesBySeverity: z.record(SeverityEnum, z.number()),
  mandatoryViolationCount: z.number(),
  coverageFactorApplied: z.boolean(),
  finalScore: z.number(),
});

export const QcReportSchema = z.object({
  reportId: z.string(),
  jobId: z.string(),
  generatedAt: z.string(),
  provider: z.enum(['gemini', 'mock']),
  isMockReport: z.boolean(),
  video: VideoMetadataSchema,
  rubric: ClientRubricSchema,
  executiveSummary: z.string(),
  keyRisks: z.array(z.string()).default([]),
  prioritizedActions: z.array(z.string()).default([]),
  totalViolations: z.number(),
  violationsBySeverity: z.object({
    critical: z.number(),
    high: z.number(),
    medium: z.number(),
    low: z.number(),
  }),
  violationsByCategory: z.record(z.string(), z.number()),
  complianceScore: z.number().min(0).max(100),
  scoringBreakdown: ScoringBreakdownSchema,
  finalRecommendation: FinalRecommendationEnum,
  violations: z.array(ViolationSchema),
  transcript: z.array(TranscriptSegmentSchema).default([]),
  transcriptStatus: z.string().default('not_available'),
  captionSource: z.enum(['none', 'embedded', 'uploaded_srt', 'uploaded_vtt', 'on_screen_ocr']).default('none'),
  analysisCoverage: z.array(StageCoverageSchema),
  unverifiedChecks: z.array(z.string()),
  limitations: z.array(z.string()),
  processingTimeMs: z.number(),
  chunkCount: z.number(),
  framesAnalyzed: z.number(),
  apiUsage: ApiUsageSummarySchema,
});

export type QcReport = z.infer<typeof QcReportSchema>;
