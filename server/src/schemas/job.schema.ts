import { z } from 'zod';
import { ClientRubricSchema } from './rubric.schema.js';
import { VideoMetadataSchema } from './report.schema.js';

export const PipelineStageEnum = z.enum([
  'queued',
  'uploading',
  'metadata_extraction',
  'video_preprocessing',
  'audio_analysis',
  'visual_analysis',
  'caption_analysis',
  'context_analysis',
  'consolidation',
  'report_generation',
  'completed',
  'completed_with_warnings',
  'failed',
  'cancelled',
]);

export type PipelineStage = z.infer<typeof PipelineStageEnum>;

export const JobConfigSchema = z.object({
  provider: z.enum(['auto', 'gemini', 'mock']).default('auto'),
  model: z.string().optional(),
  complexModel: z.string().optional(),
  chunkDurationSec: z.number().min(15).max(300).default(60),
  chunkOverlapSec: z.number().min(0).max(15).default(3),
  frameIntervalSec: z.number().min(0.5).max(15).default(2),
  maxFramesPerChunk: z.number().min(4).max(60).default(24),
  enableAudioAnalysis: z.boolean().default(true),
  enableVisualAnalysis: z.boolean().default(true),
  enableCaptionAnalysis: z.boolean().default(true),
  enableContextualAnalysis: z.boolean().default(true),
  enableAiConsolidation: z.boolean().default(true),
  externalSubtitleText: z.string().max(200000).optional(),
  externalSubtitleFormat: z.enum(['srt', 'vtt']).optional(),
});

export type JobConfig = z.infer<typeof JobConfigSchema>;

export const CreateJobRequestSchema = z.object({
  videoId: z.string().min(1),
  rubric: ClientRubricSchema,
  config: JobConfigSchema.optional(),
});

export interface JobStageRecord {
  stage: PipelineStage;
  status: 'pending' | 'in_progress' | 'completed' | 'warning' | 'skipped' | 'failed';
  message: string;
  startedAt?: string;
  completedAt?: string;
  progress?: number;
}

export interface AnalysisJob {
  id: string;
  videoId: string;
  video: VideoMetadataSchemaType;
  rubric: ClientRubricSchemaType;
  config: JobConfig;
  status: 'queued' | 'running' | 'completed' | 'completed_with_warnings' | 'failed' | 'cancelled';
  currentStage: PipelineStage;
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

type VideoMetadataSchemaType = z.infer<typeof VideoMetadataSchema>;
type ClientRubricSchemaType = z.infer<typeof ClientRubricSchema>;
