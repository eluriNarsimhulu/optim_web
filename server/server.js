import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';

async function startServer() {
  try {
    await connectDB(env.mongodbUri);
    console.log('Connected to MongoDB');

    const app = createApp();
    app.listen(env.port, () => {
      console.log(`Optim API server running on http://localhost:${env.port}`);
    });
  } catch (err) {
    console.error('Failed to start Optim API server:', err);
    process.exit(1);
  }
}

startServer();

