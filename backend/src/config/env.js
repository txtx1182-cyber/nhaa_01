import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load backend/.env first, then fallback to root .env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const DEFAULT_JWT_SECRET = 'nhaa-dev-only-jwt-secret-change-in-production-32chars';
const DEFAULT_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  frontendOrigin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173',
  databaseUrl:
    process.env.DATABASE_URL ||
    `postgresql://${process.env.PGUSER || 'nhaa_user'}:${process.env.PGPASSWORD || 'nhaa_secure_password'}@${process.env.PGHOST || 'localhost'}:${process.env.PGPORT || 5432}/${process.env.PGDATABASE || 'nhaa_db'}`,
  useEmbeddedPostgres: String(process.env.USE_EMBEDDED_POSTGRES || 'false').toLowerCase() === 'true',
  jwtSecret: process.env.JWT_SECRET || DEFAULT_JWT_SECRET,
  fileEncryptionKey: process.env.FILE_ENCRYPTION_KEY || DEFAULT_ENCRYPTION_KEY,
  sarvamApiKey: process.env.SARVAM_API_KEY || '',
  sarvamBaseUrl: (process.env.SARVAM_BASE_URL || 'https://api.sarvam.ai').replace(/\/$/, ''),
  sarvamSttModel: process.env.SARVAM_STT_MODEL || 'saaras:v4',
  sarvamTranslateModel: process.env.SARVAM_TRANSLATE_MODEL || 'sarvam-translate:v1',
  sarvamTtsModel: process.env.SARVAM_TTS_MODEL || 'bulbul:v4-flash',
  sarvamSpeakers: {
    'mr-IN': process.env.SARVAM_TTS_SPEAKER_MR || 'anushka_mr_companion',
    'hi-IN': process.env.SARVAM_TTS_SPEAKER_HI || 'kavya_hi_conversational',
    'en-IN': process.env.SARVAM_TTS_SPEAKER_EN || 'simran_en_customer',
  },
  sarvamDemoFallback: String(process.env.SARVAM_DEMO_FALLBACK || 'false').toLowerCase() === 'true',
  pdfUnicodeFontPath: process.env.PDF_UNICODE_FONT_PATH || '',
  defaultRetentionDays: Number(process.env.DEFAULT_RETENTION_DAYS || 365),
};

export function hasRealSarvamKey() {
  return Boolean(
    env.sarvamApiKey &&
      env.sarvamApiKey.trim().length > 10 &&
      !env.sarvamApiKey.includes('your_sarvam_api_key')
  );
}
