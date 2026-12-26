import os from 'os';
import path from 'path';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { ApiError } from './errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Kept for backward-compatible reading of legacy local records in non-serverless environments.
export const UPLOADS_ROOT = process.env.VERCEL
  ? path.join(os.tmpdir(), 'optim-uploads')
  : path.resolve(__dirname, '..', 'uploads');

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export const MAX_IMAGE_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15MB (Vercel serverless payload cap is 4.5MB)

function fileFilter(_req, file, cb) {
  if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new ApiError(
        400,
        'Unsupported image format. Please upload JPG, PNG, or WEBP.'
      )
    );
  }
}

export const uploadFundusImage = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: { fileSize: MAX_IMAGE_FILE_SIZE_BYTES },
});
