
import { google } from 'googleapis';
import { env } from '../config/env.js';

let oauthClient;
let gmailClient;

function getOAuthClient() {
  if (oauthClient) return oauthClient;

  const config = env.googleOAuth;

  if (
    !config.clientId ||
    !config.clientSecret ||
    !config.refreshToken ||
    !config.senderEmail
  ) {
    throw new Error(
      'Gmail OAuth2 is not configured. Check GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN and GMAIL_SENDER_EMAIL.'
    );
  }

  oauthClient = new google.auth.OAuth2(
    config.clientId,
    config.clientSecret,
    config.redirectUri
  );

  oauthClient.setCredentials({
    refresh_token: config.refreshToken,
  });

  return oauthClient;
}

function getGmailClient() {
  if (gmailClient) return gmailClient;

  gmailClient = google.gmail({
    version: 'v1',
    auth: getOAuthClient(),
  });

  return gmailClient;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);
}

function encodeSubject(subject) {
  return `=?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`;
}

function buildRawEmail({ to, subject, html, text }) {
  const boundary = `optim_${Date.now()}`;

  const sender = env.googleOAuth.senderEmail;

  const message = [
    `From: Optim Glaucoma AI <${sender}>`,
    `To: ${to}`,
    `Subject: ${encodeSubject(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(text, 'utf8').toString('base64'),
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(html, 'utf8').toString('base64'),
    '',
    `--${boundary}--`,
  ].join('\r\n');

  return Buffer.from(message)
    .toString('base64url');
}

async function sendEmail({ to, subject, html, text }) {
  if (process.env.NODE_ENV === 'test') {
    return { id: 'test-message-id' };
  }

  try {
    const gmail = getGmailClient();

    const raw = buildRawEmail({
      to,
      subject,
      html,
      text,
    });

    const response = await gmail.users.messages.send({
      userId: 'me',
      requestBody: { raw },
    });

    console.log(
      `[Optim email] ${subject} accepted by Gmail. Message ID:`,
      response.data.id
    );

    return response.data;
  } catch (error) {
    console.error(
      '[Optim Gmail OAuth2] Email delivery failed:',
      error.response?.data || error.message
    );

    throw new Error(
      'Unable to send email through Gmail OAuth2. Check Google OAuth credentials, refresh token and Gmail API configuration.'
    );
  }
}

// Verify OAuth refresh token and Gmail API access.
export async function verifyGmailOAuth2() {
  try {
    const client = getOAuthClient();

    const accessToken = await client.getAccessToken();

    if (!accessToken.token) {
      throw new Error('Google did not return an access token.');
    }

    console.log('Gmail OAuth2 authentication successful.');
    console.log(
      'Gmail sender:',
      env.googleOAuth.senderEmail
    );

    return true;
  } catch (error) {
    console.error(
      'Gmail OAuth2 verification failed:',
      error.response?.data || error.message
    );

    return false;
  }
}

export async function sendVerificationEmail({
  to,
  name,
  verificationUrl,
}) {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(verificationUrl);

  return sendEmail({
    to,
    subject: 'Verify your Optim account',

    html: `
      <div style="
        font-family:Arial,sans-serif;
        max-width:560px;
        margin:auto;
        padding:24px;
        color:#0f172a;
      ">
        <h2 style="color:#1d4ed8;">
          Welcome to Optim
        </h2>

        <p>Hello ${safeName},</p>

        <p>
          Please verify your email address to activate
          your Optim Glaucoma Screening workspace.
        </p>

        <p style="margin:24px 0;">
          <a href="${safeUrl}" style="
            background:#2563eb;
            color:white;
            padding:12px 24px;
            border-radius:8px;
            text-decoration:none;
            font-weight:bold;
          ">
            Verify Email Address
          </a>
        </p>

        <p style="font-size:13px;color:#475569;">
          If the button does not work, copy this link:
        </p>

        <p style="font-size:12px;word-break:break-all;">
          ${safeUrl}
        </p>

        <p style="font-size:12px;color:#64748b;">
          This link expires in 24 hours.
        </p>

        <p>Optim Team</p>
      </div>
    `,

    text: `
Hello ${name},

Please verify your Optim account:

${verificationUrl}

This link expires in 24 hours.

Optim Team
    `,
  });
}

export async function sendPasswordResetEmail({
  to,
  name,
  resetUrl,
}) {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(resetUrl);

  return sendEmail({
    to,
    subject: 'Reset your Optim password',

    html: `
      <div style="
        font-family:Arial,sans-serif;
        max-width:560px;
        margin:auto;
        padding:24px;
        color:#0f172a;
      ">
        <h2 style="color:#1d4ed8;">
          Password Reset Request
        </h2>

        <p>Hello ${safeName},</p>

        <p>
          We received a request to reset your
          Optim account password.
        </p>

        <p style="margin:24px 0;">
          <a href="${safeUrl}" style="
            background:#0d9488;
            color:white;
            padding:12px 24px;
            border-radius:8px;
            text-decoration:none;
            font-weight:bold;
          ">
            Reset Password
          </a>
        </p>

        <p>
          If you did not request this, you can
          safely ignore this email.
        </p>

        <p style="font-size:12px;word-break:break-all;">
          ${safeUrl}
        </p>

        <p style="font-size:12px;color:#64748b;">
          This link expires in one hour.
        </p>

        <p>Optim Team</p>
      </div>
    `,

    text: `
Hello ${name},

Reset your Optim password using this link:

${resetUrl}

This link expires in one hour.

Optim Team
    `,
  });
}
