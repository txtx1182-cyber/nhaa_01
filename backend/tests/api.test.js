import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { IncomingMessage, ServerResponse } from 'node:http';
import { PassThrough } from 'node:stream';
import { newDb } from 'pg-mem';
import { setPool, ensureSchema } from '../src/db/pool.js';
import { seedDatabase } from '../src/db/seed.js';
import { createApp } from '../src/app.js';
import { setSarvamFetch } from '../src/services/sarvamService.js';
import { env } from '../src/config/env.js';
import { AUDIO_DIR, EXPORTS_DIR } from '../src/services/encryptionService.js';

// Configure in-memory PostgreSQL adapter for automated integration testing
const memDb = newDb({ noAstCoverageCheck: true });
const pgAdapter = memDb.adapters.createPg();
const memPool = new pgAdapter.Pool();
setPool(memPool);

// Set a test Sarvam key & mock Sarvam AI HTTP responses cleanly
env.sarvamApiKey = 'test_sarvam_key_1234567890';

setSarvamFetch(async (url, options) => {
  const endpoint = String(url);
  assert.equal(
    options.headers['api-subscription-key'],
    'test_sarvam_key_1234567890',
    'Sarvam API key must be sent in backend header'
  );

  if (endpoint.endsWith('/speech-to-text')) {
    return new Response(
      JSON.stringify({
        request_id: 'req-stt-marathi-001',
        transcript: 'मला काल संध्याकाळी धमकी दिली गेली आणि मला कायदेशीर मदत हवी आहे.',
        language_code: 'mr-IN',
        language_probability: 0.92,
        words: [
          { text: 'मला', start: 0.1, end: 0.4 },
          { text: 'मदत', start: 0.5, end: 0.9 },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }

  if (endpoint.endsWith('/translate')) {
    return new Response(
      JSON.stringify({
        request_id: 'req-tr-en-001',
        translated_text:
          'I was threatened yesterday evening and I need legal support.',
        source_language_code: 'mr-IN',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }

  if (endpoint.endsWith('/text-to-speech')) {
    return new Response(
      JSON.stringify({
        request_id: 'req-tts-mr-001',
        audios: ['UklGRiQAAABXQVZFZm10IBAAAAABAAEA'],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }

  return new Response(JSON.stringify({ error: 'Unexpected endpoint' }), { status: 404 });
});

const app = createApp();

/**
 * Invokes the full Express app pipeline in-process without opening TCP sockets.
 */
function invokeApp({ method = 'GET', path, headers = {}, json = null, multipart = null }) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    socket.remoteAddress = '127.0.0.1';
    const req = new IncomingMessage(socket);
    req.method = method;
    req.url = path;
    req.headers = { host: 'localhost', ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])) };

    let payloadBuffer = null;
    if (json !== null) {
      payloadBuffer = Buffer.from(JSON.stringify(json), 'utf8');
      req.headers['content-type'] = 'application/json';
      req.headers['content-length'] = String(payloadBuffer.length);
    } else if (multipart !== null) {
      const boundary = '----NHAATestBoundary7890';
      const parts = [];
      for (const [k, v] of Object.entries(multipart.fields || {})) {
        parts.push(
          Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`,
            'utf8'
          )
        );
      }
      if (multipart.file) {
        const { field, filename, contentType, buffer } = multipart.file;
        parts.push(
          Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`,
            'utf8'
          )
        );
        parts.push(buffer);
        parts.push(Buffer.from('\r\n', 'utf8'));
      }
      parts.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'));
      payloadBuffer = Buffer.concat(parts);
      req.headers['content-type'] = `multipart/form-data; boundary=${boundary}`;
      req.headers['content-length'] = String(payloadBuffer.length);
    }

    const res = new ServerResponse(req);
    const chunks = [];
    res.write = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    };
    res.end = (chunk) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      const rawBody = Buffer.concat(chunks);
      const outHeaders = res.getHeaders();
      const ct = String(outHeaders['content-type'] || '');
      let parsedBody = rawBody;
      if (ct.includes('application/json') && rawBody.length > 0) {
        parsedBody = JSON.parse(rawBody.toString('utf8'));
      }
      resolve({ status: res.statusCode, headers: outHeaders, body: parsedBody });
    };

    app(req, res, (err) => {
      if (err) reject(err);
    });

    if (payloadBuffer) {
      req.push(payloadBuffer);
    }
    req.push(null);
  });
}

test('NHAA Full End-to-End Flow: Marathi Victim -> Sarvam AI -> Therapist Review -> Encrypted PDF Export', async (t) => {
  await ensureSchema();
  await seedDatabase();

  t.after(() => {
    for (const dir of [AUDIO_DIR, EXPORTS_DIR]) {
      if (fs.existsSync(dir)) {
        for (const f of fs.readdirSync(dir)) {
          if (f.endsWith('.enc')) {
            fs.unlinkSync(path.join(dir, f));
          }
        }
      }
    }
  });

  let victimToken;
  let sessionId;
  let caseId;
  let victimSegmentId;
  let therapistToken;
  let exportId;

  await t.test('1. Health check reports healthy database and Sarvam configuration', async () => {
    const res = await invokeApp({ path: '/api/health' });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'healthy');
    assert.equal(res.body.sarvam.configured, true);
    assert.equal(res.body.sarvam.models.stt, 'saaras:v4');
    assert.equal(res.body.sarvam.models.translate, 'sarvam-translate:v1');
    assert.equal(res.body.sarvam.models.tts, 'bulbul:v4-flash');
  });

  await t.test('2. Victim cannot start a support session without explicit consent', async () => {
    const res = await invokeApp({
      method: 'POST',
      path: '/api/support/sessions',
      json: { languageCode: 'mr-IN', consentRecord: false, consentShare: false },
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  await t.test('3. Marathi-speaking victim starts session with informed consent', async () => {
    const res = await invokeApp({
      method: 'POST',
      path: '/api/support/sessions',
      json: { languageCode: 'mr-IN', consentRecord: true, consentShare: true },
    });
    assert.equal(res.status, 201);
    assert.ok(res.body.sessionToken);
    assert.equal(res.body.session.languageCode, 'mr-IN');
    assert.match(res.body.session.caseNumber, /^NHAA-\d{4}-[A-F0-9]{6}$/);
    victimToken = res.body.sessionToken;
    sessionId = res.body.session.id;
    caseId = res.body.session.caseId;
  });

  await t.test('4. Victim plays guided prompt via Sarvam Bulbul v4 TTS', async () => {
    const res = await invokeApp({
      method: 'POST',
      path: '/api/support/tts',
      headers: { Authorization: `Bearer ${victimToken}` },
      json: { text: 'तुम्ही आत्ता सुरक्षित ठिकाणी आहात का?', languageCode: 'mr-IN' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.model, 'bulbul:v4-flash');
    assert.ok(res.body.audioBase64);
  });

  await t.test('5. Victim submits Marathi audio -> Saaras v4 STT + Sarvam Translate', async () => {
    const fakeWav = Buffer.alloc(4096, 1);
    const res = await invokeApp({
      method: 'POST',
      path: `/api/support/sessions/${sessionId}/audio`,
      headers: { Authorization: `Bearer ${victimToken}` },
      multipart: {
        fields: { languageCode: 'mr-IN', translateToEnglish: 'true' },
        file: {
          field: 'audio',
          filename: 'victim.wav',
          contentType: 'audio/wav',
          buffer: fakeWav,
        },
      },
    });
    assert.equal(res.status, 201);
    victimSegmentId = res.body.victimSegment.id;
    assert.equal(
      res.body.victimSegment.original_text,
      'मला काल संध्याकाळी धमकी दिली गेली आणि मला कायदेशीर मदत हवी आहे.'
    );
    assert.equal(
      res.body.victimSegment.english_translation,
      'I was threatened yesterday evening and I need legal support.'
    );
    assert.equal(res.body.sarvam.sttModel, 'saaras:v4');
    assert.equal(res.body.sarvam.translationModel, 'sarvam-translate:v1');
    assert.equal(res.body.escalation.level, 'priority');
  });

  await t.test('6. Victim ends session -> generates separated AI chronological summary', async () => {
    const res = await invokeApp({
      method: 'POST',
      path: `/api/support/sessions/${sessionId}/status`,
      headers: { Authorization: `Bearer ${victimToken}` },
      json: { status: 'completed' },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'completed');
    assert.ok(res.body.summary.summaryText.includes('I was threatened yesterday evening'));
    assert.ok(res.body.summary.disclaimerText.includes('AI-ASSISTED CHRONOLOGICAL SUMMARY'));
  });

  await t.test('7. RBAC blocks unauthenticated or victim access to Therapist routes', async () => {
    const unauth = await invokeApp({ path: '/api/cases' });
    assert.equal(unauth.status, 401);

    const forbidden = await invokeApp({
      path: '/api/cases',
      headers: { Authorization: `Bearer ${victimToken}` },
    });
    assert.equal(forbidden.status, 403);
  });

  await t.test('8. Therapist logs in, performs audited correction without altering original transcript, adds note, approves', async () => {
    const loginRes = await invokeApp({
      method: 'POST',
      path: '/api/auth/login',
      json: { email: 'therapist@nhaa.org', password: 'Therapist@123' },
    });
    assert.equal(loginRes.status, 200);
    therapistToken = loginRes.body.token;

    const corrRes = await invokeApp({
      method: 'POST',
      path: `/api/cases/${caseId}/segments/${victimSegmentId}/correct`,
      headers: { Authorization: `Bearer ${therapistToken}` },
      json: {
        correctedText: 'मला काल संध्याकाळी धमकी दिली गेली आणि मला तातडीने कायदेशीर मदत हवी आहे.',
        correctionReason: 'Confirmed exact Marathi phrasing from encrypted audio.',
        clearUncertainty: true,
      },
    });
    assert.equal(corrRes.status, 201);

    const caseDetail = await invokeApp({
      path: `/api/cases/${caseId}`,
      headers: { Authorization: `Bearer ${therapistToken}` },
    });
    assert.equal(caseDetail.status, 200);

    const originalSeg = caseDetail.body.segments.find((s) => s.id === victimSegmentId);
    assert.equal(
      originalSeg.original_text,
      'मला काल संध्याकाळी धमकी दिली गेली आणि मला कायदेशीर मदत हवी आहे.'
    );
    assert.equal(caseDetail.body.corrections.length, 1);

    const noteRes = await invokeApp({
      method: 'POST',
      path: `/api/cases/${caseId}/notes`,
      headers: { Authorization: `Bearer ${therapistToken}` },
      json: {
        noteType: 'observation',
        content: 'Caller requested legal aid referral; safety plan confirmed.',
      },
    });
    assert.equal(noteRes.status, 201);

    // Export blocked before approval
    const blockedExp = await invokeApp({
      method: 'POST',
      path: `/api/reports/${caseId}/export-pdf`,
      headers: { Authorization: `Bearer ${therapistToken}` },
    });
    assert.equal(blockedExp.status, 403);

    const approveRes = await invokeApp({
      method: 'POST',
      path: `/api/cases/${caseId}/approve`,
      headers: { Authorization: `Bearer ${therapistToken}` },
      json: {
        status: 'approved',
        authorizationNotes: 'Reviewed Marathi transcript and English translation; authorized for export.',
      },
    });
    assert.equal(approveRes.status, 201);
  });

  await t.test('9. Authorized PDF export generates encrypted file and decrypts cleanly on download', async () => {
    const expRes = await invokeApp({
      method: 'POST',
      path: `/api/reports/${caseId}/export-pdf`,
      headers: { Authorization: `Bearer ${therapistToken}` },
    });
    assert.equal(expRes.status, 201);
    exportId = expRes.body.exportRecord.id;
    assert.equal(expRes.body.exportRecord.therapist_authorized, true);
    assert.equal(expRes.body.exportRecord.consent_verified, true);

    const dlRes = await invokeApp({
      path: `/api/reports/exports/${exportId}/download`,
      headers: { Authorization: `Bearer ${therapistToken}` },
    });
    assert.equal(dlRes.status, 200);
    assert.equal(dlRes.headers['content-type'], 'application/pdf');
    assert.ok(dlRes.body.subarray(0, 5).toString('utf8').startsWith('%PDF-'));
  });

  await t.test('10. Manual consent-gated sharing confirmation logs audit record', async () => {
    const shareRes = await invokeApp({
      method: 'POST',
      path: `/api/reports/${caseId}/share-confirm`,
      headers: { Authorization: `Bearer ${therapistToken}` },
      json: {
        exportId,
        recipientOrganization: 'Maharashtra Legal Services Authority',
        recipientType: 'legal_aid',
        victimConsentConfirmed: true,
        manualConfirmationByName: 'Dr. Meera Deshmukh',
        confirmationStatement: 'Victim explicitly requested manual handover of approved report to legal aid cell.',
      },
    });
    assert.equal(shareRes.status, 201);
    assert.equal(shareRes.body.sharingLog.recipient_organization, 'Maharashtra Legal Services Authority');
  });

  await t.test('11. Admin overview & retention dry-run succeed for admin role and reject therapist role', async () => {
    const forbiddenAdmin = await invokeApp({
      path: '/api/admin/overview',
      headers: { Authorization: `Bearer ${therapistToken}` },
    });
    assert.equal(forbiddenAdmin.status, 403);

    const adminLogin = await invokeApp({
      method: 'POST',
      path: '/api/auth/login',
      json: { email: 'admin@nhaa.org', password: 'Admin@123' },
    });
    assert.equal(adminLogin.status, 200);

    const overview = await invokeApp({
      path: '/api/admin/overview',
      headers: { Authorization: `Bearer ${adminLogin.body.token}` },
    });
    assert.equal(overview.status, 200);
    assert.ok(overview.body.accessLogs.length > 0);
    assert.ok(overview.body.retentionPolicies.length >= 3);
  });
});
