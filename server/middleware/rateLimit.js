import { ApiError } from './errorHandler.js';

const stores = new Set();

/**
 * Lightweight in-memory rate limiter middleware for sensitive public endpoints.
 * Keys requests by client IP (respecting Express `trust proxy`).
 */
export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 20,
  message = 'Too many requests. Please wait a moment and try again.',
} = {}) {
  const hits = new Map();
  stores.add(hits);

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const key = String(
      req.ip ||
        req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
        req.socket?.remoteAddress ||
        'unknown'
    );

    // Prune expired buckets opportunistically to bound memory
    if (hits.size > 1000) {
      for (const [k, entry] of hits.entries()) {
        if (entry.resetAt <= now) hits.delete(k);
      }
    }

    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }

    entry.count += 1;

    const remaining = Math.max(0, max - entry.count);
    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(remaining));

    if (entry.count > max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return next(new ApiError(429, message, 'RATE_LIMIT_EXCEEDED'));
    }

    return next();
  };
}

/**
 * Clears all rate-limiter buckets (for automated test isolation).
 */
export function resetRateLimiters() {
  for (const store of stores) {
    store.clear();
  }
}
