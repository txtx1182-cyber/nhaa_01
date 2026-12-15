import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { authenticate, signStaffToken } from '../middleware/auth.js';
import { recordAccessLog } from '../middleware/auditLogger.js';

const router = express.Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const normalizedEmail = email.trim().toLowerCase();

    const { rows } = await query(
      `SELECT id, email, password_hash, full_name, role, license_id, preferred_languages, is_active
       FROM users
       WHERE LOWER(email) = $1`,
      [normalizedEmail]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      await recordAccessLog({
        req,
        userRole: 'anonymous',
        action: 'LOGIN_FAILED',
        resourceType: 'auth',
        resourceId: normalizedEmail,
        statusCode: 401,
        details: { reason: 'User not found or inactive' },
      });
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      await recordAccessLog({
        req,
        userId: user.id,
        userRole: user.role,
        action: 'LOGIN_FAILED',
        resourceType: 'auth',
        resourceId: user.email,
        statusCode: 401,
        details: { reason: 'Invalid password' },
      });
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signStaffToken(user);
    await recordAccessLog({
      req,
      userId: user.id,
      userRole: user.role,
      action: 'LOGIN_SUCCESS',
      resourceType: 'auth',
      resourceId: user.email,
      statusCode: 200,
    });

    return res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        licenseId: user.license_id,
        preferredLanguages: user.preferred_languages,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    if (req.user.role === 'victim_session') {
      return res.json({
        user: {
          role: 'victim_session',
          sessionId: req.user.sessionId,
          caseId: req.user.caseId,
          caseNumber: req.user.caseNumber,
          languageCode: req.user.languageCode,
        },
      });
    }

    const { rows } = await query(
      `SELECT id, email, full_name, role, license_id, preferred_languages, is_active, created_at
       FROM users WHERE id = $1`,
      [req.user.sub]
    );
    const user = rows[0];
    if (!user || !user.is_active) {
      return res.status(401).json({ error: 'Account inactive or not found.' });
    }

    return res.json({
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        licenseId: user.license_id,
        preferredLanguages: user.preferred_languages,
        createdAt: user.created_at,
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
