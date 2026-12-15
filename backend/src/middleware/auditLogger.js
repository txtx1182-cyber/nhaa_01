import { query } from '../db/pool.js';
import { generateUuid } from '../utils/ids.js';

export async function recordAccessLog({
  req = null,
  userId = null,
  userRole = 'anonymous',
  action,
  resourceType,
  resourceId = null,
  statusCode = 200,
  details = null,
}) {
  try {
    const ip = req
      ? req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket?.remoteAddress || null
      : null;
    const ua = req ? req.headers['user-agent'] || null : null;

    await query(
      `INSERT INTO access_logs (id, user_id, user_role, action, resource_type, resource_id, ip_address, user_agent, status_code, details)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        generateUuid(),
        userId,
        userRole,
        action,
        resourceType,
        resourceId ? String(resourceId) : null,
        ip,
        ua,
        statusCode,
        details ? JSON.stringify(details) : null,
      ]
    );
  } catch (err) {
    // Audit logging should never crash a valid user request, but should warn server logs
    console.warn('[AuditLog] Failed to persist access log:', err.message);
  }
}
