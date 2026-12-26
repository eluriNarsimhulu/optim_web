import { v2 as cloudinary } from 'cloudinary';
import { env } from './env.js';
import { ApiError } from '../middleware/errorHandler.js';

let configuredSignature = '';

export function isCloudinaryConfigured() {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;
  return Boolean(cloudName && apiKey && apiSecret);
}

/**
 * Returns the configured Cloudinary v2 client instance using server-only
 * environment variables. Never exposes secrets to frontend responses.
 */
export function getCloudinary() {
  const { cloudName, apiKey, apiSecret } = env.cloudinary;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new ApiError(
      500,
      'Cloudinary image storage is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
    );
  }

  const nextSignature = `${cloudName}:${apiKey}:${apiSecret}`;
  if (configuredSignature !== nextSignature) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    configuredSignature = nextSignature;
  }

  return cloudinary;
}
