
import 'dotenv/config';
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { google } from 'googleapis';

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

const REDIRECT_URI =
    'http://localhost:53682/oauth2callback';

const SCOPES = [
    'https://www.googleapis.com/auth/gmail.send',
];

if (!CLIENT_ID || !CLIENT_SECRET) {
    console.error(
        'Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET in server/.env'
    );
    process.exit(1);
}

const oauth2Client = new google.auth.OAuth2(
    CLIENT_ID,
    CLIENT_SECRET,
    REDIRECT_URI
);

const state = randomBytes(24).toString('hex');

const authorizationUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: SCOPES,
    state,
});

const server = http.createServer(async (req, res) => {
    const requestUrl = new URL(
        req.url,
        REDIRECT_URI
    );

    if (requestUrl.pathname !== '/oauth2callback') {
        res.writeHead(404);
        res.end('Not found');
        return;
    }

    if (requestUrl.searchParams.get('state') !== state) {
        res.writeHead(400);
        res.end('Invalid OAuth state.');
        return;
    }

    const error = requestUrl.searchParams.get('error');

    if (error) {
        res.writeHead(400);
        res.end('Google authorization was denied. Check your terminal.');
        console.error('Google OAuth error:', error);
        server.close();
        return;
    }

    const code = requestUrl.searchParams.get('code');

    if (!code) {
        res.writeHead(400);
        res.end('Authorization code missing.');
        return;
    }

    try {
        const { tokens } = await oauth2Client.getToken(code);

        if (!tokens.refresh_token) {
            throw new Error(
                'Google did not return a refresh token. Revoke the existing Optim authorization and run the setup again.'
            );
        }

        res.writeHead(200, {
            'Content-Type': 'text/html',
        });

        res.end(`
      <html>
        <body style="font-family:Arial;padding:40px">
          <h2>Optim Gmail OAuth setup successful!</h2>
          <p>You can close this browser window and return to your terminal.</p>
        </body>
      </html>
    `);

        console.log('\nGoogle OAuth authorization successful!\n');
        console.log('Add this refresh token to server/.env:\n');
        console.log(`GOOGLE_REFRESH_TOKEN=${tokens.refresh_token}`);
        console.log('\nKeep this token private.');

        server.close();
    } catch (err) {
        console.error('OAuth token exchange failed:', err.message);

        res.writeHead(500);
        res.end('OAuth setup failed. Check your terminal.');
        server.close();
    }
});

server.listen(53682, 'localhost', () => {
    console.log('\nOptim Gmail OAuth Setup\n');
    console.log('Open this URL in your browser:\n');
    console.log(authorizationUrl);
    console.log('\nWaiting for Google authorization...');
});
