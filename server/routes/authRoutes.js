import { Router } from 'express';
import {
  demoLogin,
  forgotPassword,
  getMe,
  login,
  logout,
  resendVerification,
  resetPassword,
  signup,
  verifyEmail,
} from '../controllers/authController.js';
import { googleAuth } from '../controllers/googleAuthController.js';
import { requireAuth, requireNonDemoUser } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

const router = Router();

const demoLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many demo sign-in attempts. Please wait a few minutes and try again.',
});

router.post('/signup', signup);
router.post('/login', login);
router.post('/demo-login', demoLoginLimiter, demoLogin);
router.post('/google', googleAuth);
router.get('/verify-email', verifyEmail);
router.post('/resend-verification', resendVerification);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/logout', logout);
router.get('/me', requireAuth, getMe);

// Enforce demo account restrictions on any account-modification or deletion routes
router.all(
  ['/me', '/password', '/change-password', '/email', '/change-email', '/account'],
  requireAuth,
  requireNonDemoUser
);

export default router;

