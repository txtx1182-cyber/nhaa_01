-- NHAA (National Helpline Against Atrocities) PostgreSQL Schema

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  role VARCHAR(32) NOT NULL CHECK (role IN ('therapist', 'supervisor', 'admin')),
  license_id VARCHAR(100),
  preferred_languages JSONB NOT NULL DEFAULT '["en-IN"]',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cases (
  id UUID PRIMARY KEY,
  case_number VARCHAR(32) UNIQUE NOT NULL,
  preferred_language VARCHAR(16) NOT NULL CHECK (preferred_language IN ('mr-IN', 'hi-IN', 'en-IN')),
  status VARCHAR(32) NOT NULL CHECK (status IN ('active', 'pending_review', 'in_review', 'approved', 'archived')),
  escalation_level VARCHAR(24) NOT NULL DEFAULT 'none' CHECK (escalation_level IN ('none', 'priority', 'urgent')),
  escalation_reason TEXT,
  victim_consent_record BOOLEAN NOT NULL DEFAULT FALSE,
  victim_consent_share BOOLEAN NOT NULL DEFAULT FALSE,
  consent_timestamp TIMESTAMPTZ,
  assigned_therapist_id UUID REFERENCES users(id) ON DELETE SET NULL,
  retention_expires_at TIMESTAMPTZ,
  is_synthetic_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY,
  session_code VARCHAR(32) UNIQUE NOT NULL,
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  language_code VARCHAR(16) NOT NULL CHECK (language_code IN ('mr-IN', 'hi-IN', 'en-IN')),
  status VARCHAR(24) NOT NULL CHECK (status IN ('active', 'paused', 'completed', 'escalated')),
  current_step_index INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paused_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Original transcripts are immutable: original_text is never overwritten after insertion.
CREATE TABLE IF NOT EXISTS transcript_segments (
  id UUID PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  sequence_number INTEGER NOT NULL,
  speaker VARCHAR(24) NOT NULL CHECK (speaker IN ('victim', 'guided_system', 'therapist')),
  input_mode VARCHAR(16) NOT NULL DEFAULT 'audio' CHECK (input_mode IN ('audio', 'text', 'system', 'skipped')),
  original_language VARCHAR(16) NOT NULL,
  original_text TEXT NOT NULL,
  english_translation TEXT,
  translation_model VARCHAR(64),
  stt_model VARCHAR(64),
  confidence_score NUMERIC(4, 3),
  needs_verification BOOLEAN NOT NULL DEFAULT FALSE,
  uncertainty_reason TEXT,
  word_timestamps JSONB,
  prompt_step_id VARCHAR(64),
  audio_storage_ref TEXT,
  spoken_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Audited corrections log: preserves original transcript_segments.original_text untouched.
CREATE TABLE IF NOT EXISTS transcript_corrections (
  id UUID PRIMARY KEY,
  segment_id UUID NOT NULL REFERENCES transcript_segments(id) ON DELETE CASCADE,
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  corrected_by UUID NOT NULL REFERENCES users(id),
  previous_effective_text TEXT NOT NULL,
  corrected_text TEXT NOT NULL,
  corrected_english_translation TEXT,
  correction_reason TEXT NOT NULL,
  cleared_uncertainty BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS therapist_notes (
  id UUID PRIMARY KEY,
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  author_id UUID NOT NULL REFERENCES users(id),
  note_type VARCHAR(32) NOT NULL CHECK (note_type IN ('observation', 'safety_plan', 'review_comment', 'escalation_note')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- AI-generated summaries are stored separately from direct victim statements.
CREATE TABLE IF NOT EXISTS case_summaries (
  id UUID PRIMARY KEY,
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  summary_text TEXT NOT NULL,
  is_ai_generated BOOLEAN NOT NULL DEFAULT TRUE,
  disclaimer_text TEXT NOT NULL,
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS report_approvals (
  id UUID PRIMARY KEY,
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  approved_by UUID NOT NULL REFERENCES users(id),
  status VARCHAR(24) NOT NULL CHECK (status IN ('approved', 'rejected', 'revoked')),
  authorization_notes TEXT NOT NULL,
  approved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS report_exports (
  id UUID PRIMARY KEY,
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  exported_by UUID NOT NULL REFERENCES users(id),
  file_name VARCHAR(255) NOT NULL,
  encrypted_file_path TEXT NOT NULL,
  file_sha256 VARCHAR(64) NOT NULL,
  encryption_iv VARCHAR(64) NOT NULL,
  encryption_tag VARCHAR(64) NOT NULL,
  consent_verified BOOLEAN NOT NULL DEFAULT FALSE,
  therapist_authorized BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS report_sharing_logs (
  id UUID PRIMARY KEY,
  case_id UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  export_id UUID NOT NULL REFERENCES report_exports(id) ON DELETE CASCADE,
  shared_by UUID NOT NULL REFERENCES users(id),
  recipient_organization VARCHAR(255) NOT NULL,
  recipient_type VARCHAR(64) NOT NULL CHECK (recipient_type IN ('police', 'helpline_ngo', 'legal_aid', 'medical_support', 'shelter_support')),
  victim_consent_confirmed BOOLEAN NOT NULL,
  manual_confirmation_by_name VARCHAR(255) NOT NULL,
  confirmation_statement TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS access_logs (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  user_role VARCHAR(32) NOT NULL,
  action VARCHAR(100) NOT NULL,
  resource_type VARCHAR(64) NOT NULL,
  resource_id VARCHAR(128),
  ip_address VARCHAR(64),
  user_agent TEXT,
  status_code INTEGER,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS retention_policies (
  id UUID PRIMARY KEY,
  policy_name VARCHAR(128) UNIQUE NOT NULL,
  case_status VARCHAR(32) NOT NULL,
  retention_days INTEGER NOT NULL,
  auto_purge_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cases_case_number ON cases(case_number);
CREATE INDEX IF NOT EXISTS idx_cases_status ON cases(status);
CREATE INDEX IF NOT EXISTS idx_sessions_case_id ON sessions(case_id);
CREATE INDEX IF NOT EXISTS idx_segments_session_id ON transcript_segments(session_id);
CREATE INDEX IF NOT EXISTS idx_segments_case_id ON transcript_segments(case_id);
CREATE INDEX IF NOT EXISTS idx_corrections_segment_id ON transcript_corrections(segment_id);
CREATE INDEX IF NOT EXISTS idx_access_logs_created_at ON access_logs(created_at);
