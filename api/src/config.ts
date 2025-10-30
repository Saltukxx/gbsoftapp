import path from 'path';

type ShiftPolicy = {
  key: string;
  label: string;
  minRegions?: number;
  maxRegions: number;
  requireSupervisorPerRegion: number;
};

const APP_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.resolve(APP_ROOT, '../database');
const VOICE_MESSAGE_DIR = path.resolve(
  APP_ROOT,
  process.env.VOICE_MESSAGE_DIR ? process.env.VOICE_MESSAGE_DIR : '../voice-messages'
);
const USER_AVATARS_DIR = path.resolve(VOICE_MESSAGE_DIR, 'avatars');

export const PORT = Number(process.env.PORT || 3002);
export const IS_PRODUCTION = process.env.NODE_ENV === 'production';
export const TOKEN_EXPIRY_SECONDS = Number(process.env.TOKEN_EXPIRY_SECONDS || 60 * 60 * 8);
export const DEV_JWT_FALLBACK = 'dev-secret-change-me';

export const PATHS = {
  db: path.join(DATA_DIR, 'workers.db'),
  schema: path.join(DATA_DIR, 'workers.sql'),
  personnelSeed: path.join(DATA_DIR, 'personnel_data.json'),
  vehicleSeed: path.join(DATA_DIR, 'vehicle_data.json'),
  reportsDir: path.resolve(APP_ROOT, '../reports'),
  voiceMessagesDir: VOICE_MESSAGE_DIR,
  avatarsDir: USER_AVATARS_DIR
};

const rawJwtSecret = process.env.JWT_SECRET || (IS_PRODUCTION ? '' : DEV_JWT_FALLBACK);

if (!rawJwtSecret || (process.env.JWT_SECRET && rawJwtSecret.length < 16)) {
  throw new Error('JWT_SECRET environment variable must be set and contain at least 16 characters.');
}

export const JWT_SECRET = rawJwtSecret;
export const USING_FALLBACK_JWT = !process.env.JWT_SECRET && !IS_PRODUCTION;

export const WORKER_ADDITIONAL_COLUMNS = [
  { name: 'national_id', sql: 'ALTER TABLE workers ADD COLUMN national_id TEXT' },
  { name: 'education', sql: 'ALTER TABLE workers ADD COLUMN education TEXT' },
  { name: 'reciprocal_shift', sql: 'ALTER TABLE workers ADD COLUMN reciprocal_shift TEXT' },
  { name: 'reciprocal_with', sql: 'ALTER TABLE workers ADD COLUMN reciprocal_with TEXT' },
  { name: 'shift_label', sql: 'ALTER TABLE workers ADD COLUMN shift_label TEXT' },
  { name: 'shift_preference', sql: 'ALTER TABLE workers ADD COLUMN shift_preference TEXT' },
  { name: 'region_label', sql: 'ALTER TABLE workers ADD COLUMN region_label TEXT' },
  { name: 'company', sql: 'ALTER TABLE workers ADD COLUMN company TEXT' },
  { name: 'operator_certificate', sql: 'ALTER TABLE workers ADD COLUMN operator_certificate TEXT' },
  { name: 'license_status', sql: 'ALTER TABLE workers ADD COLUMN license_status TEXT' }
];

export const VEHICLE_ADDITIONAL_COLUMNS = [
  { name: 'brand', sql: 'ALTER TABLE vehicles ADD COLUMN brand VARCHAR(80)' },
  { name: 'model', sql: 'ALTER TABLE vehicles ADD COLUMN model VARCHAR(120)' },
  { name: 'category', sql: 'ALTER TABLE vehicles ADD COLUMN category VARCHAR(120)' },
  { name: 'production_year', sql: 'ALTER TABLE vehicles ADD COLUMN production_year VARCHAR(10)' },
  { name: 'usage_location', sql: 'ALTER TABLE vehicles ADD COLUMN usage_location VARCHAR(150)' },
  { name: 'fuel_type', sql: 'ALTER TABLE vehicles ADD COLUMN fuel_type VARCHAR(40)' }
];

export const VEHICLE_ISSUES_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS vehicle_issues (
  id INTEGER PRIMARY KEY,
  vehicle_id INTEGER NOT NULL,
  title VARCHAR(120) NOT NULL,
  description TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  severity VARCHAR(20) NOT NULL DEFAULT 'medium',
  reported_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reported_by VARCHAR(100),
  resolution_notes TEXT,
  resolved_at DATETIME,
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
);
`;

export const VEHICLE_ISSUES_SEED = [
  {
    vehicleId: 3,
    title: 'Hidrolik basınç düşüklüğü',
    description: 'Şasi altındaki hidrolik hatlarda basınç kaybı gözlendi. Araç temizlik görevini tamamlayamadı.',
    status: 'in_progress',
    severity: 'high',
    reportedAt: '2024-01-14T06:30:00',
    reportedBy: 'Nöbetçi Amir',
    resolutionNotes: 'Servis ekibi hidrolik testi yapıyor.',
    resolvedAt: null
  },
  {
    vehicleId: 5,
    title: 'Vakum hattı tıkanıklığı',
    description: 'Araç vakum hattından ses geliyor, performans %40’a düştü.',
    status: 'open',
    severity: 'medium',
    reportedAt: '2024-01-13T18:10:00',
    reportedBy: 'Hasan Çelik',
    resolutionNotes: null,
    resolvedAt: null
  },
  {
    vehicleId: 2,
    title: 'Sensör kalibrasyon uyarısı',
    description: 'Ön lidar sensörü kalibrasyon hatası veriyor, kılavuz modu devre dışı.',
    status: 'resolved',
    severity: 'low',
    reportedAt: '2024-01-10T09:20:00',
    reportedBy: 'Fatma Aksoy',
    resolutionNotes: 'Sensör üretici talimatına göre kalibre edildi.',
    resolvedAt: '2024-01-11T11:45:00'
  }
];

export const VEHICLE_ISSUE_ALLOWED_STATUSES = new Set(['open', 'in_progress', 'resolved']);
export const VEHICLE_ISSUE_ALLOWED_SEVERITIES = new Set(['low', 'medium', 'high', 'critical']);

export const SHIFT_POLICIES: Record<number, ShiftPolicy> = {
  1: {
    key: 'day',
    label: 'Gündüz Vardiyası',
    minRegions: 4,
    maxRegions: 4,
    requireSupervisorPerRegion: 1
  },
  2: {
    key: 'swing',
    label: 'Ara Vardiyası',
    maxRegions: 1,
    requireSupervisorPerRegion: 1
  },
  3: {
    key: 'night',
    label: 'Gece Vardiyası',
    maxRegions: 1,
    requireSupervisorPerRegion: 1
  }
};

export const CORS_ALLOWED_ORIGINS = (process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:5176,http://localhost:5177,http://localhost:5178,http://169.254.238.201:5173,http://169.254.238.201:5174,http://169.254.238.201:5175,http://169.254.238.201:5176,http://169.254.238.201:5177,http://169.254.238.201:5178')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const LOGIN_RATE_LIMIT_WINDOW_MS = Number(
  process.env.LOGIN_RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000
);
export const LOGIN_RATE_LIMIT_MAX = Number(process.env.LOGIN_RATE_LIMIT_MAX || 30);

export const REPORT_CRON = process.env.REPORT_CRON || '0 6 * * *';
export const REPORT_RECIPIENTS = (process.env.REPORT_RECIPIENTS || '')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);

export const SMTP_CONFIG = {
  host: process.env.REPORT_SMTP_HOST || '',
  port: Number(process.env.REPORT_SMTP_PORT || 587),
  secure: process.env.REPORT_SMTP_SECURE === 'true',
  user: process.env.REPORT_SMTP_USER || '',
  pass: process.env.REPORT_SMTP_PASS || ''
};

export const GOOGLE_AI_API_KEY = process.env.GOOGLE_AI_API_KEY || '';
function normalizeGoogleModel(value: string | undefined | null, fallback: string) {
  const trimmed = (value || '').trim();
  if (!trimmed) {
    return fallback;
  }
  return trimmed;
}

const DEFAULT_TEXT_MODEL = normalizeGoogleModel(process.env.GOOGLE_AI_MODEL, 'gemini-2.0-flash');
export const GOOGLE_AI_TRANSCRIPTION_MODEL = normalizeGoogleModel(
  process.env.GOOGLE_AI_TRANSCRIPTION_MODEL,
  process.env.GOOGLE_AI_MODEL ? DEFAULT_TEXT_MODEL : 'gemini-2.0-flash'
);
export const GOOGLE_AI_ANALYSIS_MODEL = normalizeGoogleModel(
  process.env.GOOGLE_AI_ANALYSIS_MODEL,
  DEFAULT_TEXT_MODEL
);
export const MAX_VOICE_MESSAGE_BYTES = Number(process.env.MAX_VOICE_MESSAGE_BYTES || 12 * 1024 * 1024);
