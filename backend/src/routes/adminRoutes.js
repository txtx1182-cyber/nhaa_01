import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, checkDbConnection } from '../db/pool.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { recordAccessLog } from '../middleware/auditLogger.js';
import { getSarvamHealthStatus } from '../services/sarvamService.js';
import { executeRetentionPurge } from '../services/retentionService.js';
import { generateUuid } from '../utils/ids.js';

const router = express.Router();

router.use(authenticate, requireRoles('admin', 'supervisor'));

router.get('/overview', async (req, res, next) => {
  try {
    const [dbHealth, usersRes, casesRes, logsRes, policiesRes] = await Promise.all([
      checkDbConnection(),
      query(`SELECT id, email, full_name, role, license_id, preferred_languages, is_active, created_at FROM users ORDER BY created_at DESC`),
      query(`SELECT COUNT(*) AS total_cases,
                    SUM(CASE WHEN is_synthetic_demo THEN 1 ELSE 0 END) AS synthetic_cases
             FROM cases`),
      query(
        `SELECT al.*, u.full_name AS actor_name, u.email AS actor_email
         FROM access_logs al
         LEFT JOIN users u ON u.id = al.user_id
         ORDER BY al.created_at DESC
         LIMIT 50`
      ),
      query(`SELECT * FROM retention_policies ORDER BY policy_name ASC`),
    ]);

    return res.json({
      systemHealth: {
        database: dbHealth,
        sarvam: getSarvamHealthStatus(),
      },
      stats: {
        totalUsers: usersRes.rows.length,
        totalCases: Number(casesRes.rows[0]?.total_cases || 0),
        syntheticCases: Number(casesRes.rows[0]?.synthetic_cases || 0),
      },
      users: usersRes.rows,
      accessLogs: logsRes.rows,
      retentionPolicies: policiesRes.rows,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/users', requireRoles('admin'), async (req, res, next) => {
  try {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(8),
      fullName: z.string().min(2).max(255),
      role: z.enum(['therapist', 'supervisor', 'admin']),
      licenseId: z.string().max(100).optional(),
      preferredLanguages: z.array(z.enum(['mr-IN', 'hi-IN', 'en-IN'])).default(['en-IN']),
    });
    const body = schema.parse(req.body);
    const passwordHash = await bcrypt.hash(body.password, 10);

    const { rows: inserted } = await query(
      `INSERT INTO users (id, email, password_hash, full_name, role, license_id, preferred_languages, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
       RETURNING id, email, full_name, role, license_id, preferred_languages, is_active, created_at`,
      [
        generateUuid(),
        body.email.trim().toLowerCase(),
        passwordHash,
        body.fullName.trim(),
        body.role,
        body.licenseId?.trim() || null,
        JSON.stringify(body.preferredLanguages),
      ]
    );

    await recordAccessLog({
      req,
      userId: req.user.sub,
      userRole: req.user.role,
      action: 'ADMIN_CREATE_USER',
      resourceType: 'user',
      resourceId: inserted[0].email,
      statusCode: 201,
    });

    return res.status(201).json({ user: inserted[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A user with this email already exists.' });
    }
    return next(err);
  }
});

router.patch('/users/:userId/status', requireRoles('admin'), async (req, res, next) => {
  try {
    const schema = z.object({ isActive: z.boolean() });
    const { isActive } = schema.parse(req.body);
    const { rows } = await query(
      `UPDATE users SET is_active = $1, updated_at = NOW() WHERE id = $2
       RETURNING id, email, full_name, role, is_active`,
      [isActive, req.params.userId]
    );
    if (!rows[0]) return res.status(404).json({ error: 'User not found.' });

    await recordAccessLog({
      req,
      userId: req.user.sub,
      userRole: req.user.role,
      action: 'ADMIN_TOGGLE_USER_STATUS',
      resourceType: 'user',
      resourceId: rows[0].email,
      statusCode: 200,
      details: { isActive },
    });

    return res.json({ user: rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.put('/retention-policies/:policyId', requireRoles('admin'), async (req, res, next) => {
  try {
    const schema = z.object({
      retentionDays: z.number().int().min(30).max(3650),
      autoPurgeEnabled: z.boolean(),
    });
    const { retentionDays, autoPurgeEnabled } = schema.parse(req.body);

    const { rows } = await query(
      `UPDATE retention_policies
       SET retention_days = $1, auto_purge_enabled = $2, updated_by = $3, updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [retentionDays, autoPurgeEnabled, req.user.sub, req.params.policyId]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Retention policy not found.' });

    await recordAccessLog({
      req,
      userId: req.user.sub,
      userRole: req.user.role,
      action: 'UPDATE_RETENTION_POLICY',
      resourceType: 'retention_policy',
      resourceId: rows[0].policy_name,
      statusCode: 200,
      details: { retentionDays, autoPurgeEnabled },
    });

    return res.json({ policy: rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.post('/retention-purge', requireRoles('admin'), async (req, res, next) => {
  try {
    const schema = z.object({ dryRun: z.boolean().default(true) });
    const { dryRun } = schema.parse(req.body || {});
    const result = await executeRetentionPurge({
      dryRun,
      executedByUserId: req.user.sub,
    });
    return res.json(result);
  } catch (err) {
    return next(err);
  }
});

export default router;
