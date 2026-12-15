
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { createApp } from './app.js';
import { verifyGmailOAuth2 } from './services/emailService.js';

async function startServer() {
  try {
    await connectDB(env.mongodbUri);

    console.log('Connected to MongoDB');

    const gmailReady = await verifyGmailOAuth2();

    if (!gmailReady) {
      console.error(
        'WARNING: Gmail OAuth2 is unavailable. Email sending will fail until configuration is corrected.'
      );
    }

    const app = createApp();

    app.listen(env.port, () => {
      console.log(
        `Optim API server running on http://localhost:${env.port}`
      );
    });
  } catch (error) {
    console.error(
      'Failed to start Optim API server:',
      error
    );

    process.exit(1);
  }
}

startServer();
