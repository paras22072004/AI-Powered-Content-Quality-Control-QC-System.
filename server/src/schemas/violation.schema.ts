import { z } from 'zod';
import { ModalityEnum, RuleCategoryEnum, SeverityEnum } from './rubric.schema.js';

export const ConfidenceLevelEnum = z.enum(['high', 'medium', 'low']);
export type ConfidenceLevel = z.infer<typeof ConfidenceLevelEnum>;

export const VerificationStatusEnum = z.enum(['confirmed', 'likely', 'needs_review']);
export type VerificationStatus = z.infer<typeof VerificationStatusEnum>;

export const DetectionMethodEnum = z.enum([
  'deterministic_ffmpeg',
  'deterministic_subtitle_diff',
  'deterministic_keyword_match',
  'ai_audio_analysis',
  'ai_visual_analysis',
  'ai_caption_analysis',
  'ai_contextual_analysis',
  'ai_consolidated',
  'mock_demo_provider',
]);
export type DetectionMethod = z.infer<typeof DetectionMethodEnum>;

export const ViolationSchema = z.object({
  id: z.string().min(1),
  guidelineId: z.string().min(1),
  category: RuleCategoryEnum,
  title: z.string().min(2).max(200),
  description: z.string().min(2).max(2000),
  startTimeSec: z.number().min(0),
  endTimeSec: z.number().min(0),
  timestampLabel: z.string(),
  severity: SeverityEnum,
  /** Model-reported qualitative confidence; NOT a mathematically calibrated probability. */
  confidenceLevel: ConfidenceLevelEnum,
  /** Optional relative heuristic score (0-1) separated from deterministic verification. */
  confidenceScore: z.number().min(0).max(1),
  evidenceType: ModalityEnum,
  evidenceDescription: z.string().min(2).max(2000),
  evidenceExcerpt: z.string().max(1000).optional(),
  evidenceThumbnailUrl: z.string().optional(),
  recommendedCorrection: z.string().min(2).max(1500),
  detectionMethod: DetectionMethodEnum,
  verificationStatus: VerificationStatusEnum,
  isDeterministic: z.boolean().default(false),
  uncertaintyNote: z.string().max(800).optional(),
  mergedFromIds: z.array(z.string()).optional(),
});

export type Violation = z.infer<typeof ViolationSchema>;

/** Loose raw violation returned by an individual AI stage (relative to chunk start). */
export const RawAiViolationSchema = z.object({
  guidelineId: z.string().default('unmapped'),
  category: RuleCategoryEnum.catch('custom').default('custom'),
  title: z.string().min(1),
  description: z.string().min(1),
  startTimeSec: z.number().min(0),
  endTimeSec: z.number().min(0),
  severity: SeverityEnum.catch('medium').default('medium'),
  confidenceLevel: ConfidenceLevelEnum.catch('medium').default('medium'),
  confidenceScore: z.number().min(0).max(1).catch(0.6).default(0.6),
  evidenceType: ModalityEnum.catch('contextual').default('contextual'),
  evidenceDescription: z.string().min(1),
  evidenceExcerpt: z.string().optional(),
  recommendedCorrection: z.string().default('Review this segment manually and adjust to satisfy the client guideline.'),
  uncertaintyNote: z.string().optional(),
  isObservedEvidence: z.boolean().default(true),
});

export type RawAiViolation = z.infer<typeof RawAiViolationSchema>;

export const TranscriptSegmentSchema = z.object({
  startTimeSec: z.number().min(0),
  endTimeSec: z.number().min(0),
  text: z.string(),
  confidence: ConfidenceLevelEnum.default('medium'),
  isUnclear: z.boolean().default(false),
  speaker: z.string().optional(),
});

export type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>;

export const StageAudioOutputSchema = z.object({
  transcriptStatus: z.enum(['confirmed', 'partial', 'low_confidence', 'no_speech', 'not_available']),
  transcriptSegments: z.array(TranscriptSegmentSchema).default([]),
  audioQualityNotes: z.array(z.string()).default([]),
  violations: z.array(RawAiViolationSchema).default([]),
  insufficientEvidenceNotes: z.array(z.string()).default([]),
});

export type StageAudioOutput = z.infer<typeof StageAudioOutputSchema>;

export const ObservedVisualEventSchema = z.object({
  startTimeSec: z.number().min(0),
  endTimeSec: z.number().min(0),
  summary: z.string(),
  visibleText: z.array(z.string()).default([]),
  detectedLogosOrBrands: z.array(z.string()).default([]),
});

export const StageVisualOutputSchema = z.object({
  observedEvents: z.array(ObservedVisualEventSchema).default([]),
  brandLogoDetected: z.boolean().nullable().default(null),
  ctaDetected: z.boolean().nullable().default(null),
  ctaTimestamps: z
    .array(z.object({ startTimeSec: z.number().min(0), endTimeSec: z.number().min(0), text: z.string() }))
    .default([]),
  violations: z.array(RawAiViolationSchema).default([]),
  insufficientEvidenceNotes: z.array(z.string()).default([]),
});

export type StageVisualOutput = z.infer<typeof StageVisualOutputSchema>;

export const StageCaptionOutputSchema = z.object({
  captionVerificationStatus: z.enum([
    'verified',
    'partially_verifiable',
    'not_verifiable',
    'no_captions_found',
  ]),
  extractedOnScreenCaptions: z
    .array(
      z.object({
        startTimeSec: z.number().min(0),
        endTimeSec: z.number().min(0),
        text: z.string(),
      })
    )
    .default([]),
  violations: z.array(RawAiViolationSchema).default([]),
  insufficientEvidenceNotes: z.array(z.string()).default([]),
});

export type StageCaptionOutput = z.infer<typeof StageCaptionOutputSchema>;

export const StageContextualOutputSchema = z.object({
  narrativeSummary: z.string().default(''),
  violations: z.array(RawAiViolationSchema).default([]),
  insufficientEvidenceNotes: z.array(z.string()).default([]),
});

export type StageContextualOutput = z.infer<typeof StageContextualOutputSchema>;

export const ConsolidationOutputSchema = z.object({
  decisions: z
    .array(
      z.object({
        sourceIds: z.array(z.string()).min(1),
        action: z.enum(['keep', 'merge', 'drop_contradictory', 'drop_duplicate', 'drop_unsubstantiated']),
        reason: z.string(),
        refinedTitle: z.string().optional(),
        refinedDescription: z.string().optional(),
        refinedRecommendation: z.string().optional(),
        refinedSeverity: SeverityEnum.optional(),
        refinedVerificationStatus: VerificationStatusEnum.optional(),
      })
    )
    .default([]),
});

export type ConsolidationOutput = z.infer<typeof ConsolidationOutputSchema>;

export const ExecutiveSummaryOutputSchema = z.object({
  executiveSummary: z.string(),
  keyRisks: z.array(z.string()).default([]),
  prioritizedActions: z.array(z.string()).default([]),
});
