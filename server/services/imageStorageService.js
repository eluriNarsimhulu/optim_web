import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getCloudinary } from '../config/cloudinary.js';
import { UPLOADS_ROOT } from '../middleware/upload.js';
import { ApiError } from '../middleware/errorHandler.js';

const IMAGE_TOKEN_TTL = '5m';
const CLOUDINARY_DOWNLOAD_TTL_SECONDS = 120;

let mockCloudinaryClient = null;
let mockAssetFetcher = null;

/**
 * Allows automated tests to inject a mock Cloudinary SDK client without making
 * live network calls.
 */
export function setCloudinaryClient(client) {
  mockCloudinaryClient = client;
}

/**
 * Allows automated tests to inject a deterministic asset downloader.
 */
export function setCloudinaryAssetFetcher(fetcherFn) {
  mockAssetFetcher = fetcherFn;
}

function resolveCloudinary() {
  return mockCloudinaryClient || getCloudinary();
}

function toStoredAsset(result, fallbackDeliveryType = 'authenticated') {
  return {
    publicId: result.public_id || '',
    assetId: result.asset_id || '',
    resourceType: result.resource_type || 'image',
    deliveryType: result.type || fallbackDeliveryType,
    format: result.format || '',
    width: typeof result.width === 'number' ? result.width : null,
    height: typeof result.height === 'number' ? result.height : null,
    bytes: typeof result.bytes === 'number' ? result.bytes : null,
    version: typeof result.version === 'number' ? result.version : null,
  };
}

function formatCloudinaryError(err, fallbackMessage) {
  const status = err?.http_code || err?.error?.http_code;
  const rawMessage = err?.error?.message || err?.message || '';
  if (status === 403 || /missing permissions|forbidden/i.test(rawMessage)) {
    return new ApiError(
      502,
      `Cloudinary permission error: ${rawMessage || 'API key lacks required upload/manage asset permissions.'}`,
      'CLOUDINARY_PERMISSION_DENIED'
    );
  }
  return new ApiError(
    502,
    rawMessage ? `${fallbackMessage}: ${rawMessage}` : fallbackMessage,
    'CLOUDINARY_STORAGE_ERROR'
  );
}

function buildAssetFolder(analysisId) {
  return `optim/analyses/${String(analysisId)}`;
}

function buildPublicIdName(kind) {
  return `${kind}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export async function uploadBufferToCloudinary({
  buffer,
  analysisId,
  kind,
  format,
}) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ApiError(400, `Empty image buffer provided for ${kind}`);
  }

  const cld = resolveCloudinary();
  const folder = buildAssetFolder(analysisId);
  const publicId = buildPublicIdName(kind);

  const options = {
    folder,
    public_id: publicId,
    resource_type: 'image',
    type: 'authenticated',
    overwrite: false,
    unique_filename: false,
    use_filename: false,
  };

  if (format) {
    options.format = format;
  }

  try {
    const result = await new Promise((resolve, reject) => {
      const stream = cld.uploader.upload_stream(options, (err, res) => {
        if (err) return reject(err);
        if (!res || !res.public_id) {
          return reject(new Error('Cloudinary returned an empty upload result'));
        }
        return resolve(res);
      });
      stream.end(buffer);
    });

    return toStoredAsset(result, 'authenticated');
  } catch (err) {
    throw formatCloudinaryError(err, `Failed to upload ${kind} image to Cloudinary`);
  }
}

function parseBase64Image(input) {
  let ext = '';
  let rawBase64 = input.trim();

  const dataUriMatch = rawBase64.match(
    /^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/
  );
  if (dataUriMatch) {
    const fmt = dataUriMatch[1].toLowerCase();
    ext = fmt === 'jpeg' ? 'jpg' : fmt;
    rawBase64 = dataUriMatch[2];
  }

  const buffer = Buffer.from(rawBase64, 'base64');
  if (!buffer.length) {
    return null;
  }

  if (!ext) {
    if (buffer[0] === 0xff && buffer[1] === 0xd8) {
      ext = 'jpg';
    } else if (buffer[0] === 0x89 && buffer[1] === 0x50) {
      ext = 'png';
    } else if (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      ext = 'webp';
    } else {
      ext = 'png';
    }
  }

  return { buffer, format: ext };
}

/**
 * Uploads an original image, segmentation mask, or segmentation overlay to
 * Cloudinary using authenticated delivery. Supports Buffer, base64 string,
 * data URI, or remote http(s) URL.
 */
export async function uploadAnalysisImage({ input, analysisId, kind }) {
  if (!input) return null;

  if (Buffer.isBuffer(input)) {
    return uploadBufferToCloudinary({ buffer: input, analysisId, kind });
  }

  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;

    if (/^https?:\/\//i.test(trimmed)) {
      const cld = resolveCloudinary();
      try {
        const result = await cld.uploader.upload(trimmed, {
          folder: buildAssetFolder(analysisId),
          public_id: buildPublicIdName(kind),
          resource_type: 'image',
          type: 'authenticated',
          overwrite: false,
          unique_filename: false,
        });
        return toStoredAsset(result, 'authenticated');
      } catch (err) {
        throw formatCloudinaryError(err, `Failed to store remote ${kind} image in Cloudinary`);
      }
    }

    const parsed = parseBase64Image(trimmed);
    if (!parsed) return null;

    return uploadBufferToCloudinary({
      buffer: parsed.buffer,
      analysisId,
      kind,
      format: parsed.format,
    });
  }

  throw new ApiError(400, `Unsupported image input for ${kind}`);
}

export function createSignedDirectUpload({ doctorId, analysisId, kind = 'original' }) {
  const cld = resolveCloudinary();
  const folder = buildAssetFolder(analysisId);
  const publicIdName = buildPublicIdName(kind);
  const fullPublicId = `${folder}/${publicIdName}`;
  const timestamp = Math.floor(Date.now() / 1000);

  const paramsToSign = {
    folder,
    public_id: publicIdName,
    timestamp,
    type: 'authenticated',
  };

  const signature = cld.utils.api_sign_request(paramsToSign, env.cloudinary.apiSecret);

  const uploadReceiptToken = jwt.sign(
    {
      purpose: 'cloudinary-direct-upload',
      sub: String(doctorId),
      analysisId: String(analysisId),
      publicId: fullPublicId,
      kind,
    },
    env.jwtSecret,
    { expiresIn: '10m' }
  );

  return {
    cloudName: env.cloudinary.cloudName,
    apiKey: env.cloudinary.apiKey,
    timestamp,
    signature,
    folder,
    publicId: publicIdName,
    fullPublicId,
    resourceType: 'image',
    deliveryType: 'authenticated',
    analysisId: String(analysisId),
    uploadReceiptToken,
  };
}

export function verifySignedUploadReceipt(token, doctorId) {
  try {
    const decoded = jwt.verify(String(token || ''), env.jwtSecret);
    if (
      decoded.purpose !== 'cloudinary-direct-upload' ||
      decoded.sub !== String(doctorId)
    ) {
      throw new Error('Receipt mismatch');
    }
    return decoded;
  } catch {
    throw new ApiError(400, 'Invalid or expired direct upload receipt');
  }
}

export async function deleteCloudinaryAsset(asset) {
  if (!asset || !asset.publicId) return { result: 'skipped' };

  const cld = resolveCloudinary();
  try {
    const res = await cld.uploader.destroy(asset.publicId, {
      resource_type: asset.resourceType || 'image',
      type: asset.deliveryType || 'authenticated',
      invalidate: true,
    });
    if (res?.result && res.result !== 'ok' && res.result !== 'not found') {
      throw new Error(`Unexpected Cloudinary delete result: ${res.result}`);
    }
    return res;
  } catch (err) {
    throw formatCloudinaryError(err, `Failed to delete asset ${asset.publicId} from Cloudinary`);
  }
}

export function deleteLegacyLocalFile(publicUrl) {
  if (!publicUrl || typeof publicUrl !== 'string') return;
  if (!publicUrl.startsWith('/uploads/')) return;

  const rel = publicUrl.replace(/^\/uploads\//, '');
  const fullPath = path.resolve(UPLOADS_ROOT, rel);
  if (!fullPath.startsWith(UPLOADS_ROOT)) return;

  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

/**
 * Deletes all Cloudinary assets and any legacy local files associated with an
 * analysis record. Collects errors rather than silently ignoring failures.
 */
export async function deleteAnalysisStoredAssets(analysis) {
  if (!analysis) return;

  const assets = [
    analysis.originalAsset,
    analysis.segmentationOverlayAsset,
    analysis.segmentationMaskAsset,
  ].filter((a) => a && a.publicId);

  const errors = [];
  for (const asset of assets) {
    try {
      await deleteCloudinaryAsset(asset);
    } catch (err) {
      errors.push(err);
    }
  }

  deleteLegacyLocalFile(analysis.originalImageUrl);
  deleteLegacyLocalFile(analysis.segmentationOverlayUrl);
  deleteLegacyLocalFile(analysis.segmentationMaskUrl);

  if (errors.length > 0) {
    throw errors[0];
  }
}

export function signImageAccessToken({ doctorId, analysisId, kind }) {
  return jwt.sign(
    {
      purpose: 'analysis-image',
      sub: String(doctorId),
      analysisId: String(analysisId),
      kind,
    },
    env.jwtSecret,
    { expiresIn: IMAGE_TOKEN_TTL }
  );
}

export function verifyImageAccessToken(token) {
  const decoded = jwt.verify(String(token || ''), env.jwtSecret);
  if (decoded.purpose !== 'analysis-image') {
    throw new Error('Invalid image access token purpose');
  }
  return decoded;
}

/**
 * Returns genuinely time-limited authorized backend proxy image URLs for
 * Cloudinary-backed assets while preserving legacy `/uploads/...` URLs.
 */
export function attachAuthorizedImageUrls(analysis, doctorId) {
  if (!analysis) return analysis;
  const plain = typeof analysis.toObject === 'function' ? analysis.toObject() : { ...analysis };
  const id = String(plain._id);

  if (plain.originalAsset?.publicId) {
    const token = signImageAccessToken({
      doctorId,
      analysisId: id,
      kind: 'original',
    });
    plain.originalImageUrl = `/api/analyses/${id}/images/original?token=${encodeURIComponent(
      token
    )}`;
  }

  if (plain.segmentationOverlayAsset?.publicId) {
    const token = signImageAccessToken({
      doctorId,
      analysisId: id,
      kind: 'overlay',
    });
    plain.segmentationOverlayUrl = `/api/analyses/${id}/images/overlay?token=${encodeURIComponent(
      token
    )}`;
  }

  if (plain.segmentationMaskAsset?.publicId) {
    const token = signImageAccessToken({
      doctorId,
      analysisId: id,
      kind: 'mask',
    });
    plain.segmentationMaskUrl = `/api/analyses/${id}/images/mask?token=${encodeURIComponent(
      token
    )}`;
  }

  return plain;
}

export function buildTimeLimitedCloudinaryUrl(asset, ttlSeconds = CLOUDINARY_DOWNLOAD_TTL_SECONDS) {
  const cld = resolveCloudinary();
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
  return cld.utils.private_download_url(
    asset.publicId,
    asset.format || 'png',
    {
      resource_type: asset.resourceType || 'image',
      type: asset.deliveryType || 'authenticated',
      expires_at: expiresAt,
      attachment: false,
    }
  );
}

export async function fetchAuthenticatedAsset(asset) {
  if (!asset || !asset.publicId) {
    throw new ApiError(404, 'Image asset not found');
  }

  if (mockAssetFetcher) {
    return mockAssetFetcher(asset);
  }

  const signedUrl = buildTimeLimitedCloudinaryUrl(asset);
  const response = await fetch(signedUrl);

  if (!response.ok) {
    if (response.status === 404) {
      throw new ApiError(404, 'Image asset not found in storage');
    }
    throw new ApiError(
      502,
      `Unable to retrieve authenticated image from Cloudinary (HTTP ${response.status})`
    );
  }

  const arrayBuffer = await response.arrayBuffer();
  const contentType =
    response.headers.get('content-type') ||
    (asset.format === 'jpg' || asset.format === 'jpeg'
      ? 'image/jpeg'
      : asset.format === 'webp'
        ? 'image/webp'
        : 'image/png');

  return {
    buffer: Buffer.from(arrayBuffer),
    contentType,
  };
}
