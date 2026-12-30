import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load .env from monorepo root or server root
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parseIntEnv = (value: string | undefined, fallback: number): number => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const parseBoolEnv = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined || value === '') return fallback;
  return value.toLowerCase() === 'true' || value === '1';
};

export const env = {
  PORT: parseIntEnv(process.env.PORT, 3001),
  NODE_ENV: process.env.NODE_ENV ?? 'development',
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',

  GEMINI_API_KEY: process.env.GEMINI_API_KEY?.trim() || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite',
  GEMINI_COMPLEX_MODEL: process.env.GEMINI_COMPLEX_MODEL?.trim() || 'gemini-3.8-flash',

  AI_PROVIDER: (process.env.AI_PROVIDER?.trim().toLowerCase() || 'auto') as
    | 'auto'
    | 'gemini'
    | 'mock',
  ALLOW_MOCK_PROVIDER: parseBoolEnv(process.env.ALLOW_MOCK_PROVIDER, true),

  MAX_UPLOAD_SIZE_MB: parseIntEnv(process.env.MAX_UPLOAD_SIZE_MB, 250),
  MAX_VIDEO_DURATION_SEC: parseIntEnv(process.env.MAX_VIDEO_DURATION_SEC, 900),
  CHUNK_DURATION_SEC: parseIntEnv(process.env.CHUNK_DURATION_SEC, 60),
  CHUNK_OVERLAP_SEC: Number.isFinite(Number(process.env.CHUNK_OVERLAP_SEC))
    ? Math.max(0, Number(process.env.CHUNK_OVERLAP_SEC))
    : 3,
  FRAME_INTERVAL_SEC: Number.isFinite(Number(process.env.FRAME_INTERVAL_SEC))
    ? Math.max(0.5, Number(process.env.FRAME_INTERVAL_SEC))
    : 2,
  MAX_FRAMES_PER_CHUNK: parseIntEnv(process.env.MAX_FRAMES_PER_CHUNK, 24),
  MAX_CONCURRENCY: parseIntEnv(process.env.MAX_CONCURRENCY, 2),
  API_TIMEOUT_MS: parseIntEnv(process.env.API_TIMEOUT_MS, 120000),
  MAX_RETRIES: parseIntEnv(process.env.MAX_RETRIES, 3),
  RETRY_BASE_DELAY_MS: parseIntEnv(process.env.RETRY_BASE_DELAY_MS, 1000),

  FFMPEG_PATH: process.env.FFMPEG_PATH?.trim() || '',
  FFPROBE_PATH: process.env.FFPROBE_PATH?.trim() || '',

  DATA_DIR: path.resolve(
    __dirname,
    '../../../',
    process.env.DATA_DIR || './data'
  ),
  TEMP_DIR: path.resolve(
    __dirname,
    '../../../',
    process.env.TEMP_DIR || './tmp'
  ),
  RETENTION_HOURS: parseIntEnv(process.env.RETENTION_HOURS, 24),
  CLEANUP_INTERVAL_MINUTES: parseIntEnv(process.env.CLEANUP_INTERVAL_MINUTES, 30),
} as const;

export function hasGeminiKey(): boolean {
  return Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.length > 10);
}

export function getDefaultProvider(): 'gemini' | 'mock' | 'unconfigured' {
  if (env.AI_PROVIDER === 'mock') return 'mock';
  if (env.AI_PROVIDER === 'gemini') return hasGeminiKey() ? 'gemini' : 'unconfigured';
  // auto mode: always default to real Gemini when key is configured
  if (hasGeminiKey()) return 'gemini';
  return 'unconfigured';
}
