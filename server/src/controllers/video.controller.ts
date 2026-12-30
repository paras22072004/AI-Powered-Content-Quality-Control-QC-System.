import type { NextFunction, Request, Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { probeVideoMetadata } from '../services/ffmpeg.service.js';
import { persistence } from '../services/persistence.service.js';
import { safeRemove } from '../utils/fileCleanup.js';

export async function uploadVideo(req: Request, res: Response, next: NextFunction): Promise<void> {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'No video file uploaded under field "video".' });
    return;
  }

  try {
    const metadata = await probeVideoMetadata(file.path, {
      id: `vid-${uuidv4().slice(0, 10)}`,
      originalFilename: file.originalname,
      storedFilename: file.filename,
      mimeType: file.mimetype === 'application/octet-stream' ? 'video/mp4' : file.mimetype,
      sizeBytes: file.size,
    });

    if (metadata.durationSec > env.MAX_VIDEO_DURATION_SEC) {
      await safeRemove(file.path);
      res.status(400).json({
        error: `Video duration (${metadata.durationSec}s) exceeds maximum allowed duration (${env.MAX_VIDEO_DURATION_SEC}s).`,
      });
      return;
    }

    await persistence.saveVideo(metadata);
    res.status(201).json({ video: metadata });
  } catch (err) {
    await safeRemove(file.path);
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes('Invalid or unreadable video file') ||
      msg.includes('No playable video stream') ||
      msg.includes('duration could not be determined')
    ) {
      res.status(400).json({
        error:
          'Invalid, corrupted, or unsupported video file. Please upload a playable MP4, MOV, or WebM video.',
      });
      return;
    }
    next(err);
  }
}

export async function listVideos(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const videos = await persistence.listVideos();
    res.json({ videos });
  } catch (err) {
    next(err);
  }
}

export async function getVideoMetadata(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const video = await persistence.getVideo(String(req.params.videoId));
    if (!video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    res.json({ video });
  } catch (err) {
    next(err);
  }
}

export async function streamVideo(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const video = await persistence.getVideo(String(req.params.videoId));
    if (!video) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    const filePath = persistence.getVideoFilePath(video);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Stored video file no longer exists on disk.' });
      return;
    }

    const stat = fs.statSync(filePath);
    const total = stat.size;
    const range = req.headers.range;

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (!match) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      const start = match[1] ? Number.parseInt(match[1], 10) : 0;
      const rawEnd = match[2] ? Number.parseInt(match[2], 10) : total - 1;
      const end = Math.min(rawEnd, total - 1);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= total) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
        return;
      }
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': video.mimeType || 'video/mp4',
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': total,
        'Content-Type': video.mimeType || 'video/mp4',
        'Accept-Ranges': 'bytes',
      });
      fs.createReadStream(filePath).pipe(res);
    }
  } catch (err) {
    next(err);
  }
}

export async function serveThumbnail(req: Request, res: Response): Promise<void> {
  const safeJob = path.basename(String(req.params.jobId));
  const safeFile = path.basename(String(req.params.filename));
  const fullPath = path.join(persistence.thumbnailsDir, safeJob, safeFile);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Thumbnail not found.' });
    return;
  }
  res.sendFile(fullPath);
}
