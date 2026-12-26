import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';

const { createApp } = await import('../app.js');
const { env } = await import('../config/env.js');
const { connectDB } = await import('../config/db.js');
const { User } = await import('../models/User.js');
const { Patient } = await import('../models/Patient.js');
const { Analysis } = await import('../models/Analysis.js');
const {
  attachAuthorizedImageUrls,
  deleteAnalysisStoredAssets,
  setCloudinaryAssetFetcher,
  setCloudinaryClient,
} = await import('../services/imageStorageService.js');
const { setGoogleTokenVerifier } = await import('../controllers/googleAuthController.js');
const { resetRateLimiters } = await import('../middleware/rateLimit.js');

let mongoServer;
let app;

// Minimal valid 1x1 PNG buffer for upload & overlay tests
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const TINY_PNG_BUFFER = Buffer.from(TINY_PNG_BASE64, 'base64');

function hashToken(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

async function createVerifiedDoctor(email, name = 'Dr. Priya') {
  const agent = request.agent(app);
  await agent.post('/api/auth/signup').send({
    name,
    email,
    password: 'password123',
    confirmPassword: 'password123',
  });

  const rawToken = crypto.randomBytes(16).toString('hex');
  await User.updateOne(
    { email },
    {
      verificationTokenHash: hashToken(rawToken),
      verificationTokenExpiry: new Date(Date.now() + 3600_000),
    }
  );

  const verifyRes = await agent.get(`/api/auth/verify-email?token=${rawToken}&email=${encodeURIComponent(email)}`);
  assert.equal(verifyRes.status, 200);

  const loginRes = await agent.post('/api/auth/login').send({
    email,
    password: 'password123',
  });
  assert.equal(loginRes.status, 200);

  return { agent, user: loginRes.body.user };
}

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  app = createApp();
});

after(async () => {
  setCloudinaryClient(null);
  setCloudinaryAssetFetcher(null);
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

let mockStoredAssets = new Map();
let mockDestroyCalls = [];
let mockForceUploadFailureForKind = null;

function installMockCloudinary() {
  mockStoredAssets = new Map();
  mockDestroyCalls = [];
  mockForceUploadFailureForKind = null;

  setCloudinaryClient({
    uploader: {
      upload_stream(options, cb) {
        const chunks = [];
        return {
          end(chunk) {
            if (chunk) chunks.push(chunk);
            const buffer = Buffer.concat(chunks);
            const kind = String(options.public_id || '').split('_')[0];
            if (mockForceUploadFailureForKind && kind === mockForceUploadFailureForKind) {
              return cb(new Error(`Simulated upload failure for ${kind}`));
            }
            const fullPublicId = `${options.folder}/${options.public_id}`;
            const record = {
              public_id: fullPublicId,
              asset_id: `asset_${options.public_id}`,
              resource_type: options.resource_type || 'image',
              type: options.type || 'authenticated',
              format: options.format || 'png',
              width: 1,
              height: 1,
              bytes: buffer.length,
              version: 1,
              buffer,
            };
            mockStoredAssets.set(fullPublicId, record);
            return cb(null, record);
          },
        };
      },
      async destroy(publicId, options) {
        mockDestroyCalls.push({ publicId, options });
        mockStoredAssets.delete(publicId);
        return { result: 'ok' };
      },
    },
    utils: {
      api_sign_request(params) {
        return `sig_${params.public_id}_${params.timestamp}`;
      },
      private_download_url(publicId) {
        return `https://api.cloudinary.com/v1_1/test/image/download?public_id=${encodeURIComponent(publicId)}`;
      },
    },
  });

  setCloudinaryAssetFetcher(async (asset) => {
    const stored = mockStoredAssets.get(asset.publicId);
    if (!stored) {
      throw new Error(`Missing mock asset ${asset.publicId}`);
    }
    return {
      buffer: stored.buffer,
      contentType: stored.format === 'jpg' ? 'image/jpeg' : 'image/png',
    };
  });
}

beforeEach(async () => {
  resetRateLimiters();
  installMockCloudinary();
  await Promise.all([
    User.deleteMany({}),
    Patient.deleteMany({}),
    Analysis.deleteMany({}),
  ]);
});

describe('Optim Backend API', () => {
  it('returns health status', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });

  it('enforces signup, email verification link, login, forgot/reset password, and logout', async () => {
    const agent = request.agent(app);

    // Mismatched passwords
    const badSignup = await agent.post('/api/auth/signup').send({
      name: 'Dr. Arjun',
      email: 'arjun@optim.test',
      password: 'secret123',
      confirmPassword: 'different',
    });
    assert.equal(badSignup.status, 400);

    // Valid signup
    const signupRes = await agent.post('/api/auth/signup').send({
      name: 'Dr. Arjun',
      email: 'arjun@optim.test',
      password: 'secret123',
      confirmPassword: 'secret123',
    });
    assert.equal(signupRes.status, 201);

    // Unverified login must be rejected
    const unverifiedLogin = await agent.post('/api/auth/login').send({
      email: 'arjun@optim.test',
      password: 'secret123',
    });
    assert.equal(unverifiedLogin.status, 403);
    assert.equal(unverifiedLogin.body.code, 'EMAIL_NOT_VERIFIED');

    // Verify with token
    const rawVerifyToken = 'test_verify_token_123';
    await User.updateOne(
      { email: 'arjun@optim.test' },
      {
        verificationTokenHash: hashToken(rawVerifyToken),
        verificationTokenExpiry: new Date(Date.now() + 3600_000),
      }
    );

    const verifyRes = await agent.get(
      `/api/auth/verify-email?token=${rawVerifyToken}&email=arjun%40optim.test`
    );
    assert.equal(verifyRes.status, 200);

    // Login succeeds & sets HttpOnly cookie
    const loginRes = await agent.post('/api/auth/login').send({
      email: 'arjun@optim.test',
      password: 'secret123',
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.user.email, 'arjun@optim.test');
    const setCookieHeader = loginRes.headers['set-cookie']?.join(';') || '';
    assert.match(setCookieHeader, /optim_token=/);
    assert.match(setCookieHeader, /HttpOnly/i);

    // /me succeeds
    const meRes = await agent.get('/api/auth/me');
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.name, 'Dr. Arjun');

    // Forgot + Reset password
    const forgotRes = await agent.post('/api/auth/forgot-password').send({
      email: 'arjun@optim.test',
    });
    assert.equal(forgotRes.status, 200);

    const rawResetToken = 'reset_token_456';
    await User.updateOne(
      { email: 'arjun@optim.test' },
      {
        passwordResetTokenHash: hashToken(rawResetToken),
        passwordResetExpiry: new Date(Date.now() + 3600_000),
      }
    );

    const resetRes = await agent.post('/api/auth/reset-password').send({
      token: rawResetToken,
      email: 'arjun@optim.test',
      password: 'newpassword123',
      confirmPassword: 'newpassword123',
    });
    assert.equal(resetRes.status, 200);

    // Logout clears session
    const logoutRes = await agent.post('/api/auth/logout');
    assert.equal(logoutRes.status, 200);

    const meAfterLogout = await agent.get('/api/auth/me');
    assert.equal(meAfterLogout.status, 401);

    // Login with new password
    const reLogin = await agent.post('/api/auth/login').send({
      email: 'arjun@optim.test',
      password: 'newpassword123',
    });
    assert.equal(reLogin.status, 200);
  });

  it('manages patients with doctor ownership isolation', async () => {
    const { agent: docA } = await createVerifiedDoctor('doca@optim.test', 'Dr. A');
    const { agent: docB } = await createVerifiedDoctor('docb@optim.test', 'Dr. B');

    const createRes = await docA.post('/api/patients').send({
      patientName: 'Rohan Sharma',
      age: 58,
      gender: 'Male',
      contactInformation: {
        phone: '+91 9876543210',
        address: 'Bengaluru',
      },
      medicalHistory: 'Hypertension, family history of glaucoma',
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.patient.patientCode, 'P-00001');
    const patientId = createRes.body.patient._id;

    // Doctor B cannot view, update, or delete Doctor A's patient
    const forbiddenGet = await docB.get(`/api/patients/${patientId}`);
    assert.equal(forbiddenGet.status, 404);

    const forbiddenPut = await docB.put(`/api/patients/${patientId}`).send({ patientName: 'Hacked' });
    assert.equal(forbiddenPut.status, 404);

    const forbiddenDel = await docB.delete(`/api/patients/${patientId}`);
    assert.equal(forbiddenDel.status, 404);

    // Doctor A lists & updates
    const listRes = await docA.get('/api/patients?search=Rohan');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.patients.length, 1);

    const updateRes = await docA.put(`/api/patients/${patientId}`).send({
      age: 59,
      medicalHistory: 'Hypertension, ocular hypertension',
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.patient.age, 59);

    const deleteRes = await docA.delete(`/api/patients/${patientId}`);
    assert.equal(deleteRes.status, 200);
  });

  it('saves glaucoma analyses with authenticated Cloudinary storage, enforces image access auth, cleans up on delete/failure, and supports legacy URLs', async () => {
    const { agent: docA } = await createVerifiedDoctor('clinic@optim.test', 'Dr. Meera');
    const { agent: docB } = await createVerifiedDoctor('other@optim.test', 'Dr. Other');

    const pRes = await docA.post('/api/patients').send({
      patientName: 'Ananya Verma',
      age: 64,
      gender: 'Female',
    });
    const patientId = pRes.body.patient._id;

    const saveRes = await docA
      .post('/api/analyses')
      .field('patientId', patientId)
      .field('cdrValue', '0.72')
      .field(
        'segmentationResult',
        JSON.stringify({ cdr: 0.72, diagnosis: 'Glaucomatous', available: true })
      )
      .field(
        'classificationResult',
        JSON.stringify({
          predictedClass: 'Glaucoma',
          probabilities: { Glaucoma: 0.91, 'Non-Glaucoma': 0.09 },
          available: true,
        })
      )
      .field(
        'advancedClassificationResult',
        JSON.stringify({
          predictedClass: 'early_glucoma',
          confidence: 86.4,
          probabilities: { normal: 0.08, early_glucoma: 0.864, advanced_glucoma: 0.056 },
          available: true,
        })
      )
      .field('segmentationOverlayBase64', TINY_PNG_BASE64)
      .attach('image', TINY_PNG_BUFFER, 'fundus.png');

    assert.equal(saveRes.status, 201);
    const saved = saveRes.body.analysis;
    assert.match(saved.originalImageUrl, new RegExp(`^/api/analyses/${saved._id}/images/original\\?token=`));
    assert.match(saved.segmentationOverlayUrl, new RegExp(`^/api/analyses/${saved._id}/images/overlay\\?token=`));
    assert.equal(saved.cdrValue, 0.72);
    assert.equal(saved.classificationResult.predictedClass, 'Glaucoma');
    assert.equal(saved.advancedClassificationResult.predictedClass, 'early_glucoma');

    // Verify Cloudinary metadata in MongoDB uses non-PII authenticated assets under optim/analyses/<id>
    const storedDoc = await Analysis.findById(saved._id).lean();
    assert.match(storedDoc.originalAsset.publicId, new RegExp(`^optim/analyses/${saved._id}/original_`));
    assert.match(storedDoc.segmentationOverlayAsset.publicId, new RegExp(`^optim/analyses/${saved._id}/overlay_`));
    assert.equal(storedDoc.originalAsset.deliveryType, 'authenticated');
    assert.equal(storedDoc.segmentationOverlayAsset.deliveryType, 'authenticated');
    assert.equal(storedDoc.originalAsset.publicId.includes('Ananya'), false);
    assert.equal(mockStoredAssets.has(storedDoc.originalAsset.publicId), true);
    assert.equal(mockStoredAssets.has(storedDoc.segmentationOverlayAsset.publicId), true);

    // Authorized image proxy returns image bytes with private, no-store caching
    const imgRes = await request(app).get(saved.originalImageUrl);
    assert.equal(imgRes.status, 200);
    assert.match(imgRes.headers['cache-control'], /private, no-store/);
    assert.equal(Buffer.isBuffer(imgRes.body), true);

    const overlayRes = await request(app).get(saved.segmentationOverlayUrl);
    assert.equal(overlayRes.status, 200);

    // Unauthenticated request without token is rejected
    const noTokenRes = await request(app).get(`/api/analyses/${saved._id}/images/original`);
    assert.equal(noTokenRes.status, 401);

    // Tampered token is rejected
    const badTokenRes = await request(app).get(`/api/analyses/${saved._id}/images/original?token=invalid.jwt.token`);
    assert.equal(badTokenRes.status, 401);

    // Doctor B cannot access Doctor A's analysis or session-authenticated image
    const otherGet = await docB.get(`/api/analyses/${saved._id}`);
    assert.equal(otherGet.status, 404);
    const otherImg = await docB.get(`/api/analyses/${saved._id}/images/original`);
    assert.equal(otherImg.status, 404);

    // Dashboard stats reflect saved data
    const statsRes = await docA.get('/api/dashboard/stats');
    assert.equal(statsRes.status, 200);
    assert.equal(statsRes.body.stats.totalPatients, 1);
    assert.equal(statsRes.body.stats.totalAnalyses, 1);
    assert.equal(statsRes.body.stats.glaucomaCases, 1);
    assert.equal(statsRes.body.stats.healthyCases, 0);
    assert.equal(statsRes.body.cdrTrend.length, 1);

    // History filtering
    const historyRes = await docA.get('/api/analyses?classification=Glaucoma&stage=early_glucoma');
    assert.equal(historyRes.status, 200);
    assert.equal(historyRes.body.analyses.length, 1);

    const ehrRes = await docA.get(`/api/patients/${patientId}/analyses`);
    assert.equal(ehrRes.status, 200);
    assert.equal(ehrRes.body.analyses.length, 1);

    // Partial failure cleans up already-uploaded original asset from Cloudinary
    mockForceUploadFailureForKind = 'overlay';
    const partialFailRes = await docA
      .post('/api/analyses')
      .field('patientId', patientId)
      .field('segmentationOverlayBase64', TINY_PNG_BASE64)
      .attach('image', TINY_PNG_BUFFER, 'fundus.png');
    assert.equal(partialFailRes.status, 502);
    assert.equal(mockDestroyCalls.length, 1);
    mockForceUploadFailureForKind = null;

    // Signed direct upload flow works cleanly
    const sigRes = await docA.post('/api/analyses/upload-signature').send({ kind: 'original' });
    assert.equal(sigRes.status, 200);
    assert.ok(sigRes.body.uploadReceiptToken);
    assert.ok(sigRes.body.fullPublicId);
    const directRes = await docA
      .post('/api/analyses')
      .send({
        patientId,
        uploadReceiptToken: sigRes.body.uploadReceiptToken,
        preuploadedOriginalAsset: {
          publicId: sigRes.body.fullPublicId,
          assetId: 'direct_asset_1',
          resourceType: 'image',
          format: 'png',
          bytes: TINY_PNG_BUFFER.length,
        },
        cdrValue: 0.45,
      });
    assert.equal(directRes.status, 201);

    // Legacy local /uploads/... records stay intact in attachAuthorizedImageUrls
    const legacy = attachAuthorizedImageUrls(
      {
        _id: '507f1f77bcf86cd799439011',
        originalImageUrl: '/uploads/originals/legacy.png',
        segmentationOverlayUrl: '/uploads/overlays/legacy_ov.png',
      },
      'doc-legacy'
    );
    assert.equal(legacy.originalImageUrl, '/uploads/originals/legacy.png');
    assert.equal(legacy.segmentationOverlayUrl, '/uploads/overlays/legacy_ov.png');

    // Deleting an analysis deletes its Cloudinary assets
    const destroyBefore = mockDestroyCalls.length;
    const delRes = await docA.delete(`/api/analyses/${saved._id}`);
    assert.equal(delRes.status, 200);
    assert.equal(mockDestroyCalls.length - destroyBefore, 2);
    assert.equal(mockStoredAssets.has(storedDoc.originalAsset.publicId), false);
    assert.equal(mockStoredAssets.has(storedDoc.segmentationOverlayAsset.publicId), false);

    // Helper sanity check for deleteAnalysisStoredAssets
    await deleteAnalysisStoredAssets(null);
  });

  it('handles Google Sign-In signup, repeat login, account linking, invalid tokens, and logout', async () => {
    const previousClientId = env.googleSignIn.clientId;
    env.googleSignIn.clientId = 'test-google-web-client-id.apps.googleusercontent.com';

    try {
      const tokenPayloads = new Map([
        [
          'valid-new-google-token',
          {
            sub: 'google-uid-1001',
            email: 'newdoc@gmail.com',
            email_verified: true,
            name: 'Dr. Google New',
            picture: 'https://lh3.googleusercontent.com/avatar1.png',
            iss: 'https://accounts.google.com',
          },
        ],
        [
          'unverified-google-email-token',
          {
            sub: 'google-uid-1002',
            email: 'unverified@gmail.com',
            email_verified: false,
            name: 'Unverified User',
            iss: 'accounts.google.com',
          },
        ],
        [
          'wrong-issuer-token',
          {
            sub: 'google-uid-1003',
            email: 'badiss@gmail.com',
            email_verified: true,
            name: 'Bad Issuer',
            iss: 'https://evil.example.com',
          },
        ],
        [
          'link-existing-verified-token',
          {
            sub: 'google-uid-2001',
            email: 'linked@optim.test',
            email_verified: true,
            name: 'Dr. Linked',
            picture: 'https://lh3.googleusercontent.com/linked.png',
            iss: 'https://accounts.google.com',
          },
        ],
      ]);

      setGoogleTokenVerifier(async (idToken) => {
        if (!tokenPayloads.has(idToken)) {
          throw new Error('Wrong number of segments in token');
        }
        return tokenPayloads.get(idToken);
      });

      const agent = request.agent(app);

      // 1. Missing token -> 400
      const missingRes = await agent.post('/api/auth/google').send({});
      assert.equal(missingRes.status, 400);

      // 2. Invalid/malformed token -> 401
      const invalidRes = await agent.post('/api/auth/google').send({
        credential: 'invalid.token.value',
      });
      assert.equal(invalidRes.status, 401);

      // 3. Wrong issuer -> 401
      const badIssRes = await agent.post('/api/auth/google').send({
        credential: 'wrong-issuer-token',
      });
      assert.equal(badIssRes.status, 401);

      // 4. Unverified Google email -> 403
      const unverifiedRes = await agent.post('/api/auth/google').send({
        credential: 'unverified-google-email-token',
      });
      assert.equal(unverifiedRes.status, 403);

      // 5. First-time Google signup creates verified user & sets HttpOnly JWT cookie
      const firstGoogleLogin = await agent.post('/api/auth/google').send({
        credential: 'valid-new-google-token',
      });
      assert.equal(firstGoogleLogin.status, 200);
      assert.equal(firstGoogleLogin.body.user.email, 'newdoc@gmail.com');
      assert.equal(firstGoogleLogin.body.user.isEmailVerified, true);
      assert.equal(firstGoogleLogin.body.user.hasGoogleLinked, true);
      const cookieHeader = firstGoogleLogin.headers['set-cookie']?.join(';') || '';
      assert.match(cookieHeader, /optim_token=/);
      assert.match(cookieHeader, /HttpOnly/i);

      // 6. Protected routes work after Google login
      const meRes = await agent.get('/api/auth/me');
      assert.equal(meRes.status, 200);
      assert.equal(meRes.body.user.email, 'newdoc@gmail.com');

      const patientsRes = await agent.get('/api/patients');
      assert.equal(patientsRes.status, 200);

      // 7. Password login on Google-only account returns clean 401 (does not crash)
      const pwAttempt = await request(app).post('/api/auth/login').send({
        email: 'newdoc@gmail.com',
        password: 'somepassword',
      });
      assert.equal(pwAttempt.status, 401);

      // 8. Logout clears session & blocks protected routes
      const logoutRes = await agent.post('/api/auth/logout');
      assert.equal(logoutRes.status, 200);
      const afterLogout = await agent.get('/api/auth/me');
      assert.equal(afterLogout.status, 401);

      // 9. Repeat Google login with existing Google account logs in without duplicate user
      const repeatLogin = await agent.post('/api/auth/google').send({
        credential: 'valid-new-google-token',
      });
      assert.equal(repeatLogin.status, 200);
      const countGoogleUser = await User.countDocuments({ email: 'newdoc@gmail.com' });
      assert.equal(countGoogleUser, 1);

      // 10. Link Google to an existing verified email/password account
      const { user: pwUser } = await createVerifiedDoctor('linked@optim.test', 'Dr. Linked');
      const linkAgent = request.agent(app);
      const linkRes = await linkAgent.post('/api/auth/google').send({
        credential: 'link-existing-verified-token',
      });
      assert.equal(linkRes.status, 200);
      assert.equal(linkRes.body.user.id, pwUser.id);
      assert.equal(linkRes.body.user.hasGoogleLinked, true);

      const linkedCount = await User.countDocuments({ email: 'linked@optim.test' });
      assert.equal(linkedCount, 1);

      // Original password login still works after Google linking
      const pwStillWorks = await request(app).post('/api/auth/login').send({
        email: 'linked@optim.test',
        password: 'password123',
      });
      assert.equal(pwStillWorks.status, 200);
    } finally {
      setGoogleTokenVerifier(null);
      env.googleSignIn.clientId = previousClientId;
    }
  });

  it('exports Vercel serverless handler and caches MongoDB connection', async () => {
    const { default: vercelHandler } = await import('../index.js');
    assert.equal(typeof vercelHandler, 'function');

    const conn1 = await connectDB(mongoServer.getUri());
    const conn2 = await connectDB(mongoServer.getUri());
    assert.equal(conn1, conn2);

    const healthRes = await request(vercelHandler).get('/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.body.status, 'ok');

    const unauthRes = await request(vercelHandler).get('/api/patients');
    assert.equal(unauthRes.status, 401);
  });

  it('supports rate-limited demo login, isolates doctor records, and blocks password/email/account mutations for demo user', async () => {
    const previousDemoEmail = env.demoUser.email;
    const previousDemoPassword = env.demoUser.password;
    const demoEmail = 'demo.clinic@optim.test';
    const demoPassword = 'DemoOnlySafeTestValue!9';

    env.demoUser.email = demoEmail;
    env.demoUser.password = demoPassword;

    try {
      // Missing demo account in DB is rejected without auto-creating a user
      const missingRes = await request(app).post('/api/auth/demo-login');
      assert.equal(missingRes.status, 401);
      assert.equal(await User.countDocuments({ email: demoEmail }), 0);

      // Seed the pre-verified demo user in DB (simulating existing MongoDB Atlas account)
      const demoPasswordHash = await bcrypt.hash(demoPassword, 10);
      const seededDemo = await User.create({
        name: 'Optim Demo Clinician',
        email: demoEmail,
        passwordHash: demoPasswordHash,
        isEmailVerified: true,
      });

      // Normal doctor creates a private patient record
      const { agent: realDoctor } = await createVerifiedDoctor('real.doctor@optim.test', 'Dr. Real');
      const privPatientRes = await realDoctor.post('/api/patients').send({
        patientName: 'Confidential Patient',
        age: 61,
        gender: 'Male',
      });
      assert.equal(privPatientRes.status, 201);
      const privPatientId = privPatientRes.body.patient._id;

      // Demo login succeeds, returns same auth response & HttpOnly cookie, and never leaks password
      const demoAgent = request.agent(app);
      const demoRes = await demoAgent.post('/api/auth/demo-login');
      assert.equal(demoRes.status, 200);
      assert.equal(demoRes.body.message, 'Login successful');
      assert.equal(demoRes.body.user.id, String(seededDemo._id));
      assert.equal(demoRes.body.user.email, demoEmail);
      assert.equal(demoRes.body.user.isDemo, true);
      assert.equal(JSON.stringify(demoRes.body).includes(demoPassword), false);
      assert.ok(
        demoRes.headers['set-cookie']?.some((c) => c.startsWith('optim_token=') && c.includes('HttpOnly'))
      );

      // Does not create duplicate users
      assert.equal(await User.countDocuments({ email: demoEmail }), 1);

      // Authenticated demo session works and isolates away other doctors' patients
      const meRes = await demoAgent.get('/api/auth/me');
      assert.equal(meRes.status, 200);
      assert.equal(meRes.body.user.isDemo, true);

      const isolatedList = await demoAgent.get('/api/patients');
      assert.equal(isolatedList.status, 200);
      assert.equal(isolatedList.body.patients.length, 0);

      const forbiddenPatient = await demoAgent.get(`/api/patients/${privPatientId}`);
      assert.equal(forbiddenPatient.status, 404);

      // Demo user cannot reset password, change password/email, or delete account
      const forgotRes = await request(app).post('/api/auth/forgot-password').send({ email: demoEmail });
      assert.equal(forgotRes.status, 403);
      assert.equal(forgotRes.body.code, 'DEMO_ACCOUNT_RESTRICTED');

      const rawResetToken = crypto.randomBytes(16).toString('hex');
      await User.updateOne(
        { _id: seededDemo._id },
        {
          passwordResetTokenHash: crypto.createHash('sha256').update(rawResetToken).digest('hex'),
          passwordResetExpiry: new Date(Date.now() + 3600_000),
        }
      );
      const resetRes = await request(app).post('/api/auth/reset-password').send({
        token: rawResetToken,
        email: demoEmail,
        password: 'NewPassword123',
        confirmPassword: 'NewPassword123',
      });
      assert.equal(resetRes.status, 403);
      assert.equal(resetRes.body.code, 'DEMO_ACCOUNT_RESTRICTED');

      const changePwRes = await demoAgent.post('/api/auth/change-password').send({ password: 'x' });
      assert.equal(changePwRes.status, 403);
      const changeEmailRes = await demoAgent.put('/api/auth/email').send({ email: 'other@optim.test' });
      assert.equal(changeEmailRes.status, 403);
      const delAccountRes = await demoAgent.delete('/api/auth/account');
      assert.equal(delAccountRes.status, 403);

      // Rate limiting kicks in after exceeding window threshold (2 prior calls + 18 more = 20 succeed; 21st returns 429)
      for (let i = 0; i < 18; i += 1) {
        const r = await request(app).post('/api/auth/demo-login');
        assert.equal(r.status, 200);
      }
      const limitedRes = await request(app).post('/api/auth/demo-login');
      assert.equal(limitedRes.status, 429);
      assert.equal(limitedRes.body.code, 'RATE_LIMIT_EXCEEDED');
    } finally {
      env.demoUser.email = previousDemoEmail;
      env.demoUser.password = previousDemoPassword;
      resetRateLimiters();
    }
  });
});

