import multer from 'multer';
import path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { persistence } from '../services/persistence.service.js';

const ALLOWED_VIDEO_EXTS = new Set(['.mp4', '.mov', '.webm']);
const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'application/octet-stream', // some browsers send generic mime for .mov
]);

const videoStorage = multer.diskStorage({
  destination: async (_req, _file, cb) => {
    try {
      await persistence.init();
      cb(null, persistence.uploadsDir);
    } catch (err) {
      cb(err as Error, '');
    }
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.mp4';
    cb(null, `${uuidv4()}${ext}`);
  },
});

export const uploadVideoMiddleware = multer({
  storage: videoStorage,
  limits: {
    fileSize: env.MAX_UPLOAD_SIZE_MB * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_VIDEO_EXTS.has(ext)) {
      cb(new Error(`Unsupported video format "${ext}". Allowed formats: MP4, MOV, WebM.`));
      return;
    }
    if (!ALLOWED_VIDEO_MIMES.has(file.mimetype)) {
      cb(new Error(`Unsupported video MIME type "${file.mimetype}".`));
      return;
    }
    cb(null, true);
  },
});

export const uploadGuidelineMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!['.txt', '.json', '.pdf'].includes(ext)) {
      cb(new Error(`Unsupported guideline format "${ext}". Allowed: TXT, JSON, PDF.`));
      return;
    }
    cb(null, true);
  },
});
