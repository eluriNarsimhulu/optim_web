import { OAuth2Client } from 'google-auth-library';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import {
  AUTH_COOKIE_NAME,
  getCookieOptions,
  signAuthToken,
} from '../middleware/auth.js';
import { sanitizeUser } from './authController.js';

const VALID_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

let customTokenVerifier = null;
let cachedOAuthClient = null;
let cachedClientId = '';

function getGoogleClient(clientId) {
  if (!cachedOAuthClient || cachedClientId !== clientId) {
    cachedOAuthClient = new OAuth2Client(clientId);
    cachedClientId = clientId;
  }
  return cachedOAuthClient;
}

/**
 * Allows automated tests to inject a deterministic Google token verifier
 * without hitting live Google endpoints.
 */
export function setGoogleTokenVerifier(verifierFn) {
  customTokenVerifier = verifierFn;
}

async function verifyGoogleIdToken(idToken) {
  const clientId = env.googleSignIn.clientId;
  if (!clientId || clientId === 'YOUR_GOOGLE_WEB_CLIENT_ID') {
    throw new ApiError(
      500,
      'Google Sign-In is not configured on the server. Set GOOGLE_SIGNIN_CLIENT_ID.'
    );
  }

  if (customTokenVerifier) {
    return customTokenVerifier(idToken, clientId);
  }

  const client = getGoogleClient(clientId);
  const ticket = await client.verifyIdToken({
    idToken,
    audience: clientId,
  });
  return ticket.getPayload();
}

export const googleAuth = asyncHandler(async (req, res) => {
  const rawToken = String(req.body.credential || req.body.idToken || '').trim();
  if (!rawToken) {
    throw new ApiError(400, 'Google ID token is required');
  }

  let payload;
  try {
    payload = await verifyGoogleIdToken(rawToken);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(401, 'Invalid or expired Google sign-in token');
  }

  if (!payload || !payload.sub || !payload.email) {
    throw new ApiError(401, 'Google token payload is incomplete');
  }

  if (payload.iss && !VALID_ISSUERS.has(payload.iss)) {
    throw new ApiError(401, 'Invalid Google token issuer');
  }

  if (payload.email_verified !== true) {
    throw new ApiError(
      403,
      'Your Google account email address is not verified.'
    );
  }

  const googleId = String(payload.sub).trim();
  const normalizedEmail = String(payload.email).trim().toLowerCase();
  const displayName =
    String(payload.name || '').trim().length >= 2
      ? String(payload.name).trim().slice(0, 120)
      : normalizedEmail.split('@')[0].slice(0, 120) || 'Optim User';
  const picture = typeof payload.picture === 'string' ? payload.picture.trim() : '';

  // 1. Existing Google-linked account
  let user = await User.findOne({ googleId });

  if (!user) {
    // 2. Check for existing email/password account with the same verified email
    user = await User.findOne({ email: normalizedEmail });

    if (user) {
      user.googleId = googleId;
      if (picture && !user.profilePicture) {
        user.profilePicture = picture;
      }
      // Google's signed email_verified=true claim independently proves ownership
      if (!user.isEmailVerified) {
        user.isEmailVerified = true;
        user.verificationTokenHash = null;
        user.verificationTokenExpiry = null;
      }
      await user.save();
    } else {
      // 3. First-time Google user: create account automatically
      user = await User.create({
        name: displayName,
        email: normalizedEmail,
        googleId,
        profilePicture: picture,
        isEmailVerified: true,
      });
    }
  } else {
    let dirty = false;
    if (!user.isEmailVerified) {
      user.isEmailVerified = true;
      user.verificationTokenHash = null;
      user.verificationTokenExpiry = null;
      dirty = true;
    }
    if (picture && user.profilePicture !== picture) {
      user.profilePicture = picture;
      dirty = true;
    }
    if (dirty) {
      await user.save();
    }
  }

  const token = signAuthToken(user._id);
  res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());

  res.status(200).json({
    message: 'Login successful',
    user: sanitizeUser(user),
  });
});

