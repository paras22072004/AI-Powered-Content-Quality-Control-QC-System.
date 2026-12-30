import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { env, getDefaultProvider, hasGeminiKey } from './config/env.js';
import { checkFfmpegHealth } from './config/ffmpeg.js';
import { apiRouter } from './routes/api.routes.js';
import { errorHandler } from './middleware/error.middleware.js';
import { persistence } from './services/persistence.service.js';
import { cleanupOldFiles } from './utils/fileCleanup.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(
  cors({
    origin: env.NODE_ENV === 'production' ? env.CLIENT_ORIGIN : true,
    credentials: false,
  })
);
app.use(express.json({ limit: '5mb' }));

app.use('/api', apiRouter);

// Serve built client static assets when available
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use(errorHandler);

async function bootstrap(): Promise<void> {
  await persistence.init();

  // Periodic temporary file cleanup
  setInterval(() => {
    void cleanupOldFiles(env.TEMP_DIR, Math.max(1, env.RETENTION_HOURS / 6));
  }, env.CLEANUP_INTERVAL_MINUTES * 60 * 1000).unref();

  const ffmpeg = checkFfmpegHealth();
  app.listen(env.PORT, () => {
    console.log(`\n🚀 Socialvert FrameGuard AI server listening on http://localhost:${env.PORT}`);
    console.log(
      `   FFmpeg: ${ffmpeg.available ? `OK (${ffmpeg.ffmpegSource})` : `MISSING — ${ffmpeg.error}`}`
    );
    console.log(
      `   AI Provider: ${getDefaultProvider()} | GEMINI_API_KEY: ${hasGeminiKey() ? 'CONFIGURED' : 'NOT SET'} | Model: ${env.GEMINI_MODEL}\n`
    );
  });
}

void bootstrap();
