import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { OVERLAYS_DIR, UPLOADS_ROOT, ensureUploadDirs } from '../middleware/upload.js';

/**
 * Decodes a base64 segmentation overlay image returned by the Flask /segment
 * endpoint and persists it on disk so MongoDB only stores the image URL.
 */
export function saveBase64Overlay(base64Input) {
  if (!base64Input || typeof base64Input !== 'string') {
    return '';
  }

  ensureUploadDirs();

  let ext = '.png';
  let rawBase64 = base64Input.trim();
  const dataUriMatch = rawBase64.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (dataUriMatch) {
    const fmt = dataUriMatch[1].toLowerCase();
    ext = fmt === 'jpeg' || fmt === 'jpg' ? '.jpg' : `.${fmt}`;
    rawBase64 = dataUriMatch[2];
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (!buffer.length) return '';

  // Sniff magic bytes when no data URI header is present
  if (!dataUriMatch) {
    if (buffer[0] === 0xff && buffer[1] === 0xd8) {
      ext = '.jpg';
    } else if (buffer[0] === 0x89 && buffer[1] === 0x50) {
      ext = '.png';
    }
  }

  const filename = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.join(OVERLAYS_DIR, filename);
  fs.writeFileSync(targetPath, buffer);
  return `/uploads/overlays/${filename}`;
}

/**
 * Safely deletes a file referenced by a `/uploads/...` URL.
 */
export function deleteUploadedFile(publicUrl) {
  if (!publicUrl || typeof publicUrl !== 'string') return;
  if (!publicUrl.startsWith('/uploads/')) return;

  const rel = publicUrl.replace(/^\/uploads\//, '');
  const fullPath = path.resolve(UPLOADS_ROOT, rel);
  if (!fullPath.startsWith(UPLOADS_ROOT)) return;

  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

