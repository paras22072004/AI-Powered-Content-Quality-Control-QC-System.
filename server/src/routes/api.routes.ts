import { Router } from 'express';
import { env, getDefaultProvider, hasGeminiKey } from '../config/env.js';
import { checkFfmpegHealth } from '../config/ffmpeg.js';
import { MODEL_PRICING_CATALOG } from '../config/pricing.js';
import {
  cancelJob,
  createJob,
  deleteJob,
  estimateJobCost,
  exportReport,
  getJob,
  getReportByJob,
  listJobs,
  streamJobEvents,
} from '../controllers/job.controller.js';
import {
  listPresets,
  normalizeGuidelines,
  parseGuidelineUpload,
} from '../controllers/rubric.controller.js';
import {
  getVideoMetadata,
  listVideos,
  serveThumbnail,
  streamVideo,
  uploadVideo,
} from '../controllers/video.controller.js';
import {
  uploadGuidelineMiddleware,
  uploadVideoMiddleware,
} from '../middleware/upload.middleware.js';

export const apiRouter = Router();

// Health & safe config status (NEVER exposes secret API key values)
apiRouter.get('/health', (_req, res) => {
  const ffmpeg = checkFfmpegHealth();
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    ffmpeg,
    ai: {
      geminiKeyConfigured: hasGeminiKey(),
      defaultProvider: getDefaultProvider(),
      defaultModel: env.GEMINI_MODEL,
      complexModel: env.GEMINI_COMPLEX_MODEL,
      allowMockProvider: env.ALLOW_MOCK_PROVIDER,
      availableModels: Object.values(MODEL_PRICING_CATALOG),
    },
    limits: {
      maxUploadSizeMb: env.MAX_UPLOAD_SIZE_MB,
      maxVideoDurationSec: env.MAX_VIDEO_DURATION_SEC,
      defaultChunkDurationSec: env.CHUNK_DURATION_SEC,
      defaultFrameIntervalSec: env.FRAME_INTERVAL_SEC,
      maxConcurrency: env.MAX_CONCURRENCY,
    },
  });
});

// Videos
apiRouter.post('/videos/upload', uploadVideoMiddleware.single('video'), uploadVideo);
apiRouter.get('/videos', listVideos);
apiRouter.get('/videos/:videoId', getVideoMetadata);
apiRouter.get('/videos/:videoId/stream', streamVideo);
apiRouter.get('/media/thumbnails/:jobId/:filename', serveThumbnail);

// Rubrics & presets
apiRouter.get('/rubrics/presets', listPresets);
apiRouter.post('/rubrics/parse', uploadGuidelineMiddleware.single('file'), parseGuidelineUpload);
apiRouter.post('/rubrics/normalize', normalizeGuidelines);

// Cost estimation
apiRouter.post('/jobs/estimate', estimateJobCost);

// Jobs & SSE progress
apiRouter.post('/jobs', createJob);
apiRouter.get('/jobs', listJobs);
apiRouter.get('/jobs/:jobId', getJob);
apiRouter.get('/jobs/:jobId/events', streamJobEvents);
apiRouter.post('/jobs/:jobId/cancel', cancelJob);
apiRouter.delete('/jobs/:jobId', deleteJob);

// Reports & exports
apiRouter.get('/jobs/:jobId/report', getReportByJob);
apiRouter.get('/jobs/:jobId/report/export', exportReport);
