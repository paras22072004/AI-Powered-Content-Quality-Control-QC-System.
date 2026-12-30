export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type ConfidenceLevel = 'high' | 'medium' | 'low';
export type VerificationStatus = 'confirmed' | 'likely' | 'needs_review';
export type Modality = 'visual' | 'audio' | 'caption' | 'contextual' | 'technical';

export type RuleCategory =
  | 'brand_safety'
  | 'competitor_visibility'
  | 'logo_placement'
  | 'audio_quality'
  | 'caption_accuracy'
  | 'inappropriate_language'
  | 'visual_quality'
  | 'cta_compliance'
  | 'restricted_claims'
  | 'brand_consistency'
  | 'disclosure_compliance'
  | 'custom';

export const CATEGORY_LABELS: Record<RuleCategory, string> = {
  brand_safety: 'Brand Safety',
  competitor_visibility: 'Competitor Visibility',
  logo_placement: 'Logo Placement',
  audio_quality: 'Audio Quality',
  caption_accuracy: 'Caption Accuracy',
  inappropriate_language: 'Inappropriate Language',
  visual_quality: 'Visual Quality',
  cta_compliance: 'Call-to-Action Compliance',
  restricted_claims: 'Restricted Claims',
  brand_consistency: 'Brand Color & Typography',
  disclosure_compliance: 'Disclosure Compliance',
  custom: 'Custom Guideline',
};

export interface RubricRule {
  id: string;
  title: string;
  description: string;
  category: RuleCategory;
  severity: Severity;
  mandatory: boolean;
  evaluationModalities: Modality[];
  exceptions?: string;
}

export interface ClientRubric {
  id: string;
  name: string;
  clientName: string;
  description: string;
  naturalLanguageGuidelines: string;
  brandContext?: {
    brandName?: string;
    competitors?: string[];
    brandColors?: string[];
    requiredCta?: string;
    ctaWindowLastSeconds?: number;
    restrictedTerms?: string[];
  };
  rules: RubricRule[];
}

export interface VideoMetadata {
  id: string;
  originalFilename: string;
  storedFilename: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  frameRate: number;
  videoCodec: string;
  audioCodec: string | null;
  hasAudio: boolean;
  bitrateBps: number | null;
  formatName: string;
  embeddedSubtitleStreams: Array<{
    index: number;
    codec: string;
    language?: string;
    title?: string;
  }>;
  uploadedAt: string;
}

export interface ModelPricing {
  modelId: string;
  displayName: string;
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
  cacheReadPerMillionUsd: number;
  notes: string;
  pricingVerifiedDate: string;
  sourceUrl: string;
}

export interface HealthResponse {
  status: string;
  ffmpeg: { available: boolean; ffmpegSource?: string; ffprobeSource?: string; error?: string };
  ai: {
    geminiKeyConfigured: boolean;
    defaultProvider: 'gemini' | 'mock' | 'unconfigured';
    defaultModel: string;
    complexModel: string;
    allowMockProvider: boolean;
    availableModels: ModelPricing[];
  };
  limits: {
    maxUploadSizeMb: number;
    maxVideoDurationSec: number;
    defaultChunkDurationSec: number;
    defaultFrameIntervalSec: number;
    maxConcurrency: number;
  };
}

export interface JobConfig {
  provider: 'auto' | 'gemini' | 'mock';
  model?: string;
  complexModel?: string;
  chunkDurationSec: number;
  chunkOverlapSec: number;
  frameIntervalSec: number;
  maxFramesPerChunk: number;
  enableAudioAnalysis: boolean;
  enableVisualAnalysis: boolean;
  enableCaptionAnalysis: boolean;
  enableContextualAnalysis: boolean;
  enableAiConsolidation: boolean;
  externalSubtitleText?: string;
  externalSubtitleFormat?: 'srt' | 'vtt';
}

export interface JobStageRecord {
  stage: string;
  status: 'pending' | 'in_progress' | 'completed' | 'warning' | 'skipped' | 'failed';
  message: string;
  startedAt?: string;
  completedAt?: string;
}

export interface AnalysisJob {
  id: string;
  videoId: string;
  video: VideoMetadata;
  rubric: ClientRubric;
  config: JobConfig;
  status: 'queued' | 'running' | 'completed' | 'completed_with_warnings' | 'failed' | 'cancelled';
  currentStage: string;
  progressPct: number;
  stages: JobStageRecord[];
  logs: Array<{ timestamp: string; level: 'info' | 'warn' | 'error'; stage: string; message: string }>;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
  reportId?: string;
  summary?: {
    complianceScore: number;
    finalRecommendation: 'pass' | 'needs_review' | 'fail';
    totalViolations: number;
    isMockReport: boolean;
  };
}

export interface Violation {
  id: string;
  guidelineId: string;
  category: RuleCategory;
  title: string;
  description: string;
  startTimeSec: number;
  endTimeSec: number;
  timestampLabel: string;
  severity: Severity;
  confidenceLevel: ConfidenceLevel;
  confidenceScore: number;
  evidenceType: Modality;
  evidenceDescription: string;
  evidenceExcerpt?: string;
  evidenceThumbnailUrl?: string;
  recommendedCorrection: string;
  detectionMethod: string;
  verificationStatus: VerificationStatus;
  isDeterministic: boolean;
  uncertaintyNote?: string;
  mergedFromIds?: string[];
}

export interface TranscriptSegment {
  startTimeSec: number;
  endTimeSec: number;
  text: string;
  confidence: ConfidenceLevel;
  isUnclear: boolean;
  speaker?: string;
}

export interface QcReport {
  reportId: string;
  jobId: string;
  generatedAt: string;
  provider: 'gemini' | 'mock';
  isMockReport: boolean;
  video: VideoMetadata;
  rubric: ClientRubric;
  executiveSummary: string;
  keyRisks: string[];
  prioritizedActions: string[];
  totalViolations: number;
  violationsBySeverity: Record<Severity, number>;
  violationsByCategory: Record<string, number>;
  complianceScore: number;
  scoringBreakdown: {
    formulaDescription: string;
    baseScore: number;
    totalPenalty: number;
    penaltiesBySeverity: Record<Severity, number>;
    mandatoryViolationCount: number;
    coverageFactorApplied: boolean;
    finalScore: number;
  };
  finalRecommendation: 'pass' | 'needs_review' | 'fail';
  violations: Violation[];
  transcript: TranscriptSegment[];
  transcriptStatus: string;
  captionSource: string;
  analysisCoverage: Array<{
    stage: string;
    status: 'completed' | 'partial' | 'skipped' | 'failed';
    message: string;
    durationMs: number;
  }>;
  unverifiedChecks: string[];
  limitations: string[];
  processingTimeMs: number;
  chunkCount: number;
  framesAnalyzed: number;
  apiUsage: {
    provider: 'gemini' | 'mock';
    isMockData: boolean;
    model: string;
    totalCalls: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    estimatedCostUsd: number | null;
    pricingNote: string;
    byStage: Record<string, { calls: number; inputTokens: number; outputTokens: number; model: string }>;
  };
}

export interface CostEstimate {
  model: string;
  durationSec: number;
  chunkCount: number;
  estimatedFrames: number;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  estimatedCostUsd: number | null;
  pricingVerifiedDate: string | null;
  assumptions: string;
}
