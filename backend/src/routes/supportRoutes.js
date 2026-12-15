import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { env } from '../config/env.js';
import { authenticate, signVictimSessionToken } from '../middleware/auth.js';
import { audioUpload } from '../middleware/upload.js';
import { recordAccessLog } from '../middleware/auditLogger.js';
import {
  transcribeSpeech,
  translateText,
  synthesizeSpeech,
} from '../services/sarvamService.js';
import {
  THERAPIST_APPROVED_STEPS,
  getGuidanceStep,
  evaluateEscalationSignals,
  getGentleAcknowledgment,
  buildNeutralChronologicalSummary,
} from '../services/guidanceService.js';
import { AUDIO_DIR, saveEncryptedFile } from '../services/encryptionService.js';
import { generateCaseNumber, generateSessionCode, generateUuid } from '../utils/ids.js';

const router = express.Router();

const SUPPORTED_LANGS = ['mr-IN', 'hi-IN', 'en-IN'];

const startSessionSchema = z.object({
  languageCode: z.enum(['mr-IN', 'hi-IN', 'en-IN']).default('mr-IN'),
  consentRecord: z.literal(true, {
    errorMap: () => ({ message: 'Explicit victim consent is required before recording or processing.' }),
  }),
  consentShare: z.boolean().default(false),
});

function assertSessionAccess(req, sessionId) {
  if (!req.user) return false;
  if (['therapist', 'supervisor', 'admin'].includes(req.user.role)) return true;
  return req.user.role === 'victim_session' && req.user.sessionId === sessionId;
}

async function getNextSequenceNumber(client, sessionId) {
  const { rows } = await client.query(
    'SELECT COALESCE(MAX(sequence_number), 0) AS max_seq FROM transcript_segments WHERE session_id = $1',
    [sessionId]
  );
  return Number(rows[0]?.max_seq || 0) + 1;
}

async function regenerateNeutralSummary(client, caseId, sessionId) {
  const { rows: caseRows } = await client.query('SELECT * FROM cases WHERE id = $1', [caseId]);
  const { rows: segRows } = await client.query(
    'SELECT * FROM transcript_segments WHERE case_id = $1 ORDER BY sequence_number ASC, created_at ASC',
    [caseId]
  );
  if (!caseRows[0]) return null;

  const { summaryText, disclaimerText } = buildNeutralChronologicalSummary({
    caseRecord: caseRows[0],
    segments: segRows,
  });

  const summaryId = generateUuid();
  await client.query(
    `INSERT INTO case_summaries (id, case_id, session_id, summary_text, is_ai_generated, disclaimer_text)
     VALUES ($1, $2, $3, $4, TRUE, $5)`,
    [summaryId, caseId, sessionId, summaryText, disclaimerText]
  );
  return { id: summaryId, summaryText, disclaimerText };
}

router.get('/guidance', (req, res) => {
  res.json({
    supportedLanguages: [
      { code: 'mr-IN', label: 'Marathi (मराठी)', nativeName: 'मराठी' },
      { code: 'hi-IN', label: 'Hindi (हिन्दी)', nativeName: 'हिन्दी' },
      { code: 'en-IN', label: 'English (India)', nativeName: 'English' },
    ],
    steps: THERAPIST_APPROVED_STEPS.map((s) => ({
      id: s.id,
      order: s.order,
      category: s.category,
      allowSkip: s.allowSkip,
      prompts: s.prompts,
    })),
    safetyNotice:
      'NHAA uses an automated intake assistant following therapist-approved questions. It is not a human therapist and does not provide medical diagnoses or legal advice.',
  });
});

router.post('/sessions', async (req, res, next) => {
  try {
    const { languageCode, consentRecord, consentShare } = startSessionSchema.parse(req.body);
    const caseId = generateUuid();
    const sessionId = generateUuid();
    const caseNumber = generateCaseNumber();
    const sessionCode = generateSessionCode();
    const retentionExpiresAt = new Date(
      Date.now() + env.defaultRetentionDays * 24 * 60 * 60 * 1000
    ).toISOString();

    const initialStep = getGuidanceStep(0, languageCode);

    const created = await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO cases (
          id, case_number, preferred_language, status, escalation_level,
          victim_consent_record, victim_consent_share, consent_timestamp, retention_expires_at
        ) VALUES ($1, $2, $3, 'active', 'none', $4, $5, NOW(), $6)`,
        [caseId, caseNumber, languageCode, consentRecord, consentShare, retentionExpiresAt]
      );

      await client.query(
        `INSERT INTO sessions (id, session_code, case_id, language_code, status, current_step_index)
         VALUES ($1, $2, $3, $4, 'active', 0)`,
        [sessionId, sessionCode, caseId, languageCode]
      );

      const welcomeSegId = generateUuid();
      await client.query(
        `INSERT INTO transcript_segments (
          id, session_id, case_id, sequence_number, speaker, input_mode,
          original_language, original_text, english_translation, prompt_step_id, spoken_at
        ) VALUES ($1, $2, $3, 1, 'guided_system', 'system', $4, $5, $6, $7, NOW())`,
        [
          welcomeSegId,
          sessionId,
          caseId,
          languageCode,
          initialStep.promptText,
          initialStep.englishReference,
          initialStep.stepId,
        ]
      );

      return { caseId, sessionId, caseNumber, sessionCode };
    });

    const sessionToken = signVictimSessionToken({
      sessionId,
      caseId,
      caseNumber,
      languageCode,
    });

    await recordAccessLog({
      req,
      userRole: 'victim_session',
      action: 'SUPPORT_SESSION_STARTED',
      resourceType: 'session',
      resourceId: sessionCode,
      statusCode: 201,
      details: { caseNumber, languageCode, consentShare },
    });

    return res.status(201).json({
      sessionToken,
      session: {
        id: created.sessionId,
        sessionCode: created.sessionCode,
        caseId: created.caseId,
        caseNumber: created.caseNumber,
        languageCode,
        status: 'active',
        currentStepIndex: 0,
        consentRecord: true,
        consentShare,
      },
      currentStep: initialStep,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/sessions/:sessionId', authenticate, async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    if (!assertSessionAccess(req, sessionId)) {
      return res.status(403).json({ error: 'Access denied for this session.' });
    }

    const { rows: sessionRows } = await query(
      `SELECT s.*, c.case_number, c.preferred_language, c.status AS case_status,
              c.escalation_level, c.escalation_reason, c.victim_consent_record, c.victim_consent_share
       FROM sessions s
       JOIN cases c ON c.id = s.case_id
       WHERE s.id = $1`,
      [sessionId]
    );
    const session = sessionRows[0];
    if (!session) return res.status(404).json({ error: 'Session not found.' });

    const { rows: segments } = await query(
      `SELECT * FROM transcript_segments
       WHERE session_id = $1
       ORDER BY sequence_number ASC, created_at ASC`,
      [sessionId]
    );

    return res.json({
      session,
      currentStep: getGuidanceStep(session.current_step_index, session.language_code),
      segments,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/sessions/:sessionId/consent', authenticate, async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    if (!assertSessionAccess(req, sessionId)) {
      return res.status(403).json({ error: 'Access denied for this session.' });
    }

    const schema = z.object({ consentShare: z.boolean() });
    const { consentShare } = schema.parse(req.body);

    const { rows: sRows } = await query('SELECT case_id FROM sessions WHERE id = $1', [sessionId]);
    if (!sRows[0]) return res.status(404).json({ error: 'Session not found.' });

    await query(
      'UPDATE cases SET victim_consent_share = $1, updated_at = NOW() WHERE id = $2',
      [consentShare, sRows[0].case_id]
    );

    await recordAccessLog({
      req,
      userId: req.user.role === 'victim_session' ? null : req.user.sub,
      userRole: req.user.role,
      action: 'VICTIM_SHARE_CONSENT_UPDATED',
      resourceType: 'case',
      resourceId: sRows[0].case_id,
      statusCode: 200,
      details: { consentShare },
    });

    return res.json({ consentShare });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/sessions/:sessionId/audio',
  authenticate,
  audioUpload.single('audio'),
  async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      if (!assertSessionAccess(req, sessionId)) {
        return res.status(403).json({ error: 'Access denied for this session.' });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'Audio file field "audio" is required.' });
      }

      const { rows: sessionRows } = await query(
        `SELECT s.*, c.case_number, c.victim_consent_record
         FROM sessions s JOIN cases c ON c.id = s.case_id WHERE s.id = $1`,
        [sessionId]
      );
      const session = sessionRows[0];
      if (!session) return res.status(404).json({ error: 'Session not found.' });
      if (!session.victim_consent_record) {
        return res.status(403).json({ error: 'Recording consent has not been granted.' });
      }
      if (session.status === 'completed') {
        return res.status(400).json({ error: 'Session has already ended.' });
      }

      const requestedLang = SUPPORTED_LANGS.includes(req.body?.languageCode)
        ? req.body.languageCode
        : session.language_code;
      const translateToEnglish = req.body?.translateToEnglish !== 'false';

      // 1. Speech-to-Text via Sarvam Saaras v4
      const sttResult = await transcribeSpeech({
        audioBuffer: req.file.buffer,
        mimeType: req.file.mimetype,
        originalName: req.file.originalname,
        languageCode: requestedLang,
      });

      // 2. Translate via Sarvam Translate (preserving original transcript untouched)
      let translationResult = {
        translatedText: requestedLang === 'en-IN' ? sttResult.transcript : null,
        model: null,
        isDemoFallback: false,
      };
      if (translateToEnglish && sttResult.transcript?.trim()) {
        translationResult = await translateText({
          text: sttResult.transcript,
          sourceLanguageCode: requestedLang,
          targetLanguageCode: 'en-IN',
        });
      }

      // 3. Encrypt and store raw audio artifact at rest
      const storedAudio = saveEncryptedFile(
        AUDIO_DIR,
        `${session.session_code}-${Date.now()}.audio`,
        req.file.buffer
      );

      // 4. Evaluate trauma-informed safety escalation triggers
      const combinedForSignal = `${sttResult.transcript || ''} ${translationResult.translatedText || ''}`;
      const escalation = evaluateEscalationSignals(combinedForSignal);
      const gentleAck = getGentleAcknowledgment(requestedLang, escalation.level);

      const currentStep = getGuidanceStep(session.current_step_index, requestedLang);
      const nextIndex = Math.min(session.current_step_index + 1, THERAPIST_APPROVED_STEPS.length - 1);
      const nextStep = getGuidanceStep(nextIndex, requestedLang);

      const saved = await withTransaction(async (client) => {
        const seq1 = await getNextSequenceNumber(client, sessionId);
        const victimSegId = generateUuid();

        const { rows: insertedVictim } = await client.query(
          `INSERT INTO transcript_segments (
            id, session_id, case_id, sequence_number, speaker, input_mode,
            original_language, original_text, english_translation, translation_model,
            stt_model, confidence_score, needs_verification, uncertainty_reason,
            word_timestamps, prompt_step_id, audio_storage_ref, spoken_at
          ) VALUES ($1, $2, $3, $4, 'victim', 'audio', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW())
          RETURNING *`,
          [
            victimSegId,
            sessionId,
            session.case_id,
            seq1,
            requestedLang,
            sttResult.transcript || '[Inaudible / Empty Audio]',
            translationResult.translatedText,
            translationResult.model,
            sttResult.model,
            sttResult.confidenceScore,
            sttResult.needsVerification,
            sttResult.uncertaintyReason,
            JSON.stringify(sttResult.words || []),
            currentStep.stepId,
            storedAudio.filePath,
          ]
        );

        const nextSessionStatus = escalation.level === 'urgent' ? 'escalated' : 'active';
        await client.query(
          `UPDATE sessions
           SET status = $1, current_step_index = $2, updated_at = NOW()
           WHERE id = $3`,
          [nextSessionStatus, nextIndex, sessionId]
        );

        if (escalation.level !== 'none') {
          await client.query(
            `UPDATE cases
             SET escalation_level = CASE
                   WHEN escalation_level = 'urgent' THEN 'urgent'
                   ELSE $1
                 END,
                 escalation_reason = COALESCE(escalation_reason || ' | ', '') || $2,
                 updated_at = NOW()
             WHERE id = $3`,
            [escalation.level, escalation.reason, session.case_id]
          );
        }

        // Insert gentle acknowledgment + next prompt if advancing
        const ackText =
          nextIndex !== session.current_step_index && escalation.level !== 'urgent'
            ? `${gentleAck}\n\n${nextStep.promptText}`
            : gentleAck;

        const seq2 = seq1 + 1;
        const sysSegId = generateUuid();
        const { rows: insertedSys } = await client.query(
          `INSERT INTO transcript_segments (
            id, session_id, case_id, sequence_number, speaker, input_mode,
            original_language, original_text, english_translation, prompt_step_id, spoken_at
          ) VALUES ($1, $2, $3, $4, 'guided_system', 'system', $5, $6, $7, $8, NOW())
          RETURNING *`,
          [
            sysSegId,
            sessionId,
            session.case_id,
            seq2,
            requestedLang,
            ackText,
            nextStep.englishReference,
            nextStep.stepId,
          ]
        );

        return {
          victimSegment: insertedVictim[0],
          systemSegment: insertedSys[0],
          sessionStatus: nextSessionStatus,
        };
      });

      return res.status(201).json({
        victimSegment: saved.victimSegment,
        systemSegment: saved.systemSegment,
        sessionStatus: saved.sessionStatus,
        currentStep: nextStep,
        escalation,
        sarvam: {
          sttModel: sttResult.model,
          translationModel: translationResult.model,
          isDemoFallback: Boolean(sttResult.isDemoFallback || translationResult.isDemoFallback),
          requestId: sttResult.requestId,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.post('/sessions/:sessionId/text', authenticate, async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    if (!assertSessionAccess(req, sessionId)) {
      return res.status(403).json({ error: 'Access denied for this session.' });
    }

    const schema = z.object({
      text: z.string().min(1).max(4000),
      languageCode: z.enum(['mr-IN', 'hi-IN', 'en-IN']).optional(),
      translateToEnglish: z.boolean().default(true),
    });
    const { text, languageCode, translateToEnglish } = schema.parse(req.body);

    const { rows: sessionRows } = await query(
      `SELECT s.*, c.victim_consent_record FROM sessions s JOIN cases c ON c.id = s.case_id WHERE s.id = $1`,
      [sessionId]
    );
    const session = sessionRows[0];
    if (!session) return res.status(404).json({ error: 'Session not found.' });
    if (!session.victim_consent_record) {
      return res.status(403).json({ error: 'Processing consent is required.' });
    }
    if (session.status === 'completed') {
      return res.status(400).json({ error: 'Session has already ended.' });
    }

    const activeLang = languageCode || session.language_code;
    let translationResult = {
      translatedText: activeLang === 'en-IN' ? text : null,
      model: null,
      isDemoFallback: false,
    };

    if (translateToEnglish && activeLang !== 'en-IN') {
      translationResult = await translateText({
        text,
        sourceLanguageCode: activeLang,
        targetLanguageCode: 'en-IN',
      });
    }

    const escalation = evaluateEscalationSignals(`${text} ${translationResult.translatedText || ''}`);
    const gentleAck = getGentleAcknowledgment(activeLang, escalation.level);

    const currentStep = getGuidanceStep(session.current_step_index, activeLang);
    const nextIndex = Math.min(session.current_step_index + 1, THERAPIST_APPROVED_STEPS.length - 1);
    const nextStep = getGuidanceStep(nextIndex, activeLang);

    const saved = await withTransaction(async (client) => {
      const seq1 = await getNextSequenceNumber(client, sessionId);
      const { rows: insertedVictim } = await client.query(
        `INSERT INTO transcript_segments (
          id, session_id, case_id, sequence_number, speaker, input_mode,
          original_language, original_text, english_translation, translation_model,
          confidence_score, needs_verification, prompt_step_id, spoken_at
        ) VALUES ($1, $2, $3, $4, 'victim', 'text', $5, $6, $7, $8, 1.0, FALSE, $9, NOW())
        RETURNING *`,
        [
          generateUuid(),
          sessionId,
          session.case_id,
          seq1,
          activeLang,
          text.trim(),
          translationResult.translatedText,
          translationResult.model,
          currentStep.stepId,
        ]
      );

      const nextSessionStatus = escalation.level === 'urgent' ? 'escalated' : 'active';
      await client.query(
        'UPDATE sessions SET status = $1, current_step_index = $2, updated_at = NOW() WHERE id = $3',
        [nextSessionStatus, nextIndex, sessionId]
      );

      if (escalation.level !== 'none') {
        await client.query(
          `UPDATE cases
           SET escalation_level = CASE WHEN escalation_level = 'urgent' THEN 'urgent' ELSE $1 END,
               escalation_reason = COALESCE(escalation_reason || ' | ', '') || $2,
               updated_at = NOW()
           WHERE id = $3`,
          [escalation.level, escalation.reason, session.case_id]
        );
      }

      const ackText =
        nextIndex !== session.current_step_index && escalation.level !== 'urgent'
          ? `${gentleAck}\n\n${nextStep.promptText}`
          : gentleAck;

      const { rows: insertedSys } = await client.query(
        `INSERT INTO transcript_segments (
          id, session_id, case_id, sequence_number, speaker, input_mode,
          original_language, original_text, english_translation, prompt_step_id, spoken_at
        ) VALUES ($1, $2, $3, $4, 'guided_system', 'system', $5, $6, $7, $8, NOW())
        RETURNING *`,
        [
          generateUuid(),
          sessionId,
          session.case_id,
          seq1 + 1,
          activeLang,
          ackText,
          nextStep.englishReference,
          nextStep.stepId,
        ]
      );

      return {
        victimSegment: insertedVictim[0],
        systemSegment: insertedSys[0],
        sessionStatus: nextSessionStatus,
      };
    });

    return res.status(201).json({
      victimSegment: saved.victimSegment,
      systemSegment: saved.systemSegment,
      sessionStatus: saved.sessionStatus,
      currentStep: nextStep,
      escalation,
      sarvam: {
        translationModel: translationResult.model,
        isDemoFallback: Boolean(translationResult.isDemoFallback),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/sessions/:sessionId/skip', authenticate, async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    if (!assertSessionAccess(req, sessionId)) {
      return res.status(403).json({ error: 'Access denied for this session.' });
    }

    const { rows } = await query('SELECT * FROM sessions WHERE id = $1', [sessionId]);
    const session = rows[0];
    if (!session) return res.status(404).json({ error: 'Session not found.' });

    const currentStep = getGuidanceStep(session.current_step_index, session.language_code);
    const nextIndex = Math.min(session.current_step_index + 1, THERAPIST_APPROVED_STEPS.length - 1);
    const nextStep = getGuidanceStep(nextIndex, session.language_code);

    const result = await withTransaction(async (client) => {
      const seq1 = await getNextSequenceNumber(client, sessionId);
      await client.query(
        `INSERT INTO transcript_segments (
          id, session_id, case_id, sequence_number, speaker, input_mode,
          original_language, original_text, english_translation, prompt_step_id, spoken_at
        ) VALUES ($1, $2, $3, $4, 'victim', 'skipped', $5, $6, $7, $8, NOW())`,
        [
          generateUuid(),
          sessionId,
          session.case_id,
          seq1,
          session.language_code,
          '[Question skipped by caller]',
          '[Question skipped by caller]',
          currentStep.stepId,
        ]
      );

      await client.query(
        'UPDATE sessions SET current_step_index = $1, updated_at = NOW() WHERE id = $2',
        [nextIndex, sessionId]
      );

      const { rows: sysRows } = await client.query(
        `INSERT INTO transcript_segments (
          id, session_id, case_id, sequence_number, speaker, input_mode,
          original_language, original_text, english_translation, prompt_step_id, spoken_at
        ) VALUES ($1, $2, $3, $4, 'guided_system', 'system', $5, $6, $7, $8, NOW())
        RETURNING *`,
        [
          generateUuid(),
          sessionId,
          session.case_id,
          seq1 + 1,
          session.language_code,
          nextStep.promptText,
          nextStep.englishReference,
          nextStep.stepId,
        ]
      );
      return sysRows[0];
    });

    return res.json({
      systemSegment: result,
      currentStep: nextStep,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/tts', authenticate, async (req, res, next) => {
  try {
    const schema = z.object({
      text: z.string().min(1).max(2400),
      languageCode: z.enum(['mr-IN', 'hi-IN', 'en-IN']).default('mr-IN'),
    });
    const { text, languageCode } = schema.parse(req.body);
    const tts = await synthesizeSpeech({ text, languageCode });
    return res.json(tts);
  } catch (err) {
    return next(err);
  }
});

router.post('/sessions/:sessionId/status', authenticate, async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    if (!assertSessionAccess(req, sessionId)) {
      return res.status(403).json({ error: 'Access denied for this session.' });
    }

    const schema = z.object({
      status: z.enum(['active', 'paused', 'completed', 'escalated']),
      reason: z.string().max(500).optional(),
    });
    const { status, reason } = schema.parse(req.body);

    const { rows } = await query('SELECT * FROM sessions WHERE id = $1', [sessionId]);
    const session = rows[0];
    if (!session) return res.status(404).json({ error: 'Session not found.' });

    const summary = await withTransaction(async (client) => {
      if (status === 'paused') {
        await client.query(
          `UPDATE sessions SET status = 'paused', paused_at = NOW(), updated_at = NOW() WHERE id = $1`,
          [sessionId]
        );
      } else if (status === 'active') {
        await client.query(
          `UPDATE sessions SET status = 'active', paused_at = NULL, updated_at = NOW() WHERE id = $1`,
          [sessionId]
        );
      } else if (status === 'escalated') {
        await client.query(
          `UPDATE sessions SET status = 'escalated', updated_at = NOW() WHERE id = $1`,
          [sessionId]
        );
        await client.query(
          `UPDATE cases SET escalation_level = 'urgent', escalation_reason = COALESCE(escalation_reason || ' | ', '') || $1, updated_at = NOW() WHERE id = $2`,
          [reason || 'Caller requested immediate human helpline personnel.', session.case_id]
        );
      } else if (status === 'completed') {
        await client.query(
          `UPDATE sessions SET status = 'completed', ended_at = NOW(), updated_at = NOW() WHERE id = $1`,
          [sessionId]
        );
        await client.query(
          `UPDATE cases SET status = CASE WHEN status = 'active' THEN 'pending_review' ELSE status END, updated_at = NOW() WHERE id = $1`,
          [session.case_id]
        );
        return regenerateNeutralSummary(client, session.case_id, sessionId);
      }
      return null;
    });

    await recordAccessLog({
      req,
      userId: req.user.role === 'victim_session' ? null : req.user.sub,
      userRole: req.user.role,
      action: `SESSION_STATUS_${status.toUpperCase()}`,
      resourceType: 'session',
      resourceId: session.session_code,
      statusCode: 200,
      details: reason ? { reason } : null,
    });

    return res.json({ status, summary });
  } catch (err) {
    return next(err);
  }
});

export default router;
