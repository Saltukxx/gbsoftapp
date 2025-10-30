import path from 'path';

type ShiftPolicy = {
  maxConsecutiveNightDuties: number;
  minRestHoursBetweenShifts: number;
  maxWeeklyHours: number;
  preferredShiftRotation: string[];
};

const APP_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.resolve(APP_ROOT, '../database');
const VOICE_MESSAGE_DIR = path.resolve(
  APP_ROOT,
  process.env.VOICE_MESSAGE_DIR ? process.env.VOICE_MESSAGE_DIR : '../voice-messages'
);
const USER_AVATARS_DIR = path.resolve(VOICE_MESSAGE_DIR, 'avatars');

export const PORT = Number(process.env.API_PORT || process.env.PORT || 3000);
export const IS_PRODUCTION = process.env.NODE_ENV === 'production';
export const DEV_JWT_FALLBACK = 'dev-secret-change-me';

// PostgreSQL Configuration
export const DATABASE_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'ebbapp',
  user: process.env.DB_USER || 'ebbapp_user',
  password: process.env.DB_PASSWORD || 'ebbapp_password',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  max: 20, // Maximum number of clients in the pool
  idleTimeoutMillis: 30000, // Close idle clients after 30 seconds
  connectionTimeoutMillis: 2000, // Return an error after 2 seconds if connection could not be established
};

export const PATHS = {
  db: path.join(DATA_DIR, 'workers.db'), // Keep for backward compatibility
  schema: path.join(DATA_DIR, 'workers.sql'),
  postgresqlSchema: path.join(DATA_DIR, 'workers_postgresql.sql'),
  personnelSeed: path.join(DATA_DIR, 'personnel_data.json'),
  vehicleSeed: path.join(DATA_DIR, 'vehicle_data.json'),
  reportsDir: path.resolve(APP_ROOT, '../reports'),
  voiceMessagesDir: VOICE_MESSAGE_DIR,
  avatarsDir: USER_AVATARS_DIR
};

const rawJwtSecret = process.env.JWT_SECRET || (IS_PRODUCTION ? '' : DEV_JWT_FALLBACK);
export const JWT_SECRET = rawJwtSecret;
export const USING_FALLBACK_JWT = rawJwtSecret === DEV_JWT_FALLBACK;

export const WORKER_ADDITIONAL_COLUMNS = [
  'national_id',
  'education',
  'reciprocal_shift',
  'reciprocal_with',
  'shift_label',
  'shift_preference',
  'region_label',
  'company',
  'operator_certificate',
  'license_status',
  'home_region_id',
  'fixed_region',
  'fixed_shift_id',
  'shift_preference_weight',
  'mobility_level',
  'unavailable_regions',
  'preferred_roles',
  'is_backup',
  'last_region_id',
  'consecutive_night_duties',
  'last_assigned_region_id',
  'last_assigned_shift_id',
  'region_rotation_index',
  'region_rotation_locked',
  'region_experience'
];

export const VEHICLE_ADDITIONAL_COLUMNS = [
  'brand',
  'model',
  'category',
  'production_year',
  'usage_location',
  'fuel_type',
  'last_task',
  'last_known_latitude',
  'last_known_longitude',
  'notes'
];

export const VEHICLE_ISSUES_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS vehicle_issues (
  id SERIAL PRIMARY KEY,
  vehicle_id INTEGER NOT NULL,
  title VARCHAR(120) NOT NULL,
  description TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'open',
  severity VARCHAR(20) NOT NULL DEFAULT 'medium',
  reported_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reported_by VARCHAR(100),
  resolution_notes TEXT,
  resolved_at TIMESTAMP,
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
    description: 'Araç vakum hattından ses geliyor, performans %40\'a düştü.',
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

export const VEHICLE_ISSUE_ALLOWED_STATUSES = ['open', 'in_progress', 'resolved', 'cancelled'];
export const VEHICLE_ISSUE_ALLOWED_SEVERITIES = ['low', 'medium', 'high', 'critical'];

export const SHIFT_POLICIES: ShiftPolicy = {
  maxConsecutiveNightDuties: 3,
  minRestHoursBetweenShifts: 8,
  maxWeeklyHours: 40,
  preferredShiftRotation: ['day', 'swing', 'night']
};

export const CORS_ALLOWED_ORIGINS = (process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:5173,http://localhost:5174,http://localhost:5175,http://localhost:5176,http://localhost:5177,http://localhost:5178,http://169.254.238.201:5173,http://169.254.238.201:5174,http://169.254.238.201:5175,http://169.254.238.201:5176,http://169.254.238.201:5177,http://169.254.238.201:5178')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const GOOGLE_AI_API_KEY = process.env.GOOGLE_AI_API_KEY || '';
export const GOOGLE_AI_TRANSCRIPTION_MODEL = process.env.GOOGLE_AI_TRANSCRIPTION_MODEL || 'gemini-1.5-flash';
export const GOOGLE_AI_ANALYSIS_MODEL = process.env.GOOGLE_AI_ANALYSIS_MODEL || 'gemini-1.5-flash';
export const MAX_VOICE_MESSAGE_BYTES = Number(process.env.MAX_VOICE_MESSAGE_BYTES) || 12 * 1024 * 1024;
