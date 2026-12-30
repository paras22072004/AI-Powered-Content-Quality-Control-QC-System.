import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import fs from 'node:fs/promises';
import { resolveFfmpegBinaries } from '../config/ffmpeg.js';
import { ensureDir } from '../utils/fileCleanup.js';
import type { VideoMetadata } from '../schemas/report.schema.js';
import { computeAdaptiveFrameInterval, type VideoChunkPlan } from '../utils/chunking.js';

const execFileAsync = promisify(execFile);

export interface ExtractedFrame {
  index: number;
  filePath: string;
  localTimeSec: number;
  globalTimeSec: number;
}

export interface DeterministicSignal {
  type: 'black_frame' | 'frozen_frame' | 'prolonged_silence' | 'missing_audio';
  startTimeSec: number;
  endTimeSec: number;
  description: string;
}

interface FfprobeStream {
  index: number;
  codec_type: string;
  codec_name?: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
  avg_frame_rate?: string;
  tags?: { language?: string; title?: string };
}

interface FfprobeOutput {
  streams?: FfprobeStream[];
  format?: {
    duration?: string;
    size?: string;
    bit_rate?: string;
    format_name?: string;
  };
}

function parseFrameRate(raw?: string): number {
  if (!raw || raw === '0/0') return 0;
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number.parseFloat(parts[0]);
    const den = Number.parseFloat(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      return Number((num / den).toFixed(2));
    }
  }
  const single = Number.parseFloat(raw);
  return Number.isFinite(single) ? Number(single.toFixed(2)) : 0;
}

export async function probeVideoMetadata(
  filePath: string,
  meta: {
    id: string;
    originalFilename: string;
    storedFilename: string;
    mimeType: string;
    sizeBytes: number;
  }
): Promise<VideoMetadata> {
  const { ffprobePath } = resolveFfmpegBinaries();

  let stdout = '';
  try {
    const result = await execFileAsync(
      ffprobePath,
      ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', filePath],
      { maxBuffer: 10 * 1024 * 1024, timeout: 30000 }
    );
    stdout = result.stdout;
  } catch (err) {
    throw new Error(
      `Invalid or unreadable video file. FFprobe could not decode metadata: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  let parsed: FfprobeOutput;
  try {
    parsed = JSON.parse(stdout) as FfprobeOutput;
  } catch {
    throw new Error('FFprobe returned malformed metadata output.');
  }

  const streams = parsed.streams ?? [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  if (!videoStream) {
    throw new Error('No playable video stream found in uploaded file.');
  }

  const audioStream = streams.find((s) => s.codec_type === 'audio');
  const subtitleStreams = streams
    .filter((s) => s.codec_type === 'subtitle')
    .map((s) => ({
      index: s.index,
      codec: s.codec_name ?? 'unknown',
      language: s.tags?.language,
      title: s.tags?.title,
    }));

  const durationSec = Number.parseFloat(parsed.format?.duration ?? '0');
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    throw new Error('Video duration could not be determined or file is corrupted.');
  }

  return {
    id: meta.id,
    originalFilename: meta.originalFilename,
    storedFilename: meta.storedFilename,
    mimeType: meta.mimeType,
    sizeBytes: meta.sizeBytes,
    durationSec: Number(durationSec.toFixed(2)),
    width: videoStream.width ?? 0,
    height: videoStream.height ?? 0,
    frameRate: parseFrameRate(videoStream.avg_frame_rate || videoStream.r_frame_rate),
    videoCodec: videoStream.codec_name ?? 'unknown',
    audioCodec: audioStream?.codec_name ?? null,
    hasAudio: Boolean(audioStream),
    bitrateBps: parsed.format?.bit_rate ? Number.parseInt(parsed.format.bit_rate, 10) : null,
    formatName: parsed.format?.format_name ?? 'unknown',
    embeddedSubtitleStreams: subtitleStreams,
    uploadedAt: new Date().toISOString(),
  };
}

/**
 * Extracts compressed mono 16kHz MP3 audio for a video chunk (cost-efficient for Gemini).
 */
export async function extractChunkAudio(
  videoPath: string,
  outputPath: string,
  startSec: number,
  durationSec: number
): Promise<string> {
  const { ffmpegPath } = resolveFfmpegBinaries();
  await ensureDir(path.dirname(outputPath));

  await execFileAsync(
    ffmpegPath,
    [
      '-y',
      '-ss', String(startSec),
      '-t', String(durationSec),
      '-i', videoPath,
      '-vn',
      '-ac', '1',
      '-ar', '16000',
      '-b:a', '48k',
      '-f', 'mp3',
      outputPath,
    ],
    { timeout: 120000 }
  );

  return outputPath;
}

/**
 * Extracts adaptively sampled, compressed JPEG frames from a video chunk
 * while tracking exact chunk-local and global timestamps.
 */
export async function extractChunkFrames(
  videoPath: string,
  outputDir: string,
  chunk: VideoChunkPlan,
  requestedIntervalSec: number,
  maxFramesPerChunk: number
): Promise<ExtractedFrame[]> {
  const { ffmpegPath } = resolveFfmpegBinaries();
  await ensureDir(outputDir);

  const { intervalSec } = computeAdaptiveFrameInterval(
    chunk.durationSec,
    requestedIntervalSec,
    maxFramesPerChunk
  );

  const pattern = path.join(outputDir, `chunk_${chunk.index}_frame_%03d.jpg`);
  const fpsExpr = `1/${intervalSec}`;

  await execFileAsync(
    ffmpegPath,
    [
      '-y',
      '-ss', String(chunk.startSec),
      '-t', String(chunk.durationSec),
      '-i', videoPath,
      '-vf', `fps=${fpsExpr},scale='min(768,iw)':-2`,
      '-frames:v', String(maxFramesPerChunk),
      '-q:v', '5',
      pattern,
    ],
    { timeout: 120000 }
  );

  const files = (await fs.readdir(outputDir))
    .filter((f) => f.startsWith(`chunk_${chunk.index}_frame_`) && f.endsWith('.jpg'))
    .sort();

  return files.map((file, idx) => {
    const localTimeSec = Number(Math.min(chunk.durationSec, idx * intervalSec).toFixed(2));
    const globalTimeSec = Number((chunk.offsetSec + localTimeSec).toFixed(2));
    return {
      index: idx,
      filePath: path.join(outputDir, file),
      localTimeSec,
      globalTimeSec,
    };
  });
}

/**
 * Captures a single evidence thumbnail at a specified global timestamp.
 */
export async function captureThumbnail(
  videoPath: string,
  outputPath: string,
  timestampSec: number
): Promise<string | null> {
  const { ffmpegPath } = resolveFfmpegBinaries();
  await ensureDir(path.dirname(outputPath));
  try {
    await execFileAsync(
      ffmpegPath,
      [
        '-y',
        '-ss', String(Math.max(0, timestampSec)),
        '-i', videoPath,
        '-frames:v', '1',
        '-vf', `scale='min(480,iw)':-2`,
        '-q:v', '5',
        outputPath,
      ],
      { timeout: 20000 }
    );
    return outputPath;
  } catch {
    return null;
  }
}

/**
 * Extracts first text-based embedded subtitle track as SRT.
 */
export async function extractEmbeddedSubtitles(
  videoPath: string,
  subtitleStreamIndex: number,
  outputPath: string
): Promise<string | null> {
  const { ffmpegPath } = resolveFfmpegBinaries();
  await ensureDir(path.dirname(outputPath));
  try {
    await execFileAsync(
      ffmpegPath,
      ['-y', '-i', videoPath, '-map', `0:${subtitleStreamIndex}`, '-c:s', 'srt', outputPath],
      { timeout: 30000 }
    );
    const text = await fs.readFile(outputPath, 'utf8');
    return text.trim() || null;
  } catch {
    return null;
  }
}

/**
 * Runs fast deterministic FFmpeg filters to detect black frames, frozen frames,
 * and prolonged silence intervals without spending any AI tokens.
 */
export async function runDeterministicMediaChecks(
  videoPath: string,
  metadata: VideoMetadata
): Promise<DeterministicSignal[]> {
  const { ffmpegPath } = resolveFfmpegBinaries();
  const signals: DeterministicSignal[] = [];

  if (!metadata.hasAudio) {
    signals.push({
      type: 'missing_audio',
      startTimeSec: 0,
      endTimeSec: metadata.durationSec,
      description: 'No audio stream detected in video container via FFprobe.',
    });
  }

  // Video checks: blackdetect + freezedetect
  try {
    const { stderr } = await execFileAsync(
      ffmpegPath,
      [
        '-i', videoPath,
        '-vf', 'blackdetect=d=1.0:pic_th=0.95:pix_th=0.12,freezedetect=n=0.003:d=3.0',
        '-an',
        '-f', 'null',
        '-',
      ],
      { maxBuffer: 10 * 1024 * 1024, timeout: 60000 }
    );

    const blackRegex = /black_start:([\d.]+)\s+black_end:([\d.]+)\s+black_duration:([\d.]+)/g;
    let m: RegExpExecArray | null;
    while ((m = blackRegex.exec(stderr)) !== null) {
      const start = Number.parseFloat(m[1]);
      const end = Number.parseFloat(m[2]);
      const dur = Number.parseFloat(m[3]);
      if (dur >= 1.0) {
        signals.push({
          type: 'black_frame',
          startTimeSec: Number(start.toFixed(2)),
          endTimeSec: Number(end.toFixed(2)),
          description: `Black video interval detected deterministically (${dur.toFixed(1)}s duration).`,
        });
      }
    }

    const freezeStarts: number[] = [];
    const freezeEnds: Array<{ end: number; dur: number }> = [];
    const fsRegex = /freeze_start:\s*([\d.]+)/g;
    const feRegex = /freeze_end:\s*([\d.]+)/g;
    const fdRegex = /freeze_duration:\s*([\d.]+)/g;
    while ((m = fsRegex.exec(stderr)) !== null) freezeStarts.push(Number.parseFloat(m[1]));
    const fEndNums: number[] = [];
    while ((m = feRegex.exec(stderr)) !== null) fEndNums.push(Number.parseFloat(m[1]));
    const fDurNums: number[] = [];
    while ((m = fdRegex.exec(stderr)) !== null) fDurNums.push(Number.parseFloat(m[1]));

    for (let i = 0; i < freezeStarts.length; i += 1) {
      const start = freezeStarts[i];
      const dur = fDurNums[i] ?? (fEndNums[i] !== undefined ? fEndNums[i] - start : 0);
      const end = fEndNums[i] ?? Math.min(metadata.durationSec, start + dur);
      if (dur >= 3.0) {
        freezeEnds.push({ end, dur });
        signals.push({
          type: 'frozen_frame',
          startTimeSec: Number(start.toFixed(2)),
          endTimeSec: Number(end.toFixed(2)),
          description: `Static/frozen frame detected deterministically (${dur.toFixed(1)}s without motion). Verify whether intentional hold/title card.`,
        });
      }
    }
  } catch {
    // Non-fatal deterministic scan error
  }

  // Audio silence check
  if (metadata.hasAudio) {
    try {
      const { stderr } = await execFileAsync(
        ffmpegPath,
        [
          '-i', videoPath,
          '-af', 'silencedetect=noise=-38dB:d=2.5',
          '-vn',
          '-f', 'null',
          '-',
        ],
        { maxBuffer: 10 * 1024 * 1024, timeout: 60000 }
      );

      const silenceStarts: number[] = [];
      const silenceEnds: number[] = [];
      let m: RegExpExecArray | null;
      const ssRegex = /silence_start:\s*([\d.]+)/g;
      const seRegex = /silence_end:\s*([\d.]+)/g;
      while ((m = ssRegex.exec(stderr)) !== null) silenceStarts.push(Number.parseFloat(m[1]));
      while ((m = seRegex.exec(stderr)) !== null) silenceEnds.push(Number.parseFloat(m[1]));

      for (let i = 0; i < silenceStarts.length; i += 1) {
        const start = Math.max(0, silenceStarts[i]);
        const end = silenceEnds[i] ?? metadata.durationSec;
        const dur = end - start;
        if (dur >= 2.5) {
          signals.push({
            type: 'prolonged_silence',
            startTimeSec: Number(start.toFixed(2)),
            endTimeSec: Number(Math.min(metadata.durationSec, end).toFixed(2)),
            description: `Prolonged silence below -38dB detected deterministically (${dur.toFixed(1)}s duration).`,
          });
        }
      }
    } catch {
      // Non-fatal
    }
  }

  return signals;
}
