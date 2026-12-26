import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';
import { AUTH_COOKIE_NAME, getCookieOptions, signAuthToken } from '../middleware/auth.js';
import { sendPasswordResetEmail, sendVerificationEmail } from '../services/emailService.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function isDemoAccountEmail(email) {
  const demoEmail = env.demoUser?.email;
  if (!demoEmail || !email) return false;
  return String(email).trim().toLowerCase() === demoEmail;
}

export function sanitizeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    isEmailVerified: user.isEmailVerified,
    profilePicture: user.profilePicture || '',
    hasGoogleLinked: Boolean(user.googleId),
    isDemo: isDemoAccountEmail(user.email),
    createdAt: user.createdAt,
  };
}

export const signup = asyncHandler(async (req, res) => {
  const { name, email, password, confirmPassword } = req.body;

  if (!name || !email || !password || !confirmPassword) {
    throw new ApiError(400, 'All fields are required');
  }

  const trimmedName = String(name).trim();
  const normalizedEmail = String(email).trim().toLowerCase();

  if (trimmedName.length < 2) {
    throw new ApiError(400, 'Full name must be at least 2 characters');
  }
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    throw new ApiError(400, 'Please provide a valid email address');
  }
  if (String(password).length < 6) {
    throw new ApiError(400, 'Password must be at least 6 characters long');
  }
  if (password !== confirmPassword) {
    throw new ApiError(400, 'Passwords do not match');
  }

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    if (existing.isEmailVerified) {
      throw new ApiError(409, 'An account already exists with this email address');
    }
    throw new ApiError(
      409,
      'This email is already registered but not verified. Please verify your email or request a new verification link.',
      'EMAIL_NOT_VERIFIED'
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const rawToken = crypto.randomBytes(32).toString('hex');

  const user = await User.create({
    name: trimmedName,
    email: normalizedEmail,
    passwordHash,
    isEmailVerified: false,
    verificationTokenHash: hashToken(rawToken),
    verificationTokenExpiry: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });

  const verificationUrl = `${env.clientUrl}/verify-email?token=${rawToken}&email=${encodeURIComponent(
    user.email
  )}`;

  await sendVerificationEmail({
    to: user.email,
    name: user.name,
    verificationUrl,
  });

  res.status(201).json({
    message: 'Account created! Please check your email and click the verification link to activate your account.',
    email: user.email,
  });
});


export const verifyEmail = asyncHandler(async (req, res) => {
  const token = String(req.query.token || '').trim();
  const email = req.query.email
    ? String(req.query.email).trim().toLowerCase()
    : null;

  if (!token) {
    throw new ApiError(400, 'Verification token is required');
  }

  const query = {
    verificationTokenHash: hashToken(token),
    verificationTokenExpiry: { $gt: new Date() },
  };

  if (email) {
    query.email = email;
  }

  const user = await User.findOne(query);

  if (!user) {
    // Check whether this account was already verified.
    if (email) {
      const existingUser = await User.findOne({ email });

      if (existingUser?.isEmailVerified === true) {
        return res.status(200).json({
          message: 'Your email is already verified. You can log in.',
          alreadyVerified: true,
        });
      }
    }

    throw new ApiError(
      400,
      'Verification link is invalid or has expired. Please request a new link.'
    );
  }

  user.isEmailVerified = true;
  user.verificationTokenHash = null;
  user.verificationTokenExpiry = null;

  await user.save();

  return res.status(200).json({
    message: 'Email verified successfully. You can now log in to Optim.',
    alreadyVerified: false,
  });
});


export const resendVerification = asyncHandler(async (req, res) => {
  const normalizedEmail = String(req.body.email || '').trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    throw new ApiError(400, 'Please provide a valid email address');
  }

  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    return res.status(200).json({
      message: 'If an unverified account exists for this email, a verification link has been sent.',
    });
  }

  if (user.isEmailVerified) {
    throw new ApiError(400, 'This email address is already verified. You can log in.');
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  user.verificationTokenHash = hashToken(rawToken);
  user.verificationTokenExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await user.save();

  const verificationUrl = `${env.clientUrl}/verify-email?token=${rawToken}&email=${encodeURIComponent(
    user.email
  )}`;

  await sendVerificationEmail({
    to: user.email,
    name: user.name,
    verificationUrl,
  });

  res.status(200).json({
    message: 'Verification email sent. Please check your inbox.',
  });
});


async function verifyPasswordCredentials({ normalizedEmail, password, res }) {
  const user = await User.findOne({
    email: normalizedEmail,
  });

  if (!user) {
    throw new ApiError(401, 'Invalid email or password');
  }

  if (!user.passwordHash) {
    throw new ApiError(
      401,
      'This account uses Google Sign-In. Please continue with Google or reset your password to set one.'
    );
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);

  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password');
  }

  // IMPORTANT: Reject unverified users BEFORE creating JWT.
  if (user.isEmailVerified !== true) {
    res.clearCookie(AUTH_COOKIE_NAME, {
      ...getCookieOptions(),
      maxAge: undefined,
    });

    throw new ApiError(
      403,
      'Your email is not verified yet. Please check your inbox.',
      'EMAIL_NOT_VERIFIED'
    );
  }

  return user;
}

export const login = asyncHandler(async (req, res) => {
  const normalizedEmail = String(req.body.email || '')
    .trim()
    .toLowerCase();

  const password = String(req.body.password || '');

  if (!normalizedEmail || !password) {
    throw new ApiError(400, 'Email and password are required');
  }

  const user = await verifyPasswordCredentials({
    normalizedEmail,
    password,
    res,
  });

  // Only verified users reach this point.
  const token = signAuthToken(user._id);

  res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());

  res.status(200).json({
    message: 'Login successful',
    user: sanitizeUser(user),
  });
});

export const demoLogin = asyncHandler(async (_req, res) => {
  const demoEmail = env.demoUser?.email;
  const demoPassword = env.demoUser?.password;

  if (!demoEmail || !demoPassword) {
    throw new ApiError(
      503,
      'Demo login is not configured on this server.',
      'DEMO_NOT_CONFIGURED'
    );
  }

  let user;
  try {
    user = await verifyPasswordCredentials({
      normalizedEmail: demoEmail,
      password: demoPassword,
      res,
    });
  } catch (err) {
    if (err instanceof ApiError && err.statusCode === 401) {
      throw new ApiError(401, 'Demo account is currently unavailable.');
    }
    throw err;
  }

  const token = signAuthToken(user._id);
  res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());

  res.status(200).json({
    message: 'Login successful',
    user: sanitizeUser(user),
  });
});


export const forgotPassword = asyncHandler(async (req, res) => {
  const normalizedEmail = String(req.body.email || '').trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    throw new ApiError(400, 'Please enter a valid email address');
  }

  if (isDemoAccountEmail(normalizedEmail)) {
    throw new ApiError(
      403,
      'Password reset is disabled for the shared demo account.',
      'DEMO_ACCOUNT_RESTRICTED'
    );
  }

  const user = await User.findOne({ email: normalizedEmail });
  if (user) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    user.passwordResetTokenHash = hashToken(rawToken);
    user.passwordResetExpiry = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    const resetUrl = `${env.clientUrl}/reset-password?token=${rawToken}&email=${encodeURIComponent(
      user.email
    )}`;

    await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
    });
  }

  res.status(200).json({
    message: 'If an account exists with this email, a password reset link has been sent.',
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, email, password, confirmPassword } = req.body;

  if (!token || !password || !confirmPassword) {
    throw new ApiError(400, 'Token, new password, and confirmation are required');
  }
  if (String(password).length < 6) {
    throw new ApiError(400, 'Password must be at least 6 characters long');
  }
  if (password !== confirmPassword) {
    throw new ApiError(400, 'Passwords do not match');
  }

  const query = {
    passwordResetTokenHash: hashToken(String(token).trim()),
    passwordResetExpiry: { $gt: new Date() },
  };
  if (email) {
    query.email = String(email).trim().toLowerCase();
  }

  const user = await User.findOne(query);
  if (!user) {
    throw new ApiError(400, 'Password reset link is invalid or has expired');
  }

  if (isDemoAccountEmail(user.email)) {
    throw new ApiError(
      403,
      'Password reset is disabled for the shared demo account.',
      'DEMO_ACCOUNT_RESTRICTED'
    );
  }

  user.passwordHash = await bcrypt.hash(password, 12);
  user.passwordResetTokenHash = null;
  user.passwordResetExpiry = null;
  await user.save();

  res.status(200).json({
    message: 'Your password has been reset successfully. Please log in.',
  });
});

export const logout = asyncHandler(async (_req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME, {
    ...getCookieOptions(),
    maxAge: undefined,
  });
  res.status(200).json({ message: 'Logged out successfully' });
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({ user: sanitizeUser(req.user) });
});

