import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentFile = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFile);

dotenv.config({
  path: path.resolve(currentDirectory, '../.env'),
});

export const env = {
  port: Number(process.env.PORT) || 5001,

  nodeEnv: process.env.NODE_ENV || 'development',

  mongodbUri:
    process.env.MONGODB_URI ||
    'mongodb://127.0.0.1:27017/optim_glaucoma',

  jwtSecret:
    process.env.JWT_SECRET ||
    'change_this_secret_in_production',

  jwtExpiresIn:
    process.env.JWT_EXPIRES_IN || '7d',

  clientUrl:
    process.env.CLIENT_URL || 'http://localhost:5173',

  googleOAuth: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',

    clientSecret:
      process.env.GOOGLE_CLIENT_SECRET || '',

    redirectUri:
      process.env.GOOGLE_REDIRECT_URI ||
      'http://localhost:53682/oauth2callback',

    refreshToken:
      process.env.GOOGLE_REFRESH_TOKEN || '',

    senderEmail:
      process.env.GMAIL_SENDER_EMAIL || '',
  },

  googleSignIn: {
    clientId: process.env.GOOGLE_SIGNIN_CLIENT_ID || '',
  },

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },

  demoUser: {
    email: (process.env.DEMO_USER_EMAIL || '').trim().toLowerCase(),
    password: process.env.DEMO_USER_PASSWORD || '',
  },
};
