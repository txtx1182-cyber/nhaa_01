import express from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { recordAccessLog } from '../middleware/auditLogger.js';
import { translateText } from '../services/sarvamService.js';
import { buildNeutralChronologicalSummary } from '../services/guidanceService.js';
import { generateUuid } from '../utils/ids.js';

const router = express.Router();

router.use(authenticate, requireRoles('therapist', 'supervisor', 'admin'));

router.get('/dashboard/summary', async (req, res, next) => {
  try {
    const [activeRes, pendingRes, completedRes, uncertainRes, escalatedRes] = await Promise.all([
      query(`SELECT COUNT(*) AS cnt FROM sessions WHERE status IN ('active', 'paused', 'escalated')`),
      query(`SELECT COUNT(*) AS cnt FROM cases WHERE status IN ('pending_review', 'in_review')`),
      query(`SELECT COUNT(*) AS cnt FROM sessions WHERE status = 'completed'`),
      query(`SELECT COUNT(DISTINCT case_id) AS cnt FROM transcript_segments WHERE needs_verification = TRUE`),
      query(`SELECT COUNT(*) AS cnt FROM cases WHERE escalation_level = 'urgent' AND status != 'archived'`),
    ]);

    return res.json({
      metrics: {
        activeSessions: Number(activeRes.rows[0]?.cnt || 0),
        pendingReviews: Number(pendingRes.rows[0]?.cnt || 0),
        completedSessions: Number(completedRes.rows[0]?.cnt || 0),
        casesWithUncertainSegments: Number(uncertainRes.rows[0]?.cnt || 0),
        urgentEscalations: Number(escalatedRes.rows[0]?.cnt || 0),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const { search, status, language } = req.query;
    const conditions = [];
    const params = [];

    if (search && String(search).trim()) {
      params.push(`%${String(search).trim()}%`);
      conditions.push(`c.case_number ILIKE $${params.length}`);
    }
    if (status && ['active', 'pending_review', 'in_review', 'approved', 'archived'].includes(String(status))) {
      params.push(String(status));
      conditions.push(`c.status = $${params.length}`);
    }
    if (language && ['mr-IN', 'hi-IN', 'en-IN'].includes(String(language))) {
      params.push(String(language));
      conditions.push(`c.preferred_language = $${params.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await query(
      `SELECT c.*,
              u.full_name AS assigned_therapist_name,
              (SELECT COUNT(*) FROM sessions s WHERE s.case_id = c.id) AS session_count,
              (SELECT MAX(s.started_at) FROM sessions s WHERE s.case_id = c.id) AS last_session_at,
              (SELECT COUNT(*) FROM transcript_segments ts WHERE ts.case_id = c.id AND ts.needs_verification = TRUE) AS unverified_segments_count,
              (SELECT status FROM report_approvals ra WHERE ra.case_id = c.id ORDER BY ra.approved_at DESC LIMIT 1) AS latest_approval_status
       FROM cases c
       LEFT JOIN users u ON u.id = c.assigned_therapist_id
       ${where}
       ORDER BY
         CASE WHEN c.escalation_level = 'urgent' THEN 0 WHEN c.escalation_level = 'priority' THEN 1 ELSE 2 END,
         c.updated_at DESC`,
      params
    );

    return res.json({ cases: rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/:caseId', async (req, res, next) => {
  try {
    const { caseId } = req.params;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(caseId);

    const { rows: caseRows } = await query(
      `SELECT c.*, u.full_name AS assigned_therapist_name, u.license_id AS assigned_therapist_license
       FROM cases c
       LEFT JOIN users u ON u.id = c.assigned_therapist_id
       WHERE ${isUuid ? 'c.id = $1' : 'c.case_number = $1'}`,
      [caseId]
    );
    const caseRecord = caseRows[0];
    if (!caseRecord) return res.status(404).json({ error: 'Case not found.' });

    const [sessionsRes, segmentsRes, correctionsRes, notesRes, summariesRes, approvalsRes, exportsRes, sharingRes] =
      await Promise.all([
        query('SELECT * FROM sessions WHERE case_id = $1 ORDER BY started_at ASC', [caseRecord.id]),
        query(
          'SELECT * FROM transcript_segments WHERE case_id = $1 ORDER BY spoken_at ASC, sequence_number ASC',
          [caseRecord.id]
        ),
        query(
          `SELECT tc.*, u.full_name AS corrector_name, u.license_id AS corrector_license
           FROM transcript_corrections tc
           JOIN users u ON u.id = tc.corrected_by
           WHERE tc.case_id = $1
           ORDER BY tc.created_at ASC`,
          [caseRecord.id]
        ),
        query(
          `SELECT tn.*, u.full_name AS author_name, u.license_id AS author_license
           FROM therapist_notes tn
           JOIN users u ON u.id = tn.author_id
           WHERE tn.case_id = $1
           ORDER BY tn.created_at DESC`,
          [caseRecord.id]
        ),
        query(
          `SELECT cs.*, u.full_name AS reviewer_name
           FROM case_summaries cs
           LEFT JOIN users u ON u.id = cs.reviewed_by
           WHERE cs.case_id = $1
           ORDER BY cs.created_at DESC`,
          [caseRecord.id]
        ),
        query(
          `SELECT ra.*, u.full_name AS approver_name, u.license_id AS approver_license
           FROM report_approvals ra
           JOIN users u ON u.id = ra.approved_by
           WHERE ra.case_id = $1
           ORDER BY ra.approved_at DESC`,
          [caseRecord.id]
        ),
        query(
          `SELECT re.id, re.case_id, re.file_name, re.file_sha256, re.consent_verified, re.therapist_authorized, re.created_at,
                  u.full_name AS exported_by_name
           FROM report_exports re
           JOIN users u ON u.id = re.exported_by
           WHERE re.case_id = $1
           ORDER BY re.created_at DESC`,
          [caseRecord.id]
        ),
        query(
          `SELECT rsl.*, u.full_name AS shared_by_name
           FROM report_sharing_logs rsl
           JOIN users u ON u.id = rsl.shared_by
           WHERE rsl.case_id = $1
           ORDER BY rsl.created_at DESC`,
          [caseRecord.id]
        ),
      ]);

    await recordAccessLog({
      req,
      userId: req.user.sub,
      userRole: req.user.role,
      action: 'VIEW_CASE_RECORD',
      resourceType: 'case',
      resourceId: caseRecord.case_number,
      statusCode: 200,
    });

    return res.json({
      caseRecord,
      sessions: sessionsRes.rows,
      segments: segmentsRes.rows,
      corrections: correctionsRes.rows,
      notes: notesRes.rows,
      summaries: summariesRes.rows,
      approvals: approvalsRes.rows,
      exports: exportsRes.rows,
      sharingLogs: sharingRes.rows,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * Audited transcript correction endpoint.
 * NEVER modifies transcript_segments.original_text; inserts an immutable audit record in transcript_corrections.
 */
router.post('/:caseId/segments/:segmentId/correct', async (req, res, next) => {
  try {
    const { caseId, segmentId } = req.params;
    const schema = z.object({
      correctedText: z.string().min(1).max(4000),
      correctedEnglishTranslation: z.string().max(4000).optional(),
      correctionReason: z.string().min(3).max(500),
      clearUncertainty: z.boolean().default(true),
      retranslateWithSarvam: z.boolean().default(true),
    });
    const body = schema.parse(req.body);

    const { rows: segRows } = await query(
      `SELECT * FROM transcript_segments WHERE id = $1 AND case_id = $2`,
      [segmentId, caseId]
    );
    const segment = segRows[0];
    if (!segment) return res.status(404).json({ error: 'Transcript segment not found.' });

    const { rows: prevCorr } = await query(
      `SELECT corrected_text FROM transcript_corrections
       WHERE segment_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [segmentId]
    );
    const previousEffectiveText = prevCorr[0]?.corrected_text || segment.original_text;

    let finalEnglish = body.correctedEnglishTranslation?.trim() || null;
    if (!finalEnglish && body.retranslateWithSarvam && segment.original_language !== 'en-IN') {
      try {
        const tr = await translateText({
          text: body.correctedText,
          sourceLanguageCode: segment.original_language,
          targetLanguageCode: 'en-IN',
        });
        finalEnglish = tr.translatedText;
      } catch {
        // Allow correction to save even if optional retranslation is unavailable
        finalEnglish = segment.english_translation;
      }
    }

    const correction = await withTransaction(async (client) => {
      const { rows: inserted } = await client.query(
        `INSERT INTO transcript_corrections (
          id, segment_id, case_id, corrected_by, previous_effective_text,
          corrected_text, corrected_english_translation, correction_reason, cleared_uncertainty
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING *`,
        [
          generateUuid(),
          segmentId,
          caseId,
          req.user.sub,
          previousEffectiveText,
          body.correctedText.trim(),
          finalEnglish,
          body.correctionReason.trim(),
          body.clearUncertainty,
        ]
      );

      if (body.clearUncertainty) {
        await client.query(
          `UPDATE transcript_segments SET needs_verification = FALSE WHERE id = $1`,
          [segmentId]
        );
      }

      await client.query(
        `UPDATE cases SET status = CASE WHEN status = 'pending_review' THEN 'in_review' ELSE status END, updated_at = NOW() WHERE id = $1`,
        [caseId]
      );

      return inserted[0];
    });

    await recordAccessLog({
      req,
      userId: req.user.sub,
      userRole: req.user.role,
      action: 'AUDITED_TRANSCRIPT_CORRECTION',
      resourceType: 'transcript_segment',
      resourceId: segmentId,
      statusCode: 201,
      details: { caseId, reason: body.correctionReason },
    });

    return res.status(201).json({ correction });
  } catch (err) {
    return next(err);
  }
});

router.post('/:caseId/notes', async (req, res, next) => {
  try {
    const { caseId } = req.params;
    const schema = z.object({
      noteType: z.enum(['observation', 'safety_plan', 'review_comment', 'escalation_note']).default('observation'),
      content: z.string().min(2).max(5000),
      sessionId: z.string().uuid().optional(),
    });
    const { noteType, content, sessionId } = schema.parse(req.body);

    const { rows: caseRows } = await query('SELECT id, case_number FROM cases WHERE id = $1', [caseId]);
    if (!caseRows[0]) return res.status(404).json({ error: 'Case not found.' });

    const { rows: inserted } = await query(
      `INSERT INTO therapist_notes (id, case_id, session_id, author_id, note_type, content)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [generateUuid(), caseId, sessionId || null, req.user.sub, noteType, content.trim()]
    );

    await query(
      `UPDATE cases SET status = CASE WHEN status = 'pending_review' THEN 'in_review' ELSE status END, updated_at = NOW() WHERE id = $1`,
      [caseId]
    );

    await recordAccessLog({
      req,
      userId: req.user.sub,
      userRole: req.user.role,
      action: 'ADD_THERAPIST_NOTE',
      resourceType: 'case',
      resourceId: caseRows[0].case_number,
      statusCode: 201,
      details: { noteType },
    });

    return res.status(201).json({ note: inserted[0] });
  } catch (err) {
    return next(err);
  }
});

router.post('/:caseId/summary/regenerate', async (req, res, next) => {
  try {
    const { caseId } = req.params;
    const { rows: caseRows } = await query('SELECT * FROM cases WHERE id = $1', [caseId]);
    if (!caseRows[0]) return res.status(404).json({ error: 'Case not found.' });

    const { rows: segRows } = await query(
      'SELECT * FROM transcript_segments WHERE case_id = $1 ORDER BY spoken_at ASC, sequence_number ASC',
      [caseId]
    );

    const { summaryText, disclaimerText } = buildNeutralChronologicalSummary({
      caseRecord: caseRows[0],
      segments: segRows,
    });

    const { rows: inserted } = await query(
      `INSERT INTO case_summaries (id, case_id, summary_text, is_ai_generated, disclaimer_text, reviewed_by, reviewed_at)
       VALUES ($1, $2, $3, TRUE, $4, $5, NOW())
       RETURNING *`,
      [generateUuid(), caseId, summaryText, disclaimerText, req.user.sub]
    );

    return res.status(201).json({ summary: inserted[0] });
  } catch (err) {
    return next(err);
  }
});

router.post('/:caseId/approve', async (req, res, next) => {
  try {
    const { caseId } = req.params;
    const schema = z.object({
      status: z.enum(['approved', 'rejected', 'revoked']).default('approved'),
      authorizationNotes: z.string().min(3).max(2000),
    });
    const { status, authorizationNotes } = schema.parse(req.body);

    const { rows: caseRows } = await query('SELECT * FROM cases WHERE id = $1', [caseId]);
    const caseRecord = caseRows[0];
    if (!caseRecord) return res.status(404).json({ error: 'Case not found.' });

    const approval = await withTransaction(async (client) => {
      const { rows: inserted } = await client.query(
        `INSERT INTO report_approvals (id, case_id, approved_by, status, authorization_notes)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [generateUuid(), caseId, req.user.sub, status, authorizationNotes.trim()]
      );

      const nextCaseStatus = status === 'approved' ? 'approved' : 'in_review';
      await client.query(
        `UPDATE cases SET status = $1, assigned_therapist_id = COALESCE(assigned_therapist_id, $2), updated_at = NOW() WHERE id = $3`,
        [nextCaseStatus, req.user.sub, caseId]
      );

      return inserted[0];
    });

    await recordAccessLog({
      req,
      userId: req.user.sub,
      userRole: req.user.role,
      action: `REPORT_${status.toUpperCase()}`,
      resourceType: 'case',
      resourceId: caseRecord.case_number,
      statusCode: 201,
    });

    return res.status(201).json({ approval });
  } catch (err) {
    return next(err);
  }
});

export default router;
