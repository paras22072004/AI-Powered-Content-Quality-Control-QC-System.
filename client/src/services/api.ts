import type {
  AnalysisJob,
  ClientRubric,
  CostEstimate,
  HealthResponse,
  JobConfig,
  QcReport,
  RubricRule,
  VideoMetadata,
} from '../types';

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  async health(): Promise<HealthResponse> {
    const res = await fetch('/api/health');
    return handleJson<HealthResponse>(res);
  },

  async uploadVideo(file: File): Promise<VideoMetadata> {
    const form = new FormData();
    form.append('video', file);
    const res = await fetch('/api/videos/upload', { method: 'POST', body: form });
    const data = await handleJson<{ video: VideoMetadata }>(res);
    return data.video;
  },

  getVideoStreamUrl(videoId: string): string {
    return `/api/videos/${videoId}/stream`;
  },

  async listPresets(): Promise<ClientRubric[]> {
    const res = await fetch('/api/rubrics/presets');
    const data = await handleJson<{ presets: ClientRubric[] }>(res);
    return data.presets;
  },

  async parseGuidelineFile(
    file: File
  ): Promise<{ text: string; parsedRubric?: ClientRubric; fileType: 'txt' | 'json' | 'pdf' }> {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/rubrics/parse', { method: 'POST', body: form });
    return handleJson(res);
  },

  async normalizeGuidelines(rawText: string, existingContext?: string): Promise<{
    rules: RubricRule[];
    extractedBrandContext?: ClientRubric['brandContext'];
    ambiguities: string[];
  }> {
    const res = await fetch('/api/rubrics/normalize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rawText, existingContext }),
    });
    return handleJson(res);
  },

  async estimateCost(params: {
    model?: string;
    durationSec: number;
    chunkDurationSec: number;
    chunkOverlapSec: number;
    frameIntervalSec: number;
    maxFramesPerChunk: number;
    hasAudio: boolean;
    enableCaptionAnalysis: boolean;
    enableContextualAnalysis: boolean;
  }): Promise<CostEstimate> {
    const res = await fetch('/api/jobs/estimate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await handleJson<{ estimate: CostEstimate }>(res);
    return data.estimate;
  },

  async createJob(videoId: string, rubric: ClientRubric, config: JobConfig): Promise<AnalysisJob> {
    const res = await fetch('/api/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoId, rubric, config }),
    });
    const data = await handleJson<{ job: AnalysisJob }>(res);
    return data.job;
  },

  async listJobs(): Promise<AnalysisJob[]> {
    const res = await fetch('/api/jobs');
    const data = await handleJson<{ jobs: AnalysisJob[] }>(res);
    return data.jobs;
  },

  async getJob(jobId: string): Promise<AnalysisJob> {
    const res = await fetch(`/api/jobs/${jobId}`);
    const data = await handleJson<{ job: AnalysisJob }>(res);
    return data.job;
  },

  async cancelJob(jobId: string): Promise<AnalysisJob> {
    const res = await fetch(`/api/jobs/${jobId}/cancel`, { method: 'POST' });
    const data = await handleJson<{ job: AnalysisJob }>(res);
    return data.job;
  },

  async deleteJob(jobId: string): Promise<void> {
    const res = await fetch(`/api/jobs/${jobId}`, { method: 'DELETE' });
    await handleJson(res);
  },

  async getReport(jobId: string): Promise<QcReport> {
    const res = await fetch(`/api/jobs/${jobId}/report`);
    const data = await handleJson<{ report: QcReport }>(res);
    return data.report;
  },

  getExportUrl(jobId: string, format: 'json' | 'csv' | 'pdf'): string {
    return `/api/jobs/${jobId}/report/export?format=${format}`;
  },
};
