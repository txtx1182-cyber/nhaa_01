import { query, withTransaction } from '../db/pool.js';
import { deleteStoredFileIfExists } from './encryptionService.js';
import { generateUuid } from '../utils/ids.js';

/**
 * Finds cases whose retention_expires_at has passed and performs audited deletion
 * of expired case records and associated encrypted files.
 */
export async function executeRetentionPurge({ dryRun = true, executedByUserId = null }) {
  const { rows: expiredCases } = await query(
    `SELECT id, case_number, status, retention_expires_at
     FROM cases
     WHERE retention_expires_at IS NOT NULL
       AND retention_expires_at < NOW()
       AND status IN ('archived', 'approved', 'completed')`
  );

  if (dryRun || expiredCases.length === 0) {
    return {
      dryRun: true,
      eligibleCount: expiredCases.length,
      eligibleCases: expiredCases,
      purgedCount: 0,
    };
  }

  let purgedCount = 0;
  for (const c of expiredCases) {
    await withTransaction(async (client) => {
      const { rows: exportsRows } = await client.query(
        'SELECT encrypted_file_path FROM report_exports WHERE case_id = $1',
        [c.id]
      );
      const { rows: segRows } = await client.query(
        'SELECT audio_storage_ref FROM transcript_segments WHERE case_id = $1 AND audio_storage_ref IS NOT NULL',
        [c.id]
      );

      for (const exp of exportsRows) {
        deleteStoredFileIfExists(exp.encrypted_file_path);
      }
      for (const seg of segRows) {
        deleteStoredFileIfExists(seg.audio_storage_ref);
      }

      await client.query('DELETE FROM cases WHERE id = $1', [c.id]);

      await client.query(
        `INSERT INTO access_logs (id, user_id, user_role, action, resource_type, resource_id, status_code, details)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          generateUuid(),
          executedByUserId,
          'admin',
          'RETENTION_PURGE_CASE',
          'case',
          c.case_number,
          200,
          JSON.stringify({ caseId: c.id, retentionExpiredAt: c.retention_expires_at }),
        ]
      );
    });
    purgedCount += 1;
  }

  return {
    dryRun: false,
    eligibleCount: expiredCases.length,
    purgedCount,
  };
}
