import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { env } from './env.js';

const require = createRequire(import.meta.url);

export interface FfmpegBinaries {
  ffmpegPath: string;
  ffprobePath: string;
  ffmpegSource: 'env' | 'system' | 'bundled';
  ffprobeSource: 'env' | 'system' | 'bundled';
}

function trySystemBinary(name: string): string | null {
  try {
    const out = execFileSync(process.platform === 'win32' ? 'where' : 'which', [name], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    const first = out.split(/\r?\n/)[0]?.trim();
    if (first && existsSync(first)) return first;
  } catch {
    // not found in PATH
  }
  return null;
}

let cached: FfmpegBinaries | null = null;

export function resolveFfmpegBinaries(): FfmpegBinaries {
  if (cached) return cached;

  let ffmpegPath = '';
  let ffmpegSource: FfmpegBinaries['ffmpegSource'] = 'bundled';
  if (env.FFMPEG_PATH && existsSync(env.FFMPEG_PATH)) {
    ffmpegPath = env.FFMPEG_PATH;
    ffmpegSource = 'env';
  } else {
    const sys = trySystemBinary('ffmpeg');
    if (sys) {
      ffmpegPath = sys;
      ffmpegSource = 'system';
    } else {
      const staticPath = require('ffmpeg-static') as string | null;
      if (staticPath && existsSync(staticPath)) {
        ffmpegPath = staticPath;
        ffmpegSource = 'bundled';
      }
    }
  }

  let ffprobePath = '';
  let ffprobeSource: FfmpegBinaries['ffprobeSource'] = 'bundled';
  if (env.FFPROBE_PATH && existsSync(env.FFPROBE_PATH)) {
    ffprobePath = env.FFPROBE_PATH;
    ffprobeSource = 'env';
  } else {
    const sys = trySystemBinary('ffprobe');
    if (sys) {
      ffprobePath = sys;
      ffprobeSource = 'system';
    } else {
      const staticObj = require('ffprobe-static') as { path?: string };
      if (staticObj?.path && existsSync(staticObj.path)) {
        ffprobePath = staticObj.path;
        ffprobeSource = 'bundled';
      }
    }
  }

  if (!ffmpegPath || !ffprobePath) {
    throw new Error(
      `FFmpeg/FFprobe binaries not found (ffmpeg: ${ffmpegPath || 'missing'}, ffprobe: ${ffprobePath || 'missing'}). Install FFmpeg or run npm install.`
    );
  }

  cached = { ffmpegPath, ffprobePath, ffmpegSource, ffprobeSource };
  return cached;
}

export function checkFfmpegHealth(): {
  available: boolean;
  ffmpegPath?: string;
  ffprobePath?: string;
  ffmpegSource?: string;
  ffprobeSource?: string;
  error?: string;
} {
  try {
    const bins = resolveFfmpegBinaries();
    return { available: true, ...bins };
  } catch (err) {
    return { available: false, error: err instanceof Error ? err.message : String(err) };
  }
}
