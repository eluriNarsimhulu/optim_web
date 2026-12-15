import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';

const { createApp } = await import('../app.js');
const { User } = await import('../models/User.js');
const { Patient } = await import('../models/Patient.js');
const { Analysis } = await import('../models/Analysis.js');
const { deleteUploadedFile } = await import('../services/imageStorageService.js');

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
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

beforeEach(async () => {
  const analyses = await Analysis.find({}).lean();
  for (const a of analyses) {
    deleteUploadedFile(a.originalImageUrl);
    deleteUploadedFile(a.segmentationOverlayUrl);
  }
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

  it('saves glaucoma analyses with file storage, updates dashboard stats, and filters history', async () => {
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
    assert.match(saved.originalImageUrl, /^\/uploads\/originals\//);
    assert.match(saved.segmentationOverlayUrl, /^\/uploads\/overlays\//);
    assert.equal(saved.cdrValue, 0.72);
    assert.equal(saved.classificationResult.predictedClass, 'Glaucoma');
    assert.equal(saved.advancedClassificationResult.predictedClass, 'early_glucoma');

    // Verify files exist on disk
    const origPath = path.resolve(process.cwd(), saved.originalImageUrl.slice(1));
    const overPath = path.resolve(process.cwd(), saved.segmentationOverlayUrl.slice(1));
    assert.equal(fs.existsSync(origPath), true);
    assert.equal(fs.existsSync(overPath), true);

    // Doctor B cannot access Doctor A's analysis
    const otherGet = await docB.get(`/api/analyses/${saved._id}`);
    assert.equal(otherGet.status, 404);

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
  });
});

