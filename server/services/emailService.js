import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let cachedTransporter = null;

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  if (env.smtp.host && env.smtp.user && env.smtp.pass) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure,
      auth: {
        user: env.smtp.user,
        pass: env.smtp.pass,
      },
    });
  } else {
    // Offline / dev fallback: captures structured email output without external SMTP
    cachedTransporter = nodemailer.createTransport({
      jsonTransport: true,
    });
  }

  return cachedTransporter;
}

export async function sendVerificationEmail({ to, name, verificationUrl }) {
  const transporter = getTransporter();
  const info = await transporter.sendMail({
    from: env.smtp.from,
    to,
    subject: 'Verify your Optim account',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
        <h2 style="color: #1d4ed8; margin-bottom: 12px;">Welcome to Optim</h2>
        <p>Hello Dr. ${name},</p>
        <p>Please verify your email address to activate your Optim Glaucoma Screening workspace.</p>
        <p style="margin: 24px 0;">
          <a href="${verificationUrl}" style="background-color: #2563eb; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600;">
            Verify Email Address
          </a>
        </p>
        <p style="font-size: 13px; color: #475569;">If the button does not work, copy and paste this link into your browser:</p>
        <p style="font-size: 12px; color: #0f766e; word-break: break-all;">${verificationUrl}</p>
        <p style="font-size: 12px; color: #64748b; margin-top: 24px;">This verification link expires in 24 hours.</p>
      </div>
    `,
    text: `Hello ${name},\n\nVerify your Optim account by opening this link:\n${verificationUrl}\n\nThis link expires in 24 hours.`,
  });

  if (env.nodeEnv !== 'test' && (!env.smtp.host || !env.smtp.user)) {
    console.log(`[Email Dev Preview] Verification email for ${to}: ${verificationUrl}`);
  }

  return info;
}

export async function sendPasswordResetEmail({ to, name, resetUrl }) {
  const transporter = getTransporter();
  const info = await transporter.sendMail({
    from: env.smtp.from,
    to,
    subject: 'Reset your Optim password',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
        <h2 style="color: #1d4ed8; margin-bottom: 12px;">Password Reset Request</h2>
        <p>Hello ${name},</p>
        <p>We received a request to reset the password for your Optim account.</p>
        <p style="margin: 24px 0;">
          <a href="${resetUrl}" style="background-color: #0d9488; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600;">
            Reset Password
          </a>
        </p>
        <p style="font-size: 13px; color: #475569;">If you did not request this, you can safely ignore this email.</p>
        <p style="font-size: 12px; color: #0f766e; word-break: break-all;">${resetUrl}</p>
        <p style="font-size: 12px; color: #64748b; margin-top: 24px;">This reset link expires in 1 hour.</p>
      </div>
    `,
    text: `Hello ${name},\n\nReset your Optim password by opening this link:\n${resetUrl}\n\nThis link expires in 1 hour.`,
  });

  if (env.nodeEnv !== 'test' && (!env.smtp.host || !env.smtp.user)) {
    console.log(`[Email Dev Preview] Password reset link for ${to}: ${resetUrl}`);
  }

  return info;
}

