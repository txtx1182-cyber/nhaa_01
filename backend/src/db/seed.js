import bcrypt from 'bcryptjs';
import { ensureSchema, getPool, initPool, query } from './pool.js';
import { buildNeutralChronologicalSummary } from '../services/guidanceService.js';
import { generateUuid } from '../utils/ids.js';

export async function seedDatabase() {
  await ensureSchema();

  const existing = await query('SELECT COUNT(*) AS cnt FROM users');
  if (Number(existing.rows[0]?.cnt || 0) > 0) {
    console.log('[NHAA] Database already seeded. Skipping duplicate synthetic seed.');
    return;
  }

  const therapistId = generateUuid();
  const supervisorId = generateUuid();
  const adminId = generateUuid();

  const therapistPass = await bcrypt.hash('Therapist@123', 10);
  const supervisorPass = await bcrypt.hash('Supervisor@123', 10);
  const adminPass = await bcrypt.hash('Admin@123', 10);

  await query(
    `INSERT INTO users (id, email, password_hash, full_name, role, license_id, preferred_languages)
     VALUES
       ($1, 'therapist@nhaa.org', $2, 'Dr. Meera Deshmukh', 'therapist', 'RCI-MH-20419', '["mr-IN","hi-IN","en-IN"]'),
       ($3, 'supervisor@nhaa.org', $4, 'Ananya Kulkarni', 'supervisor', 'SUP-NHAA-108', '["mr-IN","en-IN"]'),
       ($5, 'admin@nhaa.org', $6, 'Rajesh Nair', 'admin', 'ADM-NHAA-001', '["en-IN","hi-IN"]')`,
    [therapistId, therapistPass, supervisorId, supervisorPass, adminId, adminPass]
  );

  // Synthetic Retention Policies
  await query(
    `INSERT INTO retention_policies (id, policy_name, case_status, retention_days, auto_purge_enabled, description, updated_by)
     VALUES
       ($1, 'Active & Pending Review Retention', 'pending_review', 730, FALSE, 'Retains active and pending review intake cases for 2 years with manual audit oversight.', $2),
       ($3, 'Approved Case Archive Policy', 'approved', 365, FALSE, 'Retains approved incident documentation for 365 days unless extended by legal hold.', $2),
       ($4, 'Archived Record Purge Policy', 'archived', 180, FALSE, 'Eligible for audited deletion 180 days after archival if no active support follow-up remains.', $2)`,
    [generateUuid(), adminId, generateUuid(), generateUuid()]
  );

  // Synthetic Case 1: Marathi Case (Pending Review with Uncertain Segment)
  const case1Id = generateUuid();
  const ses1Id = generateUuid();
  const now = Date.now();
  const case1Record = {
    id: case1Id,
    case_number: 'NHAA-2026-MR1001',
    preferred_language: 'mr-IN',
  };

  await query(
    `INSERT INTO cases (
      id, case_number, preferred_language, status, escalation_level, escalation_reason,
      victim_consent_record, victim_consent_share, consent_timestamp, assigned_therapist_id,
      retention_expires_at, is_synthetic_demo
    ) VALUES ($1, $2, 'mr-IN', 'pending_review', 'priority', 'Safety concern reported; flagged for priority therapist review.', TRUE, TRUE, NOW(), $3, NOW() + INTERVAL '365 days', TRUE)`,
    [case1Id, case1Record.case_number, therapistId]
  );

  await query(
    `INSERT INTO sessions (id, session_code, case_id, language_code, status, current_step_index, started_at, ended_at, duration_seconds)
     VALUES ($1, 'SES-MR1001', $2, 'mr-IN', 'completed', 4, $3, $4, 420)`,
    [ses1Id, case1Id, new Date(now - 3600 * 1000).toISOString(), new Date(now - 3180 * 1000).toISOString()]
  );

  const mrSegments = [
    {
      seq: 1,
      speaker: 'guided_system',
      mode: 'system',
      orig: 'नमस्कार. ही NHAA मदत प्रणाली आहे. तुम्ही आत्ता सुरक्षित ठिकाणी आहात का?',
      eng: 'Hello. This is the NHAA guided intake assistant. Are you in a safe place right now?',
      needsVerif: false,
      reason: null,
      conf: null,
      spokenAt: new Date(now - 3550 * 1000).toISOString(),
    },
    {
      seq: 2,
      speaker: 'victim',
      mode: 'audio',
      orig: 'हो, मी सध्या माझ्या बहिणीच्या घरी सुरक्षित आहे. पण काल रात्री आमच्या वस्तीजवळ काही लोकांनी मला धमकावले.',
      eng: 'Yes, I am currently safe at my sister’s house. However, last night some people threatened me near our neighborhood.',
      needsVerif: false,
      reason: null,
      conf: 0.94,
      spokenAt: new Date(now - 3480 * 1000).toISOString(),
    },
    {
      seq: 3,
      speaker: 'victim',
      mode: 'audio',
      orig: 'त्यांनी माझे नाव घेऊन [अस्पष्ट] आणि कागदपत्रे हिसकावून घेण्याचा प्रयत्न केला.',
      eng: 'They called out my name [unclear] and tried to snatch away my documents.',
      needsVerif: true,
      reason: 'Low audio clarity around background noise (confidence 64%). Verify exact Marathi phrase with caller or audio.',
      conf: 0.64,
      spokenAt: new Date(now - 3360 * 1000).toISOString(),
    },
    {
      seq: 4,
      speaker: 'victim',
      mode: 'audio',
      orig: 'मला कायदेशीर मदत आणि सुरक्षित समुपदेशनाबद्दल माहिती हवी आहे.',
      eng: 'I would like information about legal aid and confidential counseling support.',
      needsVerif: false,
      reason: null,
      conf: 0.91,
      spokenAt: new Date(now - 3240 * 1000).toISOString(),
    },
  ];

  const insertedSegs1 = [];
  for (const seg of mrSegments) {
    const id = generateUuid();
    await query(
      `INSERT INTO transcript_segments (
        id, session_id, case_id, sequence_number, speaker, input_mode,
        original_language, original_text, english_translation, translation_model,
        stt_model, confidence_score, needs_verification, uncertainty_reason, spoken_at
      ) VALUES ($1, $2, $3, $4, $5, $6, 'mr-IN', $7, $8, 'sarvam-translate:v1', $9, $10, $11, $12, $13)`,
      [
        id,
        ses1Id,
        case1Id,
        seg.seq,
        seg.speaker,
        seg.mode,
        seg.orig,
        seg.eng,
        seg.speaker === 'victim' ? 'saaras:v4' : null,
        seg.conf,
        seg.needsVerif,
        seg.reason,
        seg.spokenAt,
      ]
    );
    insertedSegs1.push({
      speaker: seg.speaker,
      input_mode: seg.mode,
      original_text: seg.orig,
      english_translation: seg.eng,
      needs_verification: seg.needsVerif,
      spoken_at: seg.spokenAt,
    });
  }

  const summary1 = buildNeutralChronologicalSummary({
    caseRecord: case1Record,
    segments: insertedSegs1,
  });

  await query(
    `INSERT INTO case_summaries (id, case_id, session_id, summary_text, is_ai_generated, disclaimer_text)
     VALUES ($1, $2, $3, $4, TRUE, $5)`,
    [generateUuid(), case1Id, ses1Id, summary1.summaryText, summary1.disclaimerText]
  );

  await query(
    `INSERT INTO therapist_notes (id, case_id, session_id, author_id, note_type, content)
     VALUES ($1, $2, $3, $4, 'observation', $5)`,
    [
      generateUuid(),
      case1Id,
      ses1Id,
      therapistId,
      '[SYNTHETIC DEMO NOTE] Caller confirmed immediate physical safety at sister’s residence. Segment #3 flagged for verification against original audio before final approval.',
    ]
  );

  // Synthetic Case 2: Hindi Approved Case
  const case2Id = generateUuid();
  const ses2Id = generateUuid();
  await query(
    `INSERT INTO cases (
      id, case_number, preferred_language, status, escalation_level,
      victim_consent_record, victim_consent_share, consent_timestamp, assigned_therapist_id,
      retention_expires_at, is_synthetic_demo
    ) VALUES ($1, 'NHAA-2026-HI2004', 'hi-IN', 'approved', 'none', TRUE, TRUE, NOW(), $2, NOW() + INTERVAL '365 days', TRUE)`,
    [case2Id, therapistId]
  );

  await query(
    `INSERT INTO sessions (id, session_code, case_id, language_code, status, current_step_index, started_at, ended_at, duration_seconds)
     VALUES ($1, 'SES-HI2004', $2, 'hi-IN', 'completed', 4, $3, $4, 300)`,
    [ses2Id, case2Id, new Date(now - 86400 * 1000).toISOString(), new Date(now - 86100 * 1000).toISOString()]
  );

  const hiSpoken = new Date(now - 86300 * 1000).toISOString();
  await query(
    `INSERT INTO transcript_segments (
      id, session_id, case_id, sequence_number, speaker, input_mode,
      original_language, original_text, english_translation, translation_model,
      stt_model, confidence_score, needs_verification, spoken_at
    ) VALUES ($1, $2, $3, 1, 'victim', 'audio', 'hi-IN', $4, $5, 'sarvam-translate:v1', 'saaras:v4', 0.96, FALSE, $6)`,
    [
      generateUuid(),
      ses2Id,
      case2Id,
      'कार्यस्थल पर लगातार भेदभाव और मौखिक धमकी के कारण मैं मानसिक रूप से बहुत परेशान हूँ। मुझे सहायता और कानूनी जानकारी चाहिए।',
      'Due to continuous workplace discrimination and verbal threats, I am feeling very distressed. I need support and legal information.',
      hiSpoken,
    ]
  );

  const summary2 = buildNeutralChronologicalSummary({
    caseRecord: { case_number: 'NHAA-2026-HI2004', preferred_language: 'hi-IN' },
    segments: [
      {
        speaker: 'victim',
        input_mode: 'audio',
        original_text: 'कार्यस्थल पर लगातार भेदभाव और मौखिक धमकी के कारण मैं मानसिक रूप से बहुत परेशान हूँ। मुझे सहायता और कानूनी जानकारी चाहिए।',
        english_translation: 'Due to continuous workplace discrimination and verbal threats, I am feeling very distressed. I need support and legal information.',
        needs_verification: false,
        spoken_at: hiSpoken,
      },
    ],
  });

  await query(
    `INSERT INTO case_summaries (id, case_id, session_id, summary_text, is_ai_generated, disclaimer_text, reviewed_by, reviewed_at)
     VALUES ($1, $2, $3, $4, TRUE, $5, $6, NOW())`,
    [generateUuid(), case2Id, ses2Id, summary2.summaryText, summary2.disclaimerText, therapistId]
  );

  await query(
    `INSERT INTO report_approvals (id, case_id, approved_by, status, authorization_notes)
     VALUES ($1, $2, $3, 'approved', '[SYNTHETIC DEMO] Transcript verified against Hindi audio. Approved for consent-based legal aid referral.')`,
    [generateUuid(), case2Id, therapistId]
  );

  await query(
    `INSERT INTO access_logs (id, user_id, user_role, action, resource_type, resource_id, status_code, details)
     VALUES ($1, $2, 'admin', 'SYNTHETIC_DEMO_SEEDED', 'system', 'nhaa_db', 200, '{"note":"Synthetic demo data initialized"}')`,
    [generateUuid(), adminId]
  );

  console.log('[NHAA] Synthetic demonstration data seeded successfully.');
}

// Allow running directly via CLI: `node src/db/seed.js`
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  initPool()
    .then(() => seedDatabase())
    .then(() => getPool().end())
    .catch((err) => {
      console.error('[NHAA] Seed failed:', err);
      process.exit(1);
    });
}
