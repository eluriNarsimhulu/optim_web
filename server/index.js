import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';

const app = createApp();

export default async function handler(req, res) {
  try {
    await connectDB(env.mongodbUri);
  } catch (error) {
    console.error('MongoDB connection error:', error);
    return res.status(500).json({ error: 'Database connection unavailable' });
  }

  return app(req, res);
}

export { app };

