import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { ApiError } from './errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Vercel serverless deployment directories are read-only; fall back to /tmp so
// module initialization never crashes with EROFS on cold start.
export const UPLOADS_ROOT = process.env.VERCEL
  ? path.join(os.tmpdir(), 'optim-uploads')
  : path.resolve(__dirname, '..', 'uploads');
export const ORIGINALS_DIR = path.join(UPLOADS_ROOT, 'originals');
export const OVERLAYS_DIR = path.join(UPLOADS_ROOT, 'overlays');

export function ensureUploadDirs() {
  fs.mkdirSync(ORIGINALS_DIR, { recursive: true });
  fs.mkdirSync(OVERLAYS_DIR, { recursive: true });
}

ensureUploadDirs();

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureUploadDirs();
    cb(null, ORIGINALS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext =
      MIME_TO_EXT[file.mimetype] ||
      path.extname(file.originalname || '').toLowerCase() ||
      '.jpg';
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

function fileFilter(_req, file, cb) {
  if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new ApiError(400, 'Unsupported image format. Please upload JPG, PNG, or WEBP.'));
  }
}

export const uploadFundusImage = multer({
  storage,
  fileFilter,
  limits: { fileSize: 15 * 1024 * 1024 },
});
