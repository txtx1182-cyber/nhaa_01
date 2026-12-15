import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { recordAccessLog } from '../middleware/auditLogger.js';
import { translateText } from '../services/sarvamService.js';
import { generateUuid } from '../utils/ids.js';

const router = express.Router();

router.use(authenticate, requireRoles('therapist', 'supervisor', 'admin'));

router.get('/', async (req, res, next) => {
  try {
    const { status } = req.query;
    const params = [];
    let whereClause = '';
    if (status && ['active', 'paused', 'completed', 'escalated'].includes(String(status))) {
      params.push(status);
      whereClause = 'WHERE s.status = $1';
    }

    const { rows } = await query(
      `SELECT s.*, c.case_number, c.preferred_language, c.status AS case_status,
              c.escalation_level, c.assigned_therapist_id,
              u.full_name AS assigned_therapist_name,
              (SELECT COUNT(*) FROM transcript_segments ts WHERE ts.session_id = s.id AND ts.speaker = 'victim') AS victim_segment_count,
              (SELECT COUNT(*) FROM transcript_segments ts WHERE ts.session_id = s.id AND ts.needs_verification = TRUE) AS uncertain_count
       FROM sessions s
       JOIN cases c ON c.id = s.case_id
       LEFT JOIN users u ON u.id = c.assigned_therapist_id
       ${whereClause}
       ORDER BY
         CASE WHEN s.status = 'escalated' THEN 0 WHEN s.status = 'active' THEN 1 WHEN s.status = 'paused' THEN 2 ELSE 3 END,
         s.started_at DESC`,
      params
    );

    return res.json({ sessions: rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/:sessionId', async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const { rows } = await query(
      `SELECT s.*, c.case_number, c.preferred_language, c.status AS case_status,
              c.escalation_level, c.escalation_reason, c.victim_consent_record, c.victim_consent_share,
              c.assigned_therapist_id, u.full_name AS assigned_therapist_name
       FROM sessions s
       JOIN cases c ON c.id = s.case_id
       LEFT JOIN users u ON u.id = c.assigned_therapist_id
       WHERE s.id = $1`,
      [sessionId]
    );
    const session = rows[0];
    if (!session) return res.status(404).json({ error: 'Session not found.' });

    const { rows: segments } = await query(
      `SELECT * FROM transcript_segments WHERE session_id = $1 ORDER BY sequence_number ASC, created_at ASC`,
      [sessionId]
    );

    const { rows: notes } = await query(
      `SELECT tn.*, u.full_name AS author_name
       FROM therapist_notes tn
       JOIN users u ON u.id = tn.author_id
       WHERE tn.case_id = $1
       ORDER BY tn.created_at DESC`,
      [session.case_id]
    );

    await recordAccessLog({
      req,
      userId: req.user.sub,
      userRole: req.user.role,
      action: 'VIEW_SESSION',
      resourceType: 'session',
      resourceId: session.session_code,
      statusCode: 200,
    });

    return res.json({ session, segments, notes });
  } catch (err) {
    return next(err);
  }
});

router.post('/:sessionId/assign', async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const { rows } = await query('SELECT case_id, session_code FROM sessions WHERE id = $1', [sessionId]);
    if (!rows[0]) return res.status(404).json({ error: 'Session not found.' });

    await query(
      `UPDATE cases
       SET assigned_therapist_id = $1,
           status = CASE WHEN status = 'active' THEN 'in_review' ELSE status END,
           updated_at = NOW()
       WHERE id = $2`,
      [req.user.sub, rows[0].case_id]
    );

    await recordAccessLog({
      req,
      userId: req.user.sub,
      userRole: req.user.role,
      action: 'ASSIGN_THERAPIST_TO_SESSION',
      resourceType: 'session',
      resourceId: rows[0].session_code,
      statusCode: 200,
    });

    return res.json({ assignedTherapistId: req.user.sub });
  } catch (err) {
    return next(err);
  }
});

router.post('/:sessionId/therapist-message', async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const schema = z.object({
      text: z.string().min(1).max(3000),
      translateToVictimLanguage: z.boolean().default(true),
    });
    const { text, translateToVictimLanguage } = schema.parse(req.body);

    const { rows } = await query(
      `SELECT s.*, c.preferred_language FROM sessions s JOIN cases c ON c.id = s.case_id WHERE s.id = $1`,
      [sessionId]
    );
    const session = rows[0];
    if (!session) return res.status(404).json({ error: 'Session not found.' });

    let localizedText = text.trim();
    let translationModel = null;
    if (translateToVictimLanguage && session.language_code !== 'en-IN') {
      const tr = await translateText({
        text: text.trim(),
        sourceLanguageCode: 'en-IN',
        targetLanguageCode: session.language_code,
      });
      if (tr.translatedText) {
        localizedText = tr.translatedText;
        translationModel = tr.model;
      }
    }

    const segment = await withTransaction(async (client) => {
      const { rows: maxRows } = await client.query(
        'SELECT COALESCE(MAX(sequence_number), 0) AS max_seq FROM transcript_segments WHERE session_id = $1',
        [sessionId]
      );
      const seq = Number(maxRows[0]?.max_seq || 0) + 1;

      const { rows: inserted } = await client.query(
        `INSERT INTO transcript_segments (
          id, session_id, case_id, sequence_number, speaker, input_mode,
          original_language, original_text, english_translation, translation_model, spoken_at
        ) VALUES ($1, $2, $3, $4, 'therapist', 'text', $5, $6, $7, $8, NOW())
        RETURNING *`,
        [
          generateUuid(),
          sessionId,
          session.case_id,
          seq,
          session.language_code,
          localizedText,
          text.trim(),
          translationModel,
        ]
      );
      return inserted[0];
    });

    await recordAccessLog({
      req,
      userId: req.user.sub,
      userRole: req.user.role,
      action: 'THERAPIST_SESSION_MESSAGE',
      resourceType: 'session',
      resourceId: session.session_code,
      statusCode: 201,
    });

    return res.status(201).json({ segment });
  } catch (err) {
    return next(err);
  }
});

export default router;
