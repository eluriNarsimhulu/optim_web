import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError, asyncHandler } from './errorHandler.js';

export const AUTH_COOKIE_NAME = 'optim_token';

export function signAuthToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

export function getCookieOptions() {
  const isProd = env.nodeEnv === 'production';
  return {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  };
}

export const requireAuth = asyncHandler(async (req, res, next) => {
  let token = req.cookies?.[AUTH_COOKIE_NAME];

  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.slice(7).trim();
  }

  if (!token) {
    throw new ApiError(401, 'Authentication required');
  }

  const decoded = jwt.verify(token, env.jwtSecret);
  const user = await User.findById(decoded.sub).select(
    '_id name email isEmailVerified profilePicture googleId createdAt updatedAt'
  );

  if (!user) {
    throw new ApiError(401, 'User account not found');
  }

  if (!user.isEmailVerified) {
    throw new ApiError(
      403,
      'Please verify your email address before accessing Optim.',
      'EMAIL_NOT_VERIFIED'
    );
  }

  req.user = user;
  next();
});

export function requireNonDemoUser(req, _res, next) {
  const demoEmail = env.demoUser?.email;
  const userEmail = String(req.user?.email || '').trim().toLowerCase();
  if (demoEmail && userEmail && userEmail === demoEmail) {
    return next(
      new ApiError(
        403,
        'Account settings, credentials, and deletion are disabled for the shared demo account.',
        'DEMO_ACCOUNT_RESTRICTED'
      )
    );
  }
  return next();
}

