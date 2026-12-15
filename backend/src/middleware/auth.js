import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function signStaffToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      type: 'staff',
    },
    env.jwtSecret,
    { expiresIn: '12h' }
  );
}

export function signVictimSessionToken({ sessionId, caseId, caseNumber, languageCode }) {
  return jwt.sign(
    {
      sub: sessionId,
      sessionId,
      caseId,
      caseNumber,
      languageCode,
      role: 'victim_session',
      type: 'victim_session',
    },
    env.jwtSecret,
    { expiresIn: '6h' }
  );
}

export function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;

  if (!token) {
    return res.status(401).json({ error: 'Authentication token required.' });
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret);
    req.user = decoded;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function optionalAuthenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) return next();

  try {
    req.user = jwt.verify(token, env.jwtSecret);
  } catch {
    // Ignore invalid optional token
  }
  return next();
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
      });
    }
    return next();
  };
}
