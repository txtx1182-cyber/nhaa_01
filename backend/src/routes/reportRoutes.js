import express from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { recordAccessLog } from '../middleware/auditLogger.js';
import { generateCaseReportPdf } from '../services/pdfService.js';
import { EXPORTS_DIR, readEncryptedFile, saveEncryptedFile } from '../services/encryptionService.js';
import { generateUuid } from '../utils/ids.js';

const router = express.Router();

router.use(authenticate, requireRoles('therapist', 'supervisor', 'admin'));

async function loadFullReportBundle(caseIdOrNumber) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(caseIdOrNumber);
  const { rows: caseRows } = await query(
    `SELECT c.*, u.full_name AS assigned_therapist_name
     FROM cases c
     LEFT JOIN users u ON u.id = c.assigned_therapist_id
     WHERE ${isUuid ? 'c.id = $1' : 'c.case_number = $1'}`,
    [caseIdOrNumber]
  );
  const caseRecord = caseRows[0];
  if (!caseRecord) return null;

  const [sessionsRes, segmentsRes, correctionsRes, notesRes, summariesRes, approvalsRes, exportsRes, sharingRes] =
    await Promise.all([
      query('SELECT * FROM sessions WHERE case_id = $1 ORDER BY started_at ASC', [caseRecord.id]),
      query(
        'SELECT * FROM transcript_segments WHERE case_id = $1 ORDER BY spoken_at ASC, sequence_number ASC',
        [caseRecord.id]
      ),
      query(
        `SELECT tc.*, u.full_name AS corrector_name
         FROM transcript_corrections tc JOIN users u ON u.id = tc.corrected_by
         WHERE tc.case_id = $1 ORDER BY tc.created_at ASC`,
        [caseRecord.id]
      ),
      query(
        `SELECT tn.*, u.full_name AS author_name
         FROM therapist_notes tn JOIN users u ON u.id = tn.author_id
         WHERE tn.case_id = $1 ORDER BY tn.created_at DESC`,
        [caseRecord.id]
      ),
      query('SELECT * FROM case_summaries WHERE case_id = $1 ORDER BY created_at DESC', [caseRecord.id]),
      query(
        `SELECT ra.*, u.full_name AS approver_name, u.license_id AS approver_license
         FROM report_approvals ra JOIN users u ON u.id = ra.approved_by
         WHERE ra.case_id = $1 ORDER BY ra.approved_at DESC`,
        [caseRecord.id]
      ),
      query(
        `SELECT re.id, re.case_id, re.file_name, re.file_sha256, re.consent_verified, re.therapist_authorized, re.created_at,
                u.full_name AS exported_by_name
         FROM report_exports re JOIN users u ON u.id = re.exported_by
         WHERE re.case_id = $1 ORDER BY re.created_at DESC`,
        [caseRecord.id]
      ),
      query(
        `SELECT rsl.*, u.full_name AS shared_by_name
         FROM report_sharing_logs rsl JOIN users u ON u.id = rsl.shared_by
         WHERE rsl.case_id = $1 ORDER BY rsl.created_at DESC`,
        [caseRecord.id]
      ),
    ]);

  return {
    caseRecord,
    sessions: sessionsRes.rows,
    segments: segmentsRes.rows,
    corrections: correctionsRes.rows,
    notes: notesRes.rows,
    summaries: summariesRes.rows,
    latestApproval: approvalsRes.rows[0] || null,
    approvals: approvalsRes.rows,
    exports: exportsRes.rows,
    sharingLogs: sharingRes.rows,
  };
}

router.get('/', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT c.id, c.case_number, c.preferred_language, c.status, c.escalation_level,
              c.victim_consent_record, c.victim_consent_share, c.created_at, c.updated_at,
              (SELECT status FROM report_approvals ra WHERE ra.case_id = c.id ORDER BY ra.approved_at DESC LIMIT 1) AS latest_approval_status,
              (SELECT COUNT(*) FROM report_exports re WHERE re.case_id = c.id) AS export_count
       FROM cases c
       ORDER BY c.updated_at DESC`
    );
    return res.json({ reports: rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/:caseId', async (req, res, next) => {
  try {
    const bundle = await loadFullReportBundle(req.params.caseId);
    if (!bundle) return res.status(404).json({ error: 'Case report not found.' });

    await recordAccessLog({
      req,
      userId: req.user.sub,
      userRole: req.user.role,
      action: 'VIEW_CASE_REPORT',
      resourceType: 'report',
      resourceId: bundle.caseRecord.case_number,
      statusCode: 200,
    });

    return res.json({
      ...bundle,
      legalDisclaimer:
        'This documentation record is NOT a verified police statement, medical diagnosis, or legal finding. AI-generated summaries and translations are clearly separated from the preserved original transcript.',
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/:caseId/export-pdf', async (req, res, next) => {
  try {
    const bundle = await loadFullReportBundle(req.params.caseId);
    if (!bundle) return res.status(404).json({ error: 'Case not found.' });

    const { caseRecord, latestApproval } = bundle;
    if (!caseRecord.victim_consent_record) {
      return res.status(403).json({
        error: 'Cannot export report: victim recording/processing consent is not verified.',
      });
    }

    if (!latestApproval || latestApproval.status !== 'approved') {
      return res.status(403).json({
        error: 'Therapist authorization is required before generating an official PDF export.',
      });
    }

    const pdfBuffer = await generateCaseReportPdf({
      caseRecord: bundle.caseRecord,
      sessions: bundle.sessions,
      segments: bundle.segments,
      corrections: bundle.corrections,
      notes: bundle.notes,
      summaries: bundle.summaries,
      approval: latestApproval,
    });

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `${caseRecord.case_number}_authorized_report_${timestamp}.pdf`;
    const encrypted = saveEncryptedFile(EXPORTS_DIR, fileName, pdfBuffer);
    const exportId = generateUuid();

    const { rows: inserted } = await query(
      `INSERT INTO report_exports (
        id, case_id, exported_by, file_name, encrypted_file_path,
        file_sha256, encryption_iv, encryption_tag, consent_verified, therapist_authorized
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING id, case_id, file_name, file_sha256, consent_verified, therapist_authorized, created_at`,
      [
        exportId,
        caseRecord.id,
        req.user.sub,
        fileName,
        encrypted.filePath,
        encrypted.sha256,
        encrypted.ivHex,
        encrypted.tagHex,
        Boolean(caseRecord.victim_consent_record),
        true,
      ]
    );

    await recordAccessLog({
      req,
      userId: req.user.sub,
      userRole: req.user.role,
      action: 'EXPORT_AUTHORIZED_PDF',
      resourceType: 'report_export',
      resourceId: exportId,
      statusCode: 201,
      details: { caseNumber: caseRecord.case_number, fileName },
    });

    return res.status(201).json({ exportRecord: inserted[0] });
  } catch (err) {
    return next(err);
  }
});

router.get('/exports/:exportId/download', async (req, res, next) => {
  try {
    const { exportId } = req.params;
    const { rows } = await query(
      `SELECT re.*, c.case_number FROM report_exports re JOIN cases c ON c.id = re.case_id WHERE re.id = $1`,
      [exportId]
    );
    const exp = rows[0];
    if (!exp) return res.status(404).json({ error: 'Exported report not found.' });
    if (!exp.therapist_authorized) {
      return res.status(403).json({ error: 'Export is not authorized by a therapist.' });
    }

    const pdfBuffer = readEncryptedFile(
      exp.encrypted_file_path,
      exp.encryption_iv,
      exp.encryption_tag
    );

    await recordAccessLog({
      req,
      userId: req.user.sub,
      userRole: req.user.role,
      action: 'DOWNLOAD_EXPORTED_PDF',
      resourceType: 'report_export',
      resourceId: exp.id,
      statusCode: 200,
      details: { caseNumber: exp.case_number, fileName: exp.file_name },
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${exp.file_name}"`);
    return res.send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
});

/**
 * Manual, consent-gated sharing confirmation log.
 * NHAA NEVER auto-forwards reports to external authorities.
 */
router.post('/:caseId/share-confirm', async (req, res, next) => {
  try {
    const { caseId } = req.params;
    const schema = z.object({
      exportId: z.string().uuid(),
      recipientOrganization: z.string().min(2).max(255),
      recipientType: z.enum(['police', 'helpline_ngo', 'legal_aid', 'medical_support', 'shelter_support']),
      victimConsentConfirmed: z.literal(true, {
        errorMap: () => ({ message: 'Explicit victim sharing consent confirmation is mandatory.' }),
      }),
      manualConfirmationByName: z.string().min(2).max(255),
      confirmationStatement: z.string().min(10).max(1000),
    });
    const body = schema.parse(req.body);

    const { rows: caseRows } = await query('SELECT * FROM cases WHERE id = $1', [caseId]);
    const caseRecord = caseRows[0];
    if (!caseRecord) return res.status(404).json({ error: 'Case not found.' });

    if (!caseRecord.victim_consent_share) {
      return res.status(403).json({
        error:
          'Victim external sharing consent is NOT granted on this case. External sharing is strictly prohibited without victim consent.',
      });
    }

    const { rows: expRows } = await query(
      'SELECT * FROM report_exports WHERE id = $1 AND case_id = $2',
      [body.exportId, caseId]
    );
    if (!expRows[0] || !expRows[0].therapist_authorized) {
      return res.status(403).json({ error: 'Authorized PDF export record not found for this case.' });
    }

    const { rows: inserted } = await query(
      `INSERT INTO report_sharing_logs (
        id, case_id, export_id, shared_by, recipient_organization,
        recipient_type, victim_consent_confirmed, manual_confirmation_by_name, confirmation_statement
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *`,
      [
        generateUuid(),
        caseId,
        body.exportId,
        req.user.sub,
        body.recipientOrganization.trim(),
        body.recipientType,
        true,
        body.manualConfirmationByName.trim(),
        body.confirmationStatement.trim(),
      ]
    );

    await recordAccessLog({
      req,
      userId: req.user.sub,
      userRole: req.user.role,
      action: 'MANUAL_REPORT_SHARING_CONFIRMED',
      resourceType: 'report_sharing_log',
      resourceId: inserted[0].id,
      statusCode: 201,
      details: {
        caseNumber: caseRecord.case_number,
        recipientOrganization: body.recipientOrganization,
        recipientType: body.recipientType,
      },
    });

    return res.status(201).json({ sharingLog: inserted[0] });
  } catch (err) {
    return next(err);
  }
});

export default router;
