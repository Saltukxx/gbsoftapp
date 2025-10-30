require('ts-node/register/transpile-only');
require('dotenv').config({ path: require('path').resolve(__dirname, '.env') });

const path = require('path');
const express = require('express');
const fs = require('fs');
const crypto = require('crypto');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const { WebSocketServer } = require('ws');
const { URL } = require('url');
const { generatePerformanceInsights } = require('./performanceInsights');
let GoogleGenerativeAI = null;
try {
  ({ GoogleGenerativeAI } = require('@google/generative-ai'));
} catch (error) {
  console.warn('Google Generative AI SDK could not be loaded. Voice transcription will be unavailable until dependencies are installed.');
}

const { optimizeRoutes } = require('./routeOptimization');
const { createReportService } = require('./reporting');
const {
  createAuthenticateRequest
} = require('./src/middleware/authenticate');

// JavaScript version of authorize function
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    if (!allowedRoles.length || allowedRoles.includes(req.user.role)) {
      return next();
    }

    return res.status(403).json({ error: 'You do not have access to this resource.' });
  };
}
const { createOrganizationQueries } = require('./src/dal/organizations');
const { createInvitationQueries } = require('./src/dal/invitations');
const createPasswordResetDal = require('./src/dal/passwordReset');
const { createAuthRouter, addPublicPasswordResetRoutes } = require('./src/routes/auth');

const {
  PORT,
  PATHS,
  JWT_SECRET,
  USING_FALLBACK_JWT,
  WORKER_ADDITIONAL_COLUMNS,
  VEHICLE_ADDITIONAL_COLUMNS,
  VEHICLE_ISSUES_SCHEMA_SQL,
  VEHICLE_ISSUES_SEED,
  VEHICLE_ISSUE_ALLOWED_STATUSES,
  VEHICLE_ISSUE_ALLOWED_SEVERITIES,
  SHIFT_POLICIES,
  GOOGLE_AI_API_KEY,
  GOOGLE_AI_TRANSCRIPTION_MODEL,
  GOOGLE_AI_ANALYSIS_MODEL,
  MAX_VOICE_MESSAGE_BYTES
} = require('./src/config');
const { createCorsMiddleware } = require('./src/middleware/cors');
const { createLoginRateLimiter } = require('./src/middleware/loginRateLimit');

if (USING_FALLBACK_JWT) {
  console.warn('Using fallback JWT secret for development. Set JWT_SECRET to override.');
}

const routeAssignmentOverrides = new Map();

const MIME_EXTENSION_MAP = {
  'audio/webm': 'webm',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/ogg': 'ogg',
  'audio/opus': 'ogg'
};

const DEFAULT_AUDIO_EXTENSION = 'webm';
const MAX_AUDIO_BYTES = Number.isFinite(MAX_VOICE_MESSAGE_BYTES)
  ? MAX_VOICE_MESSAGE_BYTES
  : 12 * 1024 * 1024;

let googleAIClient = null;

if (!GOOGLE_AI_API_KEY) {
  console.warn('GOOGLE_AI_API_KEY is not configured; voice transcription endpoints will reject requests until it is set.');
} else if (!GoogleGenerativeAI) {
  console.warn('Google Generative AI SDK is not available. Install "@google/generative-ai" in the API workspace to enable voice transcription.');
} else {
  googleAIClient = new GoogleGenerativeAI(GOOGLE_AI_API_KEY);
}

function resolveAudioFileExtension(mimeType) {
  if (!mimeType || typeof mimeType !== 'string') {
    return DEFAULT_AUDIO_EXTENSION;
  }
  const normalized = mimeType.toLowerCase();
  return MIME_EXTENSION_MAP[normalized] || DEFAULT_AUDIO_EXTENSION;
}

function sanitizeBase64Input(input) {
  if (typeof input !== 'string') {
    return '';
  }
  const trimmed = input.trim();
  if (trimmed.startsWith('data:')) {
    const commaIndex = trimmed.indexOf(',');
    if (commaIndex !== -1) {
      return trimmed.slice(commaIndex + 1).replace(/\s/g, '');
    }
  }
  return trimmed.replace(/\s/g, '');
}

function ensureDirectoryExists(targetPath) {
  if (!fs.existsSync(targetPath)) {
    fs.mkdirSync(targetPath, { recursive: true });
  }
}

function safeUnlink(filePath) {
  if (!filePath) {
    return;
  }
  try {
    fs.unlinkSync(filePath);
  } catch (error) {
    if (error && error.code !== 'ENOENT') {
      console.warn('Failed to remove file', filePath, error.message || error);
    }
  }
}

function parseJsonSafe(value) {
  if (!value) {
    return null;
  }
  if (typeof value !== 'string') {
    return value;
  }
  try {
    // Clean markdown code blocks (```json ... ``` or ``` ... ```)
    let cleaned = value.trim();
    cleaned = cleaned.replace(/^```(?:json)?\s*\n?/i, '');
    cleaned = cleaned.replace(/\n?```\s*$/i, '');
    cleaned = cleaned.trim();
    return JSON.parse(cleaned);
  } catch (error) {
    return { raw: value };
  }
}

function extractGenerativeText(response) {
  if (!response) {
    return '';
  }
  if (typeof response.text === 'function') {
    const text = response.text();
    return typeof text === 'string' ? text : '';
  }
  const candidates = Array.isArray(response.candidates) ? response.candidates : [];
  for (const candidate of candidates) {
    const parts = candidate?.content?.parts;
    if (!Array.isArray(parts)) {
      continue;
    }
    const textPart = parts.find((part) => typeof part.text === 'string');
    if (textPart?.text) {
      return textPart.text;
    }
  }
  return '';
}

function ensureGoogleAIReady() {
  if (!GOOGLE_AI_API_KEY) {
    throw new Error('GOOGLE_AI_API_KEY is not configured on the API server.');
  }
  if (!GoogleGenerativeAI) {
    throw new Error('Google Generative AI SDK is not installed. Run "npm install @google/generative-ai" in the API workspace.');
  }
  if (!googleAIClient) {
    googleAIClient = new GoogleGenerativeAI(GOOGLE_AI_API_KEY);
  }
  return googleAIClient;
}

async function transcribeAudioFile(filePath, mimeType) {
  const client = ensureGoogleAIReady();
  const model = client.getGenerativeModel({
    model: GOOGLE_AI_TRANSCRIPTION_MODEL || 'gemini-2.0-flash',
    generationConfig: {
      temperature: 0.2
    }
  });

  const audioBuffer = fs.readFileSync(filePath);
  const base64 = audioBuffer.toString('base64');
  const request = [
    {
      role: 'user',
      parts: [
        {
          inlineData: {
            mimeType: mimeType || 'audio/webm',
            data: base64
          }
        },
        {
          text: 'Bu ses kaydını Türkçeye doğru bir şekilde transkribe et. Yalnızca transkripsiyon metnini döndür.'
        }
      ]
    }
  ];

  const result = await model.generateContent(request);
  const response = await result.response;
  const text = extractGenerativeText(response).trim();
  return text;
}

async function analyzeVoiceTranscript({ transcript, departmentKey, departmentLabel }) {
  const client = ensureGoogleAIReady();
  const primaryModelName = GOOGLE_AI_ANALYSIS_MODEL || 'gemini-2.0-flash';
  const fallbackModelName = process.env.GOOGLE_AI_FALLBACK_MODEL || 'gemini-2.0-flash';

  const schema = {
    type: 'object',
    properties: {
      summary: { type: 'string' },
      priority: { type: 'string' },
      urgencyScore: { type: 'number' },
      recommendedActions: {
        type: 'array',
        items: { type: 'string' }
      },
      tags: {
        type: 'array',
        items: { type: 'string' }
      }
    },
    required: ['summary'],
    additionalProperties: true
  };

  const content = `Birim: ${departmentLabel || departmentKey || 'Belirtilmedi'}\nTalimat metni:\n${transcript || '(Boş içerik)'}\n\nAşağıdaki JSON şemasına uygun bir çıktı üret:\n${JSON.stringify(schema)}\n- summary alanı 1-2 cümlelik Türkçe özet olsun.\n- priority alanı: 'kritik', 'yüksek', 'orta' veya 'düşük'.\n- urgencyScore: 0-100 arası sayı.\n- recommendedActions: uygulanabilir maddeler listesi.\n- tags: 1-3 arası kısa etiket.`;

  const instruction = [
    'Aşağıdaki talimat metnini analiz et ve çıktıyı JSON formatında döndür.',
    'JSON şu alanları içersin:',
    JSON.stringify(schema, null, 2),
    'Sadece JSON döndür, açıklama ekleme.'
  ].join('\\n');

  const buildAnalysisRequest = () => ({
    contents: [
      {
        role: 'user',
        parts: [{ text: `${instruction}\n\nTalimat metni:\n${content}` }]
      }
    ],
    generationConfig: {
      temperature: 0.3
    },
  });

  const modelNames = [primaryModelName];
  if (fallbackModelName && fallbackModelName !== primaryModelName) {
    modelNames.push(fallbackModelName);
  }

  let response = null;
  let lastError = null;
  for (const modelName of modelNames) {
    try {
      const model = client.getGenerativeModel({ model: modelName });
      const result = await model.generateContent(buildAnalysisRequest());
      response = await result.response;
      break;
    } catch (error) {
      lastError = error;
      if (!/not (found|supported)/i.test(error?.message || '')) {
        throw error;
      }
    }
  }

  if (!response) {
    throw lastError || new Error('Google Gemini modeli erişilemedi.');
  }

  const text = extractGenerativeText(response);
  const parsed = parseJsonSafe(text);
  const summary = (parsed && typeof parsed === 'object' && parsed.summary)
    ? String(parsed.summary)
    : (transcript ? transcript.slice(0, 240) : '');

  return {
    summary: summary || 'Özet oluşturulamadı.',
    details: parsed
  };
}

async function interpretVoiceCommand({ transcript, role = 'admin' }) {
  const client = ensureGoogleAIReady();
  const primaryModelName = GOOGLE_AI_ANALYSIS_MODEL || 'gemini-2.0-flash';
  const fallbackModelName = process.env.GOOGLE_AI_TEXT_FALLBACK_MODEL || process.env.GOOGLE_AI_FALLBACK_MODEL || 'gemini-2.0-flash';

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      summary: { type: 'string' },
      priority: { type: 'string' },
      suggestedNavigation: { type: 'string' },
      recommendedActions: {
        type: 'array',
        items: { type: 'string' }
      }
    },
    required: ['summary'],
    additionalProperties: true
  };

  const instructions = [
    'Sen belediye operasyon platformuna sesli komutlarla yardımcı olan bir asistansın.',
    'Verilen komutu analiz ederek kısa bir başlık, özet, öncelik seviyesi ve uygulanabilir aksiyon maddeleri oluştur.',
    'Varsa kullanıcıyı yönlendirmek için suggestedNavigation alanına ilgili ekran veya özellik adını yaz.',
    'Çıktıyı JSON formatında döndür.'
  ].join('\\n');

  const prompt = `${instructions}\\n\\nKullanıcı rolü: ${role}\\nKomut: \"\"\"${transcript}\"\"\"`;

  const buildInterpretRequest = () => ({
    contents: [
      {
        role: 'user',
        parts: [{ text: `Sadece geçerli JSON döndür. Ekstra açıklama ekleme.

${prompt}

JSON şeması:
${JSON.stringify(schema, null, 2)}` }]
      }
    ],
    generationConfig: {
      temperature: 0.35
    },
  });

  const modelNames = [primaryModelName];
  if (fallbackModelName && fallbackModelName !== primaryModelName) {
    modelNames.push(fallbackModelName);
  }

  let response = null;
  let lastError = null;
  for (const modelName of modelNames) {
    try {
      const model = client.getGenerativeModel({ model: modelName });
      const result = await model.generateContent(buildInterpretRequest());
      response = await result.response;
      break;
    } catch (error) {
      lastError = error;
      if (!/not (found|supported)/i.test(error?.message || '')) {
        throw error;
      }
    }
  }

  if (!response) {
    throw lastError || new Error('Google Gemini modeli komutu yorumlayamadı.');
  }

  const text = extractGenerativeText(response);
  const parsed = parseJsonSafe(text) || {};

  const title = parsed?.title && typeof parsed.title === 'string' && parsed.title.trim()
    ? parsed.title.trim()
    : (parsed?.summary ? String(parsed.summary).slice(0, 60) : 'Komut analizi');

  const normalizedActions = Array.isArray(parsed?.recommendedActions)
    ? parsed.recommendedActions.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim())
    : [];

  return {
    title,
    summary: parsed?.summary ? String(parsed.summary) : transcript,
    priority: parsed?.priority ? String(parsed.priority) : 'belirsiz',
    suggestedNavigation: parsed?.suggestedNavigation ? String(parsed.suggestedNavigation) : null,
    recommendedActions: normalizedActions
  };
}

function mapVoiceMessageRow(row) {
  if (!row) {
    return null;
  }
  const analysis = parseJsonSafe(row.analysisJson);
  return {
    id: row.id,
    organizationId: row.organizationId,
    departmentKey: row.departmentKey,
    departmentLabel: row.departmentLabel,
    status: row.status,
    transcriptionText: row.transcriptionText,
    analysisSummary: row.analysisSummary,
    analysis,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt,
    processedAt: row.processedAt,
    assignedAt: row.assignedAt,
    acknowledgedAt: row.acknowledgedAt,
    audioMimeType: row.audioMimeType || null,
    hasAudio: Boolean(row.audioPath),
    submittedBy: row.submittedByUserId
      ? { id: row.submittedByUserId, username: row.submittedByUsername }
      : null,
    assignedTo: row.assignedToUserId
      ? { id: row.assignedToUserId, username: row.assignedToUsername }
      : null,
    acknowledgedBy: row.acknowledgedByUserId
      ? { id: row.acknowledgedByUserId, username: row.acknowledgedByUsername }
      : null
  };
}

function pruneRouteAssignments(result) {
  if (!result || !Array.isArray(result.routes)) {
    return;
  }
  const validRouteIds = new Set(result.routes.map((route) => route.id));
  Array.from(routeAssignmentOverrides.keys()).forEach((routeId) => {
    if (!validRouteIds.has(routeId)) {
      routeAssignmentOverrides.delete(routeId);
    }
  });
}

function extractRouteSettings(source = {}) {
  const settings = {};
  const vehicles = Number.parseInt(source.vehicles ?? source.vehicleCount, 10);
  if (Number.isFinite(vehicles) && vehicles > 0) {
    settings.vehicleCount = Math.max(1, Math.min(24, vehicles));
  }

  const maxStops = Number.parseInt(source.maxStops ?? source.maxStopsPerVehicle, 10);
  if (Number.isFinite(maxStops) && maxStops > 0) {
    settings.maxStopsPerVehicle = Math.max(1, Math.min(60, maxStops));
  }

  const maxDistanceRaw = Number.parseFloat(source.maxDistance ?? source.maxDistanceKm);
  if (Number.isFinite(maxDistanceRaw) && maxDistanceRaw > 0) {
    settings.maxDistanceKm = Number(maxDistanceRaw.toFixed(2));
  }

  const strategyValue = (source.strategy || source.routeStrategy || '').toString().trim();
  if (strategyValue) {
    settings.strategy = strategyValue;
  }

  return settings;
}


function timeToMinutes(value) {
  if (!value || typeof value !== 'string') {
    return null;
  }
  const parts = value.split(':');
  if (!parts.length) {
    return null;
  }
  const hours = Number.parseInt(parts[0], 10);
  const minutes = Number.parseInt(parts[1] ?? '0', 10);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) {
    return null;
  }
  return (hours * 60) + minutes;
}

function calculateShiftHours(startTime, endTime) {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);
  if (start == null || end == null) {
    return 8;
  }
  let diff = end - start;
  if (diff <= 0) {
    diff += 24 * 60;
  }
  const hours = diff / 60;
  // Keep values in a sensible band and one decimal for readability.
  return Number(Math.min(12, Math.max(4, hours)).toFixed(1));
}

const USERS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  password_hash VARCHAR(200) NOT NULL,
  role VARCHAR(30) NOT NULL,
  department_key TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at DATETIME,
  token_version INTEGER NOT NULL DEFAULT 0,
  password_changed_at DATETIME
);
`;

const USER_LOGIN_EVENTS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS user_login_events (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  event_type VARCHAR(20) NOT NULL,
  event_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ip_address VARCHAR(64),
  user_agent TEXT,
  success INTEGER NOT NULL DEFAULT 1,
  message TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_user_login_events_user_id ON user_login_events(user_id, event_at DESC);
`;

const PASSWORD_RESET_TOKENS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  token_hash VARCHAR(200) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  used_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires ON password_reset_tokens(token_hash, expires_at);
`;

function createInitialUserSeeds() {
  const adminUsername = (process.env.INITIAL_ADMIN_USERNAME || 'admin').trim();
  const supervisorUsername = (process.env.INITIAL_SUPERVISOR_USERNAME || 'supervisor').trim();
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD;
  const supervisorPassword = process.env.INITIAL_SUPERVISOR_PASSWORD;

  const seeds = [];
  const generatedCredentials = [];

  const ensureSeed = (username, role, providedPassword, envVarName) => {
    let password = providedPassword;
    let generated = false;

    if (!password) {
      password = crypto.randomBytes(18).toString('base64url');
      generated = true;
    } else if (password.length < 12) {
      throw new Error(`${envVarName} must be at least 12 characters long.`);
    }

    seeds.push({ username, password, role });
    if (generated) {
      generatedCredentials.push({ username, password, role });
    }
  };

  ensureSeed(adminUsername, 'admin', adminPassword, 'INITIAL_ADMIN_PASSWORD');
  ensureSeed(supervisorUsername, 'supervisor', supervisorPassword, 'INITIAL_SUPERVISOR_PASSWORD');

  return { seeds, generatedCredentials };
}

const {
  seeds: INITIAL_USER_SEEDS,
  generatedCredentials: GENERATED_USER_CREDENTIALS
} = createInitialUserSeeds();

const PENDING_SIGNUPS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS pending_signups (
  id TEXT PRIMARY KEY,
  organization_name TEXT NOT NULL,
  admin_email TEXT NOT NULL,
  admin_name TEXT NOT NULL,
  admin_phone TEXT,
  plan_slug TEXT NOT NULL,
  usage_notes TEXT,
  verification_token_hash TEXT NOT NULL,
  token_expires_at DATETIME NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_pending_signups_email_status
  ON pending_signups(admin_email, status);
`;

const ORGANIZATIONS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'trialing',
  plan_slug TEXT NOT NULL,
  trial_ends_at DATETIME,
  billing_customer_id TEXT,
  billing_subscription_id TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_organizations_billing_customer
  ON organizations(billing_customer_id);
`;

const ORGANIZATION_USERS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS organization_users (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  role TEXT NOT NULL,
  invited_by TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (invited_by) REFERENCES organization_users(id) ON DELETE SET NULL,
  UNIQUE (organization_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_organization_users_user_id ON organization_users(user_id);
`;

const INVITATIONS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS invitations (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at DATETIME NOT NULL,
  accepted_at DATETIME,
  created_by TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES organization_users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_invitations_unique_email
  ON invitations(organization_id, email);
`;

const TENANT_SETTINGS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS tenant_settings (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  UNIQUE (organization_id, key)
);
`;

const PROVISIONING_JOBS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS provisioning_jobs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  pending_signup_id TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (pending_signup_id) REFERENCES pending_signups(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_provisioning_jobs_org_status
  ON provisioning_jobs(organization_id, status);
`;

function execSchema(db, sql) {
  return new Promise((resolve, reject) => {
    db.exec(sql, (err) => {
      if (err) {
        return reject(err);
      }
      resolve();
    });
  });
}

async function ensureOnboardingTables(db) {
  await execSchema(db, PENDING_SIGNUPS_SCHEMA_SQL);
  await execSchema(db, ORGANIZATIONS_SCHEMA_SQL);
  await execSchema(db, ORGANIZATION_USERS_SCHEMA_SQL);
  await execSchema(db, INVITATIONS_SCHEMA_SQL);
  await execSchema(db, TENANT_SETTINGS_SCHEMA_SQL);
  await execSchema(db, PROVISIONING_JOBS_SCHEMA_SQL);
}

function addOrganizationColumnIfMissing(db, tableName) {
  return new Promise((resolve, reject) => {
    db.all(`PRAGMA table_info(${tableName})`, (err, columns) => {
      if (err) {
        return reject(err);
      }

      const existing = new Set(columns.map((column) => column.name));
      if (existing.has('organization_id')) {
        return resolve();
      }

      db.serialize(() => {
        db.run(
          `ALTER TABLE ${tableName} ADD COLUMN organization_id TEXT NOT NULL DEFAULT '${DEFAULT_ORGANIZATION_ID}'`,
          (alterErr) => {
            if (alterErr) {
              return reject(alterErr);
            }
            db.run(
              `UPDATE ${tableName} SET organization_id = '${DEFAULT_ORGANIZATION_ID}' WHERE organization_id IS NULL OR organization_id = ''`,
              (updateErr) => {
                if (updateErr) {
                  return reject(updateErr);
                }
                db.run(
                  `CREATE INDEX IF NOT EXISTS idx_${tableName}_organization_id ON ${tableName}(organization_id)`
                , (indexErr) => {
                  if (indexErr) {
                    return reject(indexErr);
                  }
                  resolve();
                });
              }
            );
          }
        );
      });
    });
  });
}

const DEFAULT_TRIAL_DAYS = 14;
const DEFAULT_INVITATION_DAYS = 7;
const DEFAULT_ORGANIZATION_ID = 'default-tenant';
const VOICE_MESSAGES_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS voice_messages (
  id INTEGER PRIMARY KEY,
  organization_id TEXT NOT NULL DEFAULT '${DEFAULT_ORGANIZATION_ID}',
  submitted_by_user_id INTEGER NOT NULL,
  assigned_to_user_id INTEGER,
  assigned_at DATETIME,
  acknowledged_at DATETIME,
  acknowledged_by_user_id INTEGER,
  department_key TEXT NOT NULL,
  department_label TEXT,
  audio_path TEXT NOT NULL,
  audio_mime_type TEXT,
  transcription_text TEXT,
  analysis_summary TEXT,
  analysis_json TEXT,
  status TEXT NOT NULL DEFAULT 'processing',
  error_message TEXT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at DATETIME,
  FOREIGN KEY (submitted_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (assigned_to_user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (acknowledged_by_user_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_voice_messages_org_created
  ON voice_messages(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_voice_messages_assigned
  ON voice_messages(assigned_to_user_id, status);
CREATE INDEX IF NOT EXISTS idx_voice_messages_department
  ON voice_messages(department_key, status);
`;

const VOICE_COMMANDS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS voice_commands (
  id INTEGER PRIMARY KEY,
  organization_id TEXT NOT NULL DEFAULT '${DEFAULT_ORGANIZATION_ID}',
  user_id INTEGER NOT NULL,
  transcript TEXT NOT NULL,
  title TEXT,
  summary TEXT,
  priority TEXT,
  suggested_navigation TEXT,
  recommended_actions TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  completed_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_voice_commands_org_created
  ON voice_commands(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_voice_commands_user_status
  ON voice_commands(user_id, status);
`;

const NOTIFICATIONS_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY,
  organization_id TEXT NOT NULL DEFAULT '${DEFAULT_ORGANIZATION_ID}',
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'info',
  priority TEXT,
  metadata_json TEXT,
  is_read INTEGER NOT NULL DEFAULT 0,
  read_at DATETIME,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_org_created
  ON notifications(organization_id, created_at DESC);
`;

const VOICE_MESSAGE_STATUSES = new Set(['processing', 'completed', 'failed', 'pending_assignment', 'acknowledged']);
const VOICE_COMMAND_STATUSES = new Set(['pending', 'completed', 'cancelled']);
const USER_ALLOWED_ROLES = new Set(['admin', 'supervisor', 'mayor']);
const PROVISIONING_JOB_STATUS = {
  queued: 'queued',
  processing: 'processing',
  completed: 'completed',
  failed: 'failed'
};

const { rateLimitLoginAttempts, resetLoginAttempts } = createLoginRateLimiter();

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

const normalizeEmail = (value) => value.toString().trim().toLowerCase();

function slugifyTenantName(value) {
  if (!value) {
    return '';
  }
  return value
    .toString()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

function isValidIsoDate(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return false;
  }
  const date = new Date(value);
  return !Number.isNaN(date.getTime());
}

function validateWorkerPayload(payload) {
  const errors = [];
  if (!payload || typeof payload !== 'object') {
    return ['Request body must be an object.'];
  }

  const required = ['name', 'position', 'email', 'phone', 'startDate', 'status'];
  required.forEach((field) => {
    if (typeof payload[field] !== 'string' || !payload[field].trim()) {
      errors.push(`${field} is required.`);
    }
  });

  if (payload.startDate && !isValidIsoDate(payload.startDate)) {
    errors.push('startDate must be a valid date string.');
  }

  if (payload.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
    errors.push('email must be a valid email address.');
  }

  if (payload.performance) {
    const { efficiency, reliability, rating } = payload.performance;
    ['efficiency', 'reliability'].forEach((key) => {
      const value = payload.performance[key];
      if (value != null && (typeof value !== 'number' || value < 0 || value > 120)) {
        errors.push(`performance.${key} must be a number between 0 and 120.`);
      }
    });
    if (rating != null && (typeof rating !== 'number' || rating < 0 || rating > 5)) {
      errors.push('performance.rating must be a number between 0 and 5.');
    }
  }

  if (payload.preferences?.maxHoursPerWeek != null) {
    const value = payload.preferences.maxHoursPerWeek;
    if (typeof value !== 'number' || value < 0 || value > 168) {
      errors.push('preferences.maxHoursPerWeek must be between 0 and 168.');
    }
  }

  return errors;
}

function validateVehicleIssuePayload(payload, { partial = false } = {}) {
  if (!payload || typeof payload !== 'object') {
    return { errors: ['Request body must be an object.'] };
  }

  const sanitized = {};
  const errors = [];

  if (!partial || payload.vehicleId !== undefined) {
    const vehicleId = Number(payload.vehicleId);
    if (!Number.isInteger(vehicleId) || vehicleId <= 0) {
      errors.push('vehicleId must be a positive integer.');
    } else {
      sanitized.vehicleId = vehicleId;
    }
  }

  if (!partial || payload.title !== undefined) {
    const title = typeof payload.title === 'string' ? payload.title.trim() : '';
    if (!title) {
      errors.push('title is required.');
    } else {
      sanitized.title = title.slice(0, 120);
    }
  }

  if (payload.description !== undefined) {
    const description = typeof payload.description === 'string' ? payload.description.trim() : '';
    sanitized.description = description || null;
  }

  if (payload.resolutionNotes !== undefined) {
    const notes = typeof payload.resolutionNotes === 'string' ? payload.resolutionNotes.trim() : '';
    sanitized.resolutionNotes = notes || null;
  }

  if (payload.reportedBy !== undefined) {
    const reporter = typeof payload.reportedBy === 'string' ? payload.reportedBy.trim() : '';
    sanitized.reportedBy = reporter || null;
  }

  if (!partial || payload.status !== undefined) {
    const status = typeof payload.status === 'string' ? payload.status.trim().toLowerCase() : '';
    if (status && VEHICLE_ISSUE_ALLOWED_STATUSES.has(status)) {
      sanitized.status = status;
    } else if (!status && !partial) {
      sanitized.status = 'open';
    } else if (status) {
      errors.push(`status must be one of: ${Array.from(VEHICLE_ISSUE_ALLOWED_STATUSES).join(', ')}.`);
    }
  }

  if (!partial || payload.severity !== undefined) {
    const severity = typeof payload.severity === 'string' ? payload.severity.trim().toLowerCase() : '';
    if (severity && VEHICLE_ISSUE_ALLOWED_SEVERITIES.has(severity)) {
      sanitized.severity = severity;
    } else if (!severity && !partial) {
      sanitized.severity = 'medium';
    } else if (severity) {
      errors.push(`severity must be one of: ${Array.from(VEHICLE_ISSUE_ALLOWED_SEVERITIES).join(', ')}.`);
    }
  }

  if (payload.resolvedAt !== undefined && payload.resolvedAt !== null) {
    if (!isValidIsoDate(payload.resolvedAt)) {
      errors.push('resolvedAt must be a valid date string when provided.');
    } else {
      sanitized.resolvedAt = payload.resolvedAt;
    }
  }

  return { errors, value: sanitized };
}

function seedVehicleIssuesIfEmpty(db, callback) {
  db.get('SELECT COUNT(*) AS count FROM vehicle_issues', (countErr, row) => {
    if (countErr) {
      return callback(countErr);
    }
    if (!row || row.count > 0) {
      return callback();
    }
    const stmt = db.prepare(`
      INSERT INTO vehicle_issues (vehicle_id, title, description, status, severity, reported_at, reported_by, resolution_notes, resolved_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    VEHICLE_ISSUES_SEED.forEach((issue) => {
      stmt.run(
        issue.vehicleId,
        issue.title,
        issue.description,
        issue.status,
        issue.severity,
        issue.reportedAt,
        issue.reportedBy,
        issue.resolutionNotes,
        issue.resolvedAt
      );
    });
    stmt.finalize(callback);
  });
}

function ensureVehicleIssuesTable(db) {
  return new Promise((resolve, reject) => {
    db.exec(VEHICLE_ISSUES_SCHEMA_SQL, (schemaErr) => {
      if (schemaErr) {
        return reject(schemaErr);
      }
      seedVehicleIssuesIfEmpty(db, (seedErr) => {
        if (seedErr) {
          return reject(seedErr);
        }
        resolve();
      });
    });
  });
}

function ensureVoiceMessagesTable(db) {
  return new Promise((resolve, reject) => {
    db.exec(VOICE_MESSAGES_SCHEMA_SQL, (schemaErr) => {
      if (schemaErr) {
        return reject(schemaErr);
      }
      resolve();
    });
  });
}

function ensureVoiceCommandsTable(db) {
  return new Promise((resolve, reject) => {
    db.exec(VOICE_COMMANDS_SCHEMA_SQL, (schemaErr) => {
      if (schemaErr) {
        return reject(schemaErr);
      }
      resolve();
    });
  });
}

function ensureNotificationsTable(db) {
  return new Promise((resolve, reject) => {
    db.exec(NOTIFICATIONS_SCHEMA_SQL, (schemaErr) => {
      if (schemaErr) {
        return reject(schemaErr);
      }
      resolve();
    });
  });
}

function ensureReportRunsTable(db) {
  return new Promise((resolve, reject) => {
    const createTableSql = `
      CREATE TABLE IF NOT EXISTS report_runs (
        id INTEGER PRIMARY KEY,
        organization_id TEXT NOT NULL DEFAULT '${DEFAULT_ORGANIZATION_ID}',
        generated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        period_start DATE NOT NULL,
        period_end DATE NOT NULL,
        csv_path TEXT,
        pdf_path TEXT,
        status TEXT NOT NULL DEFAULT 'generated',
        recipients TEXT,
        error TEXT,
        summary_json TEXT
      );
    `;
    const indexSql = `
      CREATE INDEX IF NOT EXISTS idx_report_runs_generated_at ON report_runs(generated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_report_runs_org_period ON report_runs(organization_id, period_start, period_end);
    `;

    const ensureIndexes = () => {
      db.exec(indexSql, (indexErr) => {
        if (indexErr) {
          return reject(indexErr);
        }
        resolve();
      });
    };

    db.serialize(() => {
      db.exec(createTableSql, (createErr) => {
        if (createErr) {
          return reject(createErr);
        }

        db.all("PRAGMA table_info(report_runs)", (infoErr, columns) => {
          if (infoErr) {
            return reject(infoErr);
          }

          const existingColumns = new Set((columns || []).map((column) => column.name));

          const proceed = () => ensureIndexes();

          if (!existingColumns.has('organization_id')) {
            db.run(
              `ALTER TABLE report_runs ADD COLUMN organization_id TEXT NOT NULL DEFAULT '${DEFAULT_ORGANIZATION_ID}'`,
              (alterErr) => {
                if (alterErr) {
                  return reject(alterErr);
                }
                proceed();
              }
            );
          } else {
            proceed();
          }
        });
      });
    });
  });
}

function seedUsersIfEmpty(db, callback) {
  db.get('SELECT COUNT(*) AS count FROM users', (countErr, row) => {
    if (countErr) {
      return callback(countErr);
    }
    if (!row || row.count > 0) {
      return callback();
    }
    const stmt = db.prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)');
    INITIAL_USER_SEEDS.forEach((user) => {
      const hash = bcrypt.hashSync(user.password, 10);
      stmt.run(user.username, hash, user.role);
    });
    stmt.finalize((finalizeErr) => {
      if (finalizeErr) {
        return callback(finalizeErr);
      }
      if (GENERATED_USER_CREDENTIALS.length) {
        console.log('Generated initial credentials (store them securely):');
        GENERATED_USER_CREDENTIALS.forEach((entry) => {
          console.log(`  - ${entry.role}: ${entry.username} / ${entry.password}`);
        });
      }
      callback();
    });
  });
}

function ensureUsersTable(db) {
  const addColumnIfMissing = async (existingColumns, columnName, alterSql) => {
    if (!existingColumns.has(columnName)) {
      await new Promise((resolve, reject) => {
        db.run(alterSql, (err) => (err ? reject(err) : resolve()));
      });
    }
  };

  return new Promise((resolve, reject) => {
    db.serialize(() => {
      db.exec(USERS_SCHEMA_SQL, (schemaErr) => {
        if (schemaErr) {
          return reject(schemaErr);
        }

        db.all("PRAGMA table_info(users)", async (infoErr, columns) => {
          if (infoErr) {
            return reject(infoErr);
          }

          const existing = new Set((columns || []).map((column) => column.name));

          try {
            await addColumnIfMissing(existing, 'created_at', 'ALTER TABLE users ADD COLUMN created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP');
            await addColumnIfMissing(existing, 'updated_at', 'ALTER TABLE users ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP');
            await addColumnIfMissing(existing, 'last_login_at', 'ALTER TABLE users ADD COLUMN last_login_at DATETIME');
            await addColumnIfMissing(existing, 'token_version', 'ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0');
            await addColumnIfMissing(existing, 'password_changed_at', 'ALTER TABLE users ADD COLUMN password_changed_at DATETIME');
            await addColumnIfMissing(existing, 'department_key', 'ALTER TABLE users ADD COLUMN department_key TEXT');
            await addColumnIfMissing(existing, 'full_name', 'ALTER TABLE users ADD COLUMN full_name VARCHAR(150)');
            await addColumnIfMissing(existing, 'email', 'ALTER TABLE users ADD COLUMN email VARCHAR(150)');
            await addColumnIfMissing(existing, 'phone', 'ALTER TABLE users ADD COLUMN phone VARCHAR(30)');
            await addColumnIfMissing(existing, 'avatar_url', 'ALTER TABLE users ADD COLUMN avatar_url TEXT');

            await new Promise((resolveLogin, rejectLogin) => {
              db.exec(USER_LOGIN_EVENTS_SCHEMA_SQL, (loginErr) => {
                if (loginErr) {
                  return rejectLogin(loginErr);
                }
                resolveLogin();
              });
            });

            seedUsersIfEmpty(db, (seedErr) => {
              if (seedErr) {
                return reject(seedErr);
              }
              resolve();
            });
          } catch (migrationErr) {
            reject(migrationErr);
          }
        });
      });
    });
  });
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function formatShiftPlanAsTable(plan) {
  if (!plan || !Array.isArray(plan.plan)) {
    return 'Plan verisi bulunamadı.';
  }

  const rows = plan.plan.map((entry) => {
    const regionName = entry.region?.name || 'Belirtilmedi';
    const shiftName = entry.shift?.name || 'Vardiya';
    const assigned = (entry.assigned || []).map((person) => {
      const role = person.role ? ` (${person.role})` : '';
      return `${person.name}${role}`;
    }).join(', ') || 'Atama yok';
    const confidence = `${entry.confidence != null ? entry.confidence : 0}%`;
    const notes = (entry.notes && entry.notes.length) ? entry.notes.join(' / ') : (entry.summaryText || '');
    return [regionName, shiftName, assigned, confidence, notes || ''];
  });

  const headers = ['Bölge', 'Vardiya', 'Atananlar', 'Güven', 'Notlar'];
  const widths = headers.map((header, colIndex) => {
    const contentWidths = rows.map((row) => (row[colIndex] || '').length);
    return Math.max(header.length, ...contentWidths, 4);
  });

  const makeDivider = () => `+${widths.map((width) => '-'.repeat(width + 2)).join('+')}+`;
  const formatRow = (columns) => `| ${columns.map((value, index) => {
    const cell = value || '';
    return cell.padEnd(widths[index], ' ');
  }).join(' | ')} |`;

  const divider = makeDivider();
  const tableLines = [
    divider,
    formatRow(headers),
    divider,
    ...rows.map(formatRow),
    divider
  ];

  const summaryLines = [
    `Toplam Vardiya: ${plan.summary?.totalShifts ?? 0}`,
    `Toplam Atama: ${plan.summary?.totalAssignments ?? 0}`,
    `Tam / Kısmi / Eksik: ${plan.summary?.fullyCovered ?? 0} / ${plan.summary?.partiallyCovered ?? 0} / ${plan.summary?.uncovered ?? 0}`,
    `Ortalama Güven: ${plan.summary?.averageConfidence ?? 0}%`,
    `Yorgunluk Uyarıları: ${plan.summary?.flaggedFatigue ?? 0}`
  ];

  const insightLines = Array.isArray(plan.insights) && plan.insights.length
    ? plan.insights.map((insight) => `- ${insight}`)
    : ['- İçgörü bulunamadı.'];

  return [
    `Vardiya Planı (${plan.date || 'Tarih belirtilmedi'})`,
    ''.padEnd(32, '='),
    '',
    ...summaryLines,
    '',
    ...tableLines,
    '',
    'İçgörüler:',
    ...insightLines,
    ''
  ].join('\n');
}

function toDayKey(dateInput) {
  if (!dateInput) {
    return new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
  }

  const normalized = typeof dateInput === 'string' && !dateInput.includes('T')
    ? `${dateInput}T00:00:00`
    : dateInput;
  const date = new Date(normalized);

  if (Number.isNaN(date.getTime())) {
    return 'monday';
  }

  return date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
}

function slugifyEmailLocalPart(name, fallback = 'personel') {
  if (!name) {
    return fallback;
  }
  const normalized = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, '.');

  return normalized.replace(/\.+/g, '.').replace(/^\.|\.$/g, '') || fallback;
}

function generateEmailForWorker(fullName, id) {
  const localPart = slugifyEmailLocalPart(fullName);
  const suffix = String(id).padStart(3, '0');
  return `${localPart}.${suffix}@erzurum-temizlik.local`;
}

function normalizePhoneNumber(raw) {
  if (!raw) {
    return 'Bilinmiyor';
  }

  const digits = String(raw).replace(/\D+/g, '');
  if (!digits) {
    return 'Bilinmiyor';
  }

  let normalized = digits;
  if (normalized.startsWith('90') && normalized.length > 10) {
    normalized = normalized.slice(2);
  }
  if (normalized.startsWith('0') && normalized.length > 10) {
    normalized = normalized.slice(1);
  }

  if (normalized.length === 10) {
    return `+90 ${normalized.slice(0, 3)} ${normalized.slice(3, 6)} ${normalized.slice(6)}`;
  }

  if (normalized.length === 11 && normalized.startsWith('5')) {
    return `+90 ${normalized.slice(0, 3)} ${normalized.slice(3, 6)} ${normalized.slice(6)}`;
  }

  if (normalized.length === 11 && normalized.startsWith('90')) {
    const trimmed = normalized.slice(2);
    if (trimmed.length === 9) {
      return `+90 ${trimmed.slice(0, 3)} ${trimmed.slice(3, 6)} ${trimmed.slice(6)}`;
    }
  }

  return normalized ? `+${normalized}` : 'Bilinmiyor';
}

function mapShiftNameToId(shiftName) {
  if (!shiftName) {
    return null;
  }

  const normalized = shiftName.toString().toLowerCase();
  if (normalized.includes('gündüz') || normalized.includes('gunduz')) {
    return 1;
  }
  if (normalized.includes('ara')) {
    return 2;
  }
  if (normalized.includes('gece')) {
    return 3;
  }

  return null;
}

function ensureWorkerAdditionalColumns(db) {
  return new Promise((resolve, reject) => {
    db.all('PRAGMA table_info(workers)', (err, columns) => {
      if (err) {
        return reject(err);
      }

      const existing = new Set((columns || []).map((column) => column.name));
      const pending = WORKER_ADDITIONAL_COLUMNS.filter(({ name }) => !existing.has(name));

      if (!pending.length) {
        return resolve();
      }

      let index = 0;
      const applyNext = () => {
        if (index >= pending.length) {
          resolve();
          return;
        }

        const { sql } = pending[index];
        index += 1;
        db.run(sql, (alterErr) => {
          if (alterErr && !/duplicate column/i.test(alterErr.message)) {
            reject(alterErr);
            return;
          }
          applyNext();
        });
      };

      applyNext();
    });
  });
}

function ensureVehicleAdditionalColumns(db) {
  return new Promise((resolve, reject) => {
    db.all('PRAGMA table_info(vehicles)', (err, columns) => {
      if (err) {
        return reject(err);
      }

      const existing = new Set((columns || []).map((column) => column.name));
      const pending = VEHICLE_ADDITIONAL_COLUMNS.filter(({ name }) => !existing.has(name));

      if (!pending.length) {
        return resolve();
      }

      let index = 0;
      const applyNext = () => {
        if (index >= pending.length) {
          resolve();
          return;
        }

        const { sql } = pending[index];
        index += 1;
        db.run(sql, (alterErr) => {
          if (alterErr && !/duplicate column/i.test(alterErr.message)) {
            reject(alterErr);
            return;
          }
          applyNext();
        });
      };

      applyNext();
    });
  });
}

function seedVehiclesFromJsonIfNeeded(db) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(PATHS.vehicleSeed)) {
      console.warn('Vehicle seed file missing, skipping vehicle import.');
      return resolve();
    }

    let records;
    try {
      records = JSON.parse(fs.readFileSync(PATHS.vehicleSeed, 'utf8'));
    } catch (error) {
      return reject(new Error(`Failed to read vehicle seed file: ${error.message}`));
    }

    if (!Array.isArray(records) || records.length === 0) {
      console.warn('Vehicle seed file is empty, skipping vehicle import.');
      return resolve();
    }

    ensureVehicleAdditionalColumns(db)
      .then(() => {
        db.get('SELECT COUNT(*) AS count FROM vehicles', (countErr, countRow) => {
          if (countErr) {
            return reject(countErr);
          }

          db.get('SELECT COUNT(*) AS mockCount FROM vehicles WHERE plate = ?', ['25 EZ 001'], (mockErr, mockRow) => {
            if (mockErr) {
              return reject(mockErr);
            }

            const total = countRow?.count ?? 0;
            const containsMock = (mockRow?.mockCount ?? 0) > 0;
            if (total > 0 && !containsMock) {
              return resolve();
            }

            db.serialize(() => {
              db.run('PRAGMA foreign_keys = ON');
              db.run('BEGIN');
              db.run('DELETE FROM vehicles');

              const stmt = db.prepare(`
                INSERT INTO vehicles (
                  id, plate, type, status,
                  brand, model, category, production_year,
                  usage_location, fuel_type,
                  last_task, last_known_latitude, last_known_longitude, notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              `);

              let encounteredError = null;

              records.forEach((record, index) => {
                const vehicleId = Number.isFinite(Number(record.id)) ? Number(record.id) : index + 1;
                const plate = record.plate || `Araç ${vehicleId}`;
                const type = record.category || record.model || 'Araç';
                const status = 'available';
                const brand = record.brand || null;
                const model = record.model || null;
                const category = record.category || null;
                const productionYear = record.year || null;
                const usageLocation = record.usageLocation || null;
                const fuelType = record.fuelType || null;

                stmt.run(
                  [
                    vehicleId,
                    plate,
                    type,
                    status,
                    brand,
                    model,
                    category,
                    productionYear,
                    usageLocation,
                    fuelType,
                    null,
                    null,
                    null,
                    null
                  ],
                  (runErr) => {
                    if (runErr && !encounteredError) {
                      encounteredError = runErr;
                    }
                  }
                );
              });

              stmt.finalize((finalizeErr) => {
                if (finalizeErr || encounteredError) {
                  const error = finalizeErr || encounteredError;
                  return db.run('ROLLBACK', () => reject(error));
                }

                db.run('COMMIT', (commitErr) => {
                  if (commitErr) {
                    return reject(commitErr);
                  }
                  console.log(`Seeded ${records.length} vehicles from vehicle_data.json.`);
                  resolve();
                });
              });
            });
          });
        });
      })
      .catch(reject);
  });
}

function seedWorkersFromJsonIfNeeded(db) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(PATHS.personnelSeed)) {
      console.warn('Personnel seed file missing, skipping worker import.');
      return resolve();
    }

    let records;
    try {
      records = JSON.parse(fs.readFileSync(PATHS.personnelSeed, 'utf8'));
    } catch (error) {
      return reject(new Error(`Failed to read personnel seed file: ${error.message}`));
    }

    if (!Array.isArray(records) || records.length === 0) {
      console.warn('Personnel seed file is empty, skipping worker import.');
      return resolve();
    }

    ensureWorkerAdditionalColumns(db)
      .then(() => {
        db.get('SELECT COUNT(*) AS count FROM workers', (countErr, countRow) => {
          if (countErr) {
            return reject(countErr);
          }

          db.get("SELECT COUNT(*) AS mockCount FROM workers WHERE name = ?", ['Mehmet Yılmaz'], (mockErr, mockRow) => {
            if (mockErr) {
              return reject(mockErr);
            }

            const total = countRow?.count ?? 0;
            const containsMock = (mockRow?.mockCount ?? 0) > 0;
            if (total > 0 && !containsMock) {
              return resolve();
            }

            db.serialize(() => {
              db.run('PRAGMA foreign_keys = ON');
              db.run('BEGIN');
              db.run('DELETE FROM workers');

              const stmt = db.prepare(`
                INSERT INTO workers (
                  id, name, position, email, phone, start_date, status,
                  shift_id, hours_worked_this_week, overtime_hours, last_work_date, notes,
                  national_id, education, reciprocal_shift, reciprocal_with,
                  shift_label, shift_preference, region_label, company,
                  operator_certificate, license_status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              `);

              let encounteredError = null;

              records.forEach((record) => {
                const email = generateEmailForWorker(record.fullName, record.id);
                const phone = normalizePhoneNumber(record.phone);
                const startDate = record.startDate || '2000-01-01';
                const shiftId = mapShiftNameToId(record.shift);
                const nationalId = record.nationalId || null;
                const education = record.education || null;
                const reciprocalShift = record.reciprocalShift || null;
                const reciprocalWith = record.reciprocalWith || null;
                const shiftLabel = record.shift || null;
                const shiftPreference = record.shiftPreference || null;
                const regionLabel = record.region || null;
                const company = record.company || null;
                const operatorCertificate = record.operatorCertificate || null;
                const licenseStatus = record.licenseStatus || null;

                stmt.run(
                  [
                    record.id,
                    record.fullName || `Personel ${record.id}`,
                    record.role || 'Personel',
                    email,
                    phone,
                    startDate,
                    'available',
                    shiftId,
                    0,
                    0,
                    null,
                    null,
                    nationalId,
                    education,
                    reciprocalShift,
                    reciprocalWith,
                    shiftLabel,
                    shiftPreference,
                    regionLabel,
                    company,
                    operatorCertificate,
                    licenseStatus
                  ],
                  (runErr) => {
                    if (runErr && !encounteredError) {
                      encounteredError = runErr;
                    }
                  }
                );
              });

              stmt.finalize((finalizeErr) => {
                if (finalizeErr || encounteredError) {
                  const error = finalizeErr || encounteredError;
                  return db.run('ROLLBACK', () => reject(error));
                }

                db.run('COMMIT', (commitErr) => {
                  if (commitErr) {
                    return reject(commitErr);
                  }
                  console.log(`Seeded ${records.length} workers from personnel_data.json.`);
                  resolve();
                });
              });
            });
          });
        });
      })
      .catch(reject);
  });
}

function ensureDatabase() {
  const databaseExists = fs.existsSync(PATHS.db);
  const db = new sqlite3.Database(PATHS.db);

  return new Promise((resolve, reject) => {
    db.serialize(() => {
      db.get("SELECT name FROM sqlite_master WHERE type='table' AND name='workers'", (err, row) => {
        if (err) {
          db.close();
          return reject(err);
        }

        const finalize = () => {
          if (!databaseExists) {
            console.log('Database file created. Schema already present.');
          }
          db.close();
          resolve();
        };

        const ensureRelatedTables = async () => {
          try {
            await addOrganizationColumnIfMissing(db, 'workers');
            await addOrganizationColumnIfMissing(db, 'vehicles');
            await addOrganizationColumnIfMissing(db, 'regions');
            await addOrganizationColumnIfMissing(db, 'region_shifts');
            await addOrganizationColumnIfMissing(db, 'ai_shift_plans');
            await ensureOnboardingTables(db);
            await seedVehiclesFromJsonIfNeeded(db);
            await ensureVehicleIssuesTable(db);
            await ensureUsersTable(db);
            await ensureVoiceMessagesTable(db);
            await ensureVoiceCommandsTable(db);
            await ensureNotificationsTable(db);
            await ensureReportRunsTable(db);
            await seedWorkersFromJsonIfNeeded(db);
            finalize();
          } catch (relatedErr) {
            db.close();
            reject(relatedErr);
          }
        };

        if (!row) {
          const schemaSql = fs.readFileSync(PATHS.schema, 'utf8');
          db.exec(schemaSql, (schemaErr) => {
            if (schemaErr) {
              db.close();
              return reject(schemaErr);
            }
            console.log('Database initialized from schema.');
            ensureRelatedTables();
          });
        } else {
          ensureRelatedTables();
        }
      });
    });
  });
}

function createDataAccessLayer() {
  const db = new sqlite3.Database(PATHS.db);

  const wrapAll = (sql, params = []) => new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        return reject(err);
      }
      resolve(rows);
    });
  });

  const wrapGet = (sql, params = []) => new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        return reject(err);
      }
      resolve(row);
    });
  });

  const run = (sql, params = []) => new Promise((resolve, reject) => {
    db.run(sql, params, function runCallback(err) {
      if (err) {
        return reject(err);
      }
      resolve(this);
    });
  });

  const runTransaction = async (fn) => {
    await run('BEGIN TRANSACTION');
    try {
      const result = await fn();
      await run('COMMIT');
      return result;
    } catch (error) {
      await run('ROLLBACK');
      throw error;
    }
  };

  const resolveOrganizationId = (organizationId) => organizationId || DEFAULT_ORGANIZATION_ID;

  const { getOrganizationById, listOrganizationsForUser } = createOrganizationQueries({
    wrapAll,
    wrapGet
  });
  const {
    listInvitations,
    createInvitation: createInvitationRecord,
    deleteInvitation,
    getInvitationByTokenHash
  } = createInvitationQueries({
    wrapAll,
    wrapGet,
    run,
    normalizeEmail,
    hashToken,
    randomUUID: () => crypto.randomUUID(),
    randomBytes: (size) => crypto.randomBytes(size),
    defaultExpirationDays: DEFAULT_INVITATION_DAYS
  });

  const reserveOrganizationSlug = async (name) => {
    const baseSlug = slugifyTenantName(name) || `tenant-${crypto.randomUUID().slice(0, 8)}`;
    let candidate = baseSlug;
    let attempt = 1;
    // loop until slug unique
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const existing = await wrapGet('SELECT 1 FROM organizations WHERE slug = ?', [candidate]);
      if (!existing) {
        return candidate;
      }
      attempt += 1;
      candidate = `${baseSlug}-${attempt}`;
    }
  };

  const getProvisioningJobBySignupId = async (signupId) =>
    wrapGet(
      `SELECT * FROM provisioning_jobs WHERE pending_signup_id = ? ORDER BY created_at DESC LIMIT 1`,
      [signupId]
    );

  const verifyPendingSignup = async ({ signupId, token }) => {
    if (!signupId || !token) {
      const error = new Error('signupId and token are required.');
      error.code = 'MISSING_PARAMETERS';
      throw error;
    }

    const signup = await getPendingSignupById(signupId);
    if (!signup) {
      const error = new Error('Signup not found.');
      error.code = 'SIGNUP_NOT_FOUND';
      throw error;
    }

    if (signup.status !== 'pending') {
      const error = new Error('Signup already processed.');
      error.code = 'SIGNUP_ALREADY_VERIFIED';
      throw error;
    }

    const expiresAt = new Date(signup.token_expires_at).getTime();
    if (Number.isFinite(expiresAt) && Date.now() > expiresAt) {
      const error = new Error('Verification token expired.');
      error.code = 'TOKEN_EXPIRED';
      throw error;
    }

    const hashed = hashToken(token);
    if (hashed !== signup.verification_token_hash) {
      const error = new Error('Verification token is invalid.');
      error.code = 'TOKEN_INVALID';
      throw error;
    }

    const now = new Date().toISOString();
    const trialEndsAt = new Date(Date.now() + DEFAULT_TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const organizationId = crypto.randomUUID();
    const slug = await reserveOrganizationSlug(signup.organization_name);
    const normalizedAdminEmail = normalizeEmail(signup.admin_email);
    const provisioningJobId = crypto.randomUUID();

    let initialUserDetails = null;

    await runTransaction(async () => {
      await run(
        `INSERT INTO organizations (
          id, slug, name, status, plan_slug, trial_ends_at, billing_customer_id, billing_subscription_id, created_at, updated_at
        ) VALUES (?, ?, ?, 'trialing', ?, ?, NULL, NULL, ?, ?)`,
        [organizationId, slug, signup.organization_name, signup.plan_slug, trialEndsAt, now, now]
      );

      const existingAdminUser = await getUserByUsername(normalizedAdminEmail);
      let adminUser = existingAdminUser;
      let temporaryPassword = null;

      if (!adminUser) {
        temporaryPassword = crypto.randomBytes(12).toString('base64url');
        adminUser = await createUserAccount({
          username: normalizedAdminEmail,
          password: temporaryPassword,
          role: 'admin'
        });
      } else if (adminUser.role !== 'admin') {
        adminUser = await updateUserAccount(adminUser.id, { role: 'admin' });
      }

      await upsertOrganizationUser({
        organizationId,
        userId: adminUser.id,
        role: 'admin'
      });

      initialUserDetails = {
        id: adminUser.id,
        username: adminUser.username,
        role: adminUser.role,
        wasCreated: !existingAdminUser,
        temporaryPassword
      };

      await run(
        `UPDATE pending_signups
           SET status = 'verified',
               verification_token_hash = NULL,
               updated_at = ?
         WHERE id = ?`,
        [now, signupId]
      );

      await run(
        `INSERT INTO provisioning_jobs (
          id, organization_id, pending_signup_id, status, attempts, last_error, created_at, updated_at
        ) VALUES (?, ?, ?, 'queued', 0, NULL, ?, ?)`,
        [provisioningJobId, organizationId, signupId, now, now]
      );
    });

    processProvisioningJob({ jobId: provisioningJobId, organizationId }).catch((error) => {
      console.error('[provisioning] failed to process job', error);
    });

    return {
      signup: {
        id: signup.id,
        organizationName: signup.organization_name,
        adminEmail: signup.admin_email,
        status: 'verified',
        planSlug: signup.plan_slug
      },
      organization: {
        id: organizationId,
        slug,
        name: signup.organization_name,
        planSlug: signup.plan_slug,
        status: 'trialing',
        trialEndsAt
      },
      provisioningJob: {
        id: provisioningJobId,
        status: 'queued'
      },
      initialUser: initialUserDetails
    };
  };

  const getPendingSignupByEmail = async (email, status = 'pending') =>
    wrapGet(
      `SELECT * FROM pending_signups WHERE admin_email = ? AND status = ? ORDER BY created_at DESC LIMIT 1`,
      [email, status]
    );

  const getPendingSignupById = async (id) =>
    wrapGet(`SELECT * FROM pending_signups WHERE id = ?`, [id]);

  const createPendingSignup = async ({
    organizationName,
    admin,
    planSlug,
    usage,
    tokenTtlMs = 48 * 60 * 60 * 1000
  }) => {
    const adminEmail = normalizeEmail(admin.email || '');

    const existing = await getPendingSignupByEmail(adminEmail, 'pending');
    if (existing) {
      const expiresAt = new Date(existing.token_expires_at).toISOString();
      const ageMs = Date.now() - new Date(existing.created_at).getTime();
      const waitMinutes = Math.max(1, Math.ceil((tokenTtlMs - ageMs) / (60 * 1000)));
      const error = new Error('Signup already pending for this email.');
      error.code = 'SIGNUP_PENDING';
      error.expiresAt = expiresAt;
      error.retryAfterMinutes = waitMinutes;
      throw error;
    }

    const id = crypto.randomUUID();
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const tokenExpiresAt = new Date(Date.now() + tokenTtlMs).toISOString();
    const usageNotes = usage ? JSON.stringify(usage) : null;

    await run(
      `INSERT INTO pending_signups (
        id,
        organization_name,
        admin_email,
        admin_name,
        admin_phone,
        plan_slug,
        usage_notes,
        verification_token_hash,
        token_expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        organizationName,
        adminEmail,
        admin.name,
        admin.phone || null,
        planSlug,
        usageNotes,
        tokenHash,
        tokenExpiresAt
      ]
    );

    return {
      id,
      verificationToken: rawToken,
      tokenExpiresAt
    };
  };
  const upsertOrganizationUser = async ({ organizationId, userId, role }) => {
    const existing = await wrapGet(
      'SELECT id, role FROM organization_users WHERE organization_id = ? AND user_id = ?',
      [organizationId, userId]
    );

    const now = new Date().toISOString();

    if (existing) {
      if (existing.role !== role) {
        await run(
          'UPDATE organization_users SET role = ?, updated_at = ? WHERE id = ?',
          [role, now, existing.id]
        );
      }
      return existing.id;
    }

    const id = crypto.randomUUID();
    await run(
      `INSERT INTO organization_users (id, organization_id, user_id, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)` ,
      [id, organizationId, userId, role, now, now]
    );
    return id;
  };

  const acceptInvitation = async ({ token, password }) => {
    if (!token || !password) {
      const error = new Error('token and password are required.');
      error.code = 'MISSING_PARAMETERS';
      throw error;
    }

    const hashed = hashToken(token);
    const invitation = await getInvitationByTokenHash(hashed);
    if (!invitation) {
      const error = new Error('Invitation token not found.');
      error.code = 'INVITATION_NOT_FOUND';
      throw error;
    }

    if (invitation.accepted_at) {
      const error = new Error('Invitation already accepted.');
      error.code = 'INVITATION_ALREADY_ACCEPTED';
      throw error;
    }

    const expiresAt = new Date(invitation.expires_at).getTime();
    if (Number.isFinite(expiresAt) && Date.now() > expiresAt) {
      const error = new Error('Invitation token expired.');
      error.code = 'INVITATION_EXPIRED';
      throw error;
    }

    const organization = await getOrganizationById(invitation.organization_id);
    if (!organization) {
      const error = new Error('Organization no longer exists.');
      error.code = 'ORGANIZATION_NOT_FOUND';
      throw error;
    }

    const normalizedEmail = normalizeEmail(invitation.email);
    let user = await getUserByUsername(normalizedEmail);

    if (!user) {
      user = await createUserAccount({
        username: normalizedEmail,
        password,
        role: invitation.role
      });
    } else {
      user = await updateUserAccount(user.id, { role: invitation.role, password });
    }

    await upsertOrganizationUser({ organizationId: organization.id, userId: user.id, role: invitation.role });

    const now = new Date().toISOString();
    await run(
      `UPDATE invitations
          SET accepted_at = ?,
              token_hash = NULL,
              updated_at = ?
        WHERE id = ?`,
      [now, now, invitation.id]
    );

    return {
      user,
      organization: {
        id: organization.id,
        slug: organization.slug,
        name: organization.name,
        status: organization.status,
        planSlug: organization.plan_slug,
        trialEndsAt: organization.trial_ends_at
      }
    };
  };

  const getOrganizationTrialInfo = async (organizationId) => {
    const organization = await getOrganizationById(organizationId);
    if (!organization) {
      const error = new Error('Organization not found.');
      error.code = 'ORGANIZATION_NOT_FOUND';
      throw error;
    }

    const trialEndsAt = organization.trial_ends_at;
    const now = Date.now();
    const endsAtMs = trialEndsAt ? new Date(trialEndsAt).getTime() : null;
    const daysRemaining = endsAtMs && endsAtMs > now
      ? Math.max(0, Math.ceil((endsAtMs - now) / (24 * 60 * 60 * 1000)))
      : 0;

    return {
      id: organization.id,
      name: organization.name,
      planSlug: organization.plan_slug,
      status: organization.status,
      trialEndsAt,
      daysRemaining
    };
  };

  const extendOrganizationTrial = async ({ organizationId, days }) => {
    if (!Number.isFinite(days) || days <= 0) {
      const error = new Error('Days must be a positive number.');
      error.code = 'INVALID_DAYS';
      throw error;
    }

    const organization = await getOrganizationById(organizationId);
    if (!organization) {
      const error = new Error('Organization not found.');
      error.code = 'ORGANIZATION_NOT_FOUND';
      throw error;
    }

    const now = new Date();
    const baseDate = organization.trial_ends_at
      ? new Date(organization.trial_ends_at)
      : now;

    if (Number.isNaN(baseDate.getTime())) {
      const error = new Error('Organization trial end date is invalid.');
      error.code = 'TRIAL_INVALID';
      throw error;
    }

    if (baseDate.getTime() < now.getTime()) {
      baseDate.setTime(now.getTime());
    }

    baseDate.setDate(baseDate.getDate() + Math.floor(days));
    const newTrialEndsAt = baseDate.toISOString();
    const updatedAt = now.toISOString();

    await run(
      'UPDATE organizations SET trial_ends_at = ?, updated_at = ? WHERE id = ?',
      [newTrialEndsAt, updatedAt, organizationId]
    );

    return getOrganizationTrialInfo(organizationId);
  };

  const updateProvisioningJobStatus = async ({ jobId, status, error = null }) => {
    await run(
      `UPDATE provisioning_jobs
          SET status = ?,
              last_error = ?,
              updated_at = ?
        WHERE id = ?`,
      [status, error ? JSON.stringify(error) : null, new Date().toISOString(), jobId]
    );
  };

  const insertTenantSetting = async ({ organizationId, key, value }) => {
    const serialized = typeof value === 'string' ? value : JSON.stringify(value);
    await run(
      `INSERT INTO tenant_settings (id, organization_id, key, value, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), organizationId, key, serialized, new Date().toISOString(), new Date().toISOString()]
    );
  };

  const seedTenantDefaults = async (organizationId) => {
    const defaults = [
      {
        key: 'regions',
        value: [
          { id: 'region-1', name: 'Merkez', priority: 'high' },
          { id: 'region-2', name: 'Yakutiye', priority: 'medium' },
          { id: 'region-3', name: 'Aziziye', priority: 'medium' }
        ]
      },
      {
        key: 'shift_policies',
        value: [
          { id: 'day', label: 'Gündüz', start: '08:00', end: '16:00', minTeams: 3 },
          { id: 'swing', label: 'Ara', start: '16:00', end: '00:00', minTeams: 1 },
          { id: 'night', label: 'Gece', start: '00:00', end: '08:00', minTeams: 1 }
        ]
      },
      {
        key: 'ai_planner_defaults',
        value: {
          preferenceBias: 0.6,
          fatigueThreshold: 0.8,
          maxConsecutiveNightShifts: 2
        }
      }
    ];

    for (const item of defaults) {
      await insertTenantSetting({ organizationId, key: item.key, value: item.value });
    }
  };

  const processProvisioningJob = async ({ jobId, organizationId }) => {
    try {
      await updateProvisioningJobStatus({ jobId, status: PROVISIONING_JOB_STATUS.processing });
      await seedTenantDefaults(organizationId);
      await updateProvisioningJobStatus({ jobId, status: PROVISIONING_JOB_STATUS.completed });
    } catch (error) {
      console.error('[provisioning] job failed', error);
      await updateProvisioningJobStatus({
        jobId,
        status: PROVISIONING_JOB_STATUS.failed,
        error: { message: error instanceof Error ? error.message : String(error) }
      });
    }
  };

  const mapWorkers = async (workers) => {
    if (workers.length === 0) {
      return [];
    }

    const ids = workers.map((w) => w.id);
    const placeholders = ids.map(() => '?').join(',');

    const [skills, availability, performance, preferences, contacts, regionPrefs, shiftPrefs] = await Promise.all([
      wrapAll(`SELECT worker_id, skill_code FROM worker_skills WHERE worker_id IN (${placeholders})`, ids),
      wrapAll(`SELECT worker_id, day_of_week, is_available, shift_slots FROM worker_availability WHERE worker_id IN (${placeholders})`, ids),
      wrapAll(`SELECT worker_id, efficiency, reliability, rating FROM worker_performance WHERE worker_id IN (${placeholders})`, ids),
      wrapAll(`SELECT worker_id, preferred_shifts, max_hours_per_week, notes FROM worker_preferences WHERE worker_id IN (${placeholders})`, ids),
      wrapAll(`SELECT worker_id, contact_name, contact_phone, relationship FROM worker_emergency_contacts WHERE worker_id IN (${placeholders})`, ids),
      wrapAll(`SELECT worker_id, region_id, preference_level FROM worker_region_preferences WHERE worker_id IN (${placeholders})`, ids),
      wrapAll(`SELECT wsp.worker_id, wsp.shift_id, wsp.preference_level, wsp.priority, wsp.notes, s.name AS shift_name
        FROM worker_shift_preferences wsp
        JOIN shifts s ON s.id = wsp.shift_id
        WHERE wsp.worker_id IN (${placeholders})`, ids)
    ]);

    const skillsByWorker = new Map();
    skills.forEach((row) => {
      if (!skillsByWorker.has(row.worker_id)) {
        skillsByWorker.set(row.worker_id, []);
      }
      skillsByWorker.get(row.worker_id).push(row.skill_code);
    });

    const availabilityByWorker = new Map();
    availability.forEach((row) => {
      if (!availabilityByWorker.has(row.worker_id)) {
        availabilityByWorker.set(row.worker_id, {});
      }
      availabilityByWorker.get(row.worker_id)[row.day_of_week] = {
        available: !!row.is_available,
        shifts: row.shift_slots ? row.shift_slots.split(',').map((slot) => Number(slot.trim())) : []
      };
    });

    const performanceByWorker = new Map();
    performance.forEach((row) => {
      performanceByWorker.set(row.worker_id, {
        efficiency: Number(row.efficiency),
        reliability: Number(row.reliability),
        rating: Number(row.rating)
      });
    });

    const shiftPrefsByWorker = new Map();
    shiftPrefs.forEach((row) => {
      if (!shiftPrefsByWorker.has(row.worker_id)) {
        shiftPrefsByWorker.set(row.worker_id, []);
      }
      shiftPrefsByWorker.get(row.worker_id).push({
        shiftId: row.shift_id,
        preferenceLevel: Number(row.preference_level),
        priority: Number(row.priority),
        notes: row.notes || null,
        shiftName: row.shift_name || null
      });
    });

    shiftPrefsByWorker.forEach((list, workerId) => {
      shiftPrefsByWorker.set(workerId, list.sort((a, b) => {
        if (b.priority !== a.priority) {
          return b.priority - a.priority;
        }
        return b.preferenceLevel - a.preferenceLevel;
      }));
    });

    const prefsByWorker = new Map();
    preferences.forEach((row) => {
      const preferredShifts = row.preferred_shifts
        ? row.preferred_shifts.split(',').map((id) => Number(id.trim())).filter((value) => !Number.isNaN(value))
        : [];
      prefsByWorker.set(row.worker_id, {
        preferredShifts,
        maxHoursPerWeek: row.max_hours_per_week,
        notes: row.notes || null,
        shiftPreferences: shiftPrefsByWorker.get(row.worker_id) || []
      });
    });

    const contactsByWorker = new Map();
    contacts.forEach((row) => {
      contactsByWorker.set(row.worker_id, {
        name: row.contact_name,
        phone: row.contact_phone,
        relation: row.relationship
      });
    });

    const regionPrefsByWorker = new Map();
    regionPrefs.forEach((row) => {
      if (!regionPrefsByWorker.has(row.worker_id)) {
        regionPrefsByWorker.set(row.worker_id, []);
      }
      regionPrefsByWorker.get(row.worker_id).push({
        regionId: row.region_id,
        preferenceLevel: Number(row.preference_level)
      });
    });

    return workers.map((worker) => {
      const structuredShiftPrefs = shiftPrefsByWorker.get(worker.id) || [];
      const preferenceEntry = prefsByWorker.get(worker.id) || null;
      const normalizedPreferences = preferenceEntry
        ? {
            ...preferenceEntry,
            shiftPreferences: preferenceEntry.shiftPreferences && preferenceEntry.shiftPreferences.length
              ? preferenceEntry.shiftPreferences
              : structuredShiftPrefs
          }
        : (structuredShiftPrefs.length
          ? {
              preferredShifts: [],
              maxHoursPerWeek: 40,
              notes: null,
              shiftPreferences: structuredShiftPrefs
            }
          : null);

      const normalizedWorker = {
        ...worker,
        homeRegionId: worker.homeRegionId != null ? Number(worker.homeRegionId) : null,
        fixedRegion: !!worker.fixedRegion,
        fixedShiftId: worker.fixedShiftId != null ? Number(worker.fixedShiftId) : null,
        shiftPreferenceWeight: Number(worker.shiftPreferenceWeight ?? 1),
        mobilityLevel: Number(worker.mobilityLevel ?? 2),
        unavailableRegions: worker.unavailableRegions
          ? worker.unavailableRegions.split(',').map((item) => Number(item.trim())).filter((value) => !Number.isNaN(value))
          : [],
        preferredRoles: worker.preferredRoles
          ? worker.preferredRoles.split(',').map((item) => item.trim()).filter(Boolean)
          : [],
        isBackup: !!worker.isBackup,
        lastRegionId: worker.lastRegionId != null ? Number(worker.lastRegionId) : null,
        consecutiveNightDuties: Number(worker.consecutiveNightDuties ?? 0),
        lastAssignedRegionId: worker.lastAssignedRegionId != null ? Number(worker.lastAssignedRegionId) : null,
        lastAssignedShiftId: worker.lastAssignedShiftId != null ? Number(worker.lastAssignedShiftId) : null,
        regionRotationIndex: Number(worker.regionRotationIndex ?? 0),
        regionRotationLocked: !!worker.regionRotationLocked,
        regionExperience: worker.regionExperience ? JSON.parse(worker.regionExperience) : {},
        nationalId: worker.nationalId || null,
        education: worker.education || null,
        reciprocalShift: worker.reciprocalShift || null,
        reciprocalWith: worker.reciprocalWith || null,
        shiftLabel: worker.shiftLabel || null,
        shiftPreference: worker.shiftPreference || null,
        regionLabel: worker.regionLabel || null,
        company: worker.company || null,
        operatorCertificate: worker.operatorCertificate || null,
        licenseStatus: worker.licenseStatus || null
      };

      const enrichedWorker = {
        ...normalizedWorker,
        performance: performanceByWorker.get(worker.id) || null,
        preferences: normalizedPreferences,
        skills: skillsByWorker.get(worker.id) || [],
        availability: availabilityByWorker.get(worker.id) || {},
        emergencyContact: contactsByWorker.get(worker.id) || null,
        regionPreferences: regionPrefsByWorker.get(worker.id) || []
      };

      return {
        ...enrichedWorker,
        aiInsights: generatePerformanceInsights(enrichedWorker)
      };
    });
  };

  const listWorkers = async ({ organizationId } = {}) => {
    const orgId = resolveOrganizationId(organizationId);
    const workers = await wrapAll(`
      SELECT id, name, position, email, phone, start_date AS startDate,
             status, shift_id AS shiftId, hours_worked_this_week AS hoursWorkedThisWeek,
             overtime_hours AS overtimeHours, last_work_date AS lastWorkDate, notes,
             national_id AS nationalId, education, reciprocal_shift AS reciprocalShift,
             reciprocal_with AS reciprocalWith, shift_label AS shiftLabel,
             shift_preference AS shiftPreference, region_label AS regionLabel,
             company, operator_certificate AS operatorCertificate,
             license_status AS licenseStatus,
             home_region_id AS homeRegionId, fixed_region AS fixedRegion,
             fixed_shift_id AS fixedShiftId, shift_preference_weight AS shiftPreferenceWeight,
             mobility_level AS mobilityLevel, unavailable_regions AS unavailableRegions,
             preferred_roles AS preferredRoles, is_backup AS isBackup,
             last_region_id AS lastRegionId, consecutive_night_duties AS consecutiveNightDuties,
             last_assigned_region_id AS lastAssignedRegionId, last_assigned_shift_id AS lastAssignedShiftId,
             region_rotation_index AS regionRotationIndex, region_rotation_locked AS regionRotationLocked,
             region_experience AS regionExperience,
             organization_id AS organizationId
      FROM workers
      WHERE organization_id = ?
      ORDER BY id ASC
    `, [orgId]);
    return mapWorkers(workers);
  };

  const getWorkerById = async (arg, organizationId) => {
    const resolvedArgs =
      typeof arg === 'object' && arg !== null
        ? { id: Number(arg.id), organizationId: arg.organizationId }
        : { id: Number(arg), organizationId };

    if (!Number.isFinite(resolvedArgs.id)) {
      return null;
    }

    const orgId = resolveOrganizationId(resolvedArgs.organizationId);

    const worker = await wrapGet(`
      SELECT id, name, position, email, phone, start_date AS startDate,
             status, shift_id AS shiftId, hours_worked_this_week AS hoursWorkedThisWeek,
             overtime_hours AS overtimeHours, last_work_date AS lastWorkDate, notes,
             national_id AS nationalId, education, reciprocal_shift AS reciprocalShift,
             reciprocal_with AS reciprocalWith, shift_label AS shiftLabel,
             shift_preference AS shiftPreference, region_label AS regionLabel,
             company, operator_certificate AS operatorCertificate,
             license_status AS licenseStatus,
             home_region_id AS homeRegionId, fixed_region AS fixedRegion,
             fixed_shift_id AS fixedShiftId, shift_preference_weight AS shiftPreferenceWeight,
             mobility_level AS mobilityLevel, unavailable_regions AS unavailableRegions,
             preferred_roles AS preferredRoles, is_backup AS isBackup,
             last_region_id AS lastRegionId, consecutive_night_duties AS consecutiveNightDuties,
             last_assigned_region_id AS lastAssignedRegionId, last_assigned_shift_id AS lastAssignedShiftId,
             region_rotation_index AS regionRotationIndex, region_rotation_locked AS regionRotationLocked,
             region_experience AS regionExperience,
             organization_id AS organizationId
      FROM workers WHERE id = ? AND organization_id = ?
    `, [resolvedArgs.id, orgId]);

    if (!worker) {
      return null;
    }

    const [skills, availability, performance, preferences, contact, regionPrefs] = await Promise.all([
      wrapAll('SELECT skill_code FROM worker_skills WHERE worker_id = ?', [worker.id]),
      wrapAll('SELECT day_of_week, is_available, shift_slots FROM worker_availability WHERE worker_id = ?', [worker.id]),
      wrapGet('SELECT efficiency, reliability, rating FROM worker_performance WHERE worker_id = ?', [worker.id]),
      wrapGet('SELECT preferred_shifts, max_hours_per_week, notes FROM worker_preferences WHERE worker_id = ?', [worker.id]),
      wrapGet('SELECT contact_name, contact_phone, relationship FROM worker_emergency_contacts WHERE worker_id = ?', [worker.id]),
      wrapAll('SELECT region_id, preference_level FROM worker_region_preferences WHERE worker_id = ?', [worker.id])
    ]);

    const availabilityMap = {};
    availability.forEach((row) => {
      availabilityMap[row.day_of_week] = {
        available: !!row.is_available,
        shifts: row.shift_slots ? row.shift_slots.split(',').map((slot) => Number(slot.trim())) : []
      };
    });

    const normalizedWorker = {
      ...worker,
      homeRegionId: worker.homeRegionId != null ? Number(worker.homeRegionId) : null,
      fixedRegion: !!worker.fixedRegion,
      fixedShiftId: worker.fixedShiftId != null ? Number(worker.fixedShiftId) : null,
      shiftPreferenceWeight: Number(worker.shiftPreferenceWeight ?? 1),
      mobilityLevel: Number(worker.mobilityLevel ?? 2),
      unavailableRegions: worker.unavailableRegions
        ? worker.unavailableRegions.split(',').map((item) => Number(item.trim())).filter((value) => !Number.isNaN(value))
        : [],
      preferredRoles: worker.preferredRoles
        ? worker.preferredRoles.split(',').map((item) => item.trim()).filter(Boolean)
        : [],
      isBackup: !!worker.isBackup,
      lastRegionId: worker.lastRegionId != null ? Number(worker.lastRegionId) : null,
      consecutiveNightDuties: Number(worker.consecutiveNightDuties ?? 0),
      lastAssignedRegionId: worker.lastAssignedRegionId != null ? Number(worker.lastAssignedRegionId) : null,
      lastAssignedShiftId: worker.lastAssignedShiftId != null ? Number(worker.lastAssignedShiftId) : null,
      regionRotationIndex: Number(worker.regionRotationIndex ?? 0),
      regionRotationLocked: !!worker.regionRotationLocked,
      regionExperience: worker.regionExperience ? JSON.parse(worker.regionExperience) : {},
      nationalId: worker.nationalId || null,
      education: worker.education || null,
      reciprocalShift: worker.reciprocalShift || null,
      reciprocalWith: worker.reciprocalWith || null,
      shiftLabel: worker.shiftLabel || null,
      shiftPreference: worker.shiftPreference || null,
      regionLabel: worker.regionLabel || null,
      company: worker.company || null,
      operatorCertificate: worker.operatorCertificate || null,
      licenseStatus: worker.licenseStatus || null
    };

    const enrichedWorker = {
      ...normalizedWorker,
      performance: performance ? {
        efficiency: Number(performance.efficiency),
        reliability: Number(performance.reliability),
        rating: Number(performance.rating)
      } : null,
      preferences: preferences ? {
        preferredShifts: preferences.preferred_shifts.split(',').map((p) => Number(p.trim())),
        maxHoursPerWeek: preferences.max_hours_per_week,
        notes: preferences.notes || null
      } : null,
      skills: skills.map((s) => s.skill_code),
      availability: availabilityMap,
      emergencyContact: contact ? {
        name: contact.contact_name,
        phone: contact.contact_phone,
        relation: contact.relationship
      } : null,
      regionPreferences: regionPrefs.map((row) => ({
        regionId: row.region_id,
        preferenceLevel: Number(row.preference_level)
      }))
    };

    return {
      ...enrichedWorker,
      aiInsights: generatePerformanceInsights(enrichedWorker)
    };
  };

  const upsertWorkerData = async (payload, existingId) => {
    const {
      name,
      position,
      email,
      phone,
      startDate,
      status,
      shiftId = null,
      hoursWorkedThisWeek = 0,
      overtimeHours = 0,
      lastWorkDate = null,
      notes = null,
      nationalId = null,
      education = null,
      reciprocalShift = null,
      reciprocalWith = null,
      shiftLabel = null,
      shiftPreference = null,
      regionLabel = null,
      company = null,
      operatorCertificate = null,
      licenseStatus = null,
      performance = {},
      preferences = {},
      skills = [],
      availability = {},
      emergencyContact = null,
      homeRegionId = null,
      fixedRegion = false,
      fixedShiftId = null,
      shiftPreferenceWeight = 1,
      mobilityLevel = 2,
      unavailableRegions = [],
      preferredRoles = [],
      isBackup = false,
      consecutiveNightDuties = 0,
      regionRotationLocked = false,
      regionRotationIndex = 0,
      regionExperience = null,
      regionPreferences = []
    } = payload;

    if (!name || !position || !email || !phone || !startDate || !status) {
      throw new Error('Missing required worker fields.');
    }

    const rawPreferredShifts = preferences.preferredShifts || [];
    const shiftPreferences = Array.isArray(preferences.shiftPreferences) ? preferences.shiftPreferences : [];

    const preferredShifts = Array.isArray(rawPreferredShifts)
      ? rawPreferredShifts.map((value) => Number(value)).filter((value) => Number.isInteger(value))
      : typeof rawPreferredShifts === 'string'
        ? rawPreferredShifts.split(',').map((value) => Number(value.trim())).filter((value) => Number.isInteger(value))
        : [];

    const normalizedShiftPreferences = shiftPreferences
      .map((pref) => ({
        shiftId: Number(pref.shiftId),
        preferenceLevel: Number(pref.preferenceLevel ?? pref.level ?? 3),
        priority: Number(pref.priority ?? 1),
        notes: pref.notes || null
      }))
      .filter((pref) => Number.isInteger(pref.shiftId));

    if (shiftId !== null) {
      const shiftExists = await wrapGet('SELECT id FROM shifts WHERE id = ?', [shiftId]);
      if (!shiftExists) {
        throw new Error('Shift template not found for provided shiftId.');
      }
    }

    const normalizedHomeRegionId = Number.isInteger(Number(homeRegionId)) ? Number(homeRegionId) : null;
    const normalizedFixedRegion = fixedRegion ? 1 : 0;
    const normalizedFixedShiftId = Number.isInteger(Number(fixedShiftId)) ? Number(fixedShiftId) : null;
    const parsedShiftPreferenceWeight = Number(shiftPreferenceWeight);
    const normalizedShiftPreferenceWeight = Number.isFinite(parsedShiftPreferenceWeight)
      ? clamp(parsedShiftPreferenceWeight, 0, 5)
      : 1;
    const parsedMobilityLevel = Number(mobilityLevel);
    const normalizedMobilityLevel = Number.isFinite(parsedMobilityLevel)
      ? clamp(parsedMobilityLevel, 0, 5)
      : 2;
    const normalizedUnavailableRegions = Array.isArray(unavailableRegions)
      ? unavailableRegions
          .map((value) => Number(value))
          .filter((value) => Number.isInteger(value))
          .join(',')
      : typeof unavailableRegions === 'string'
        ? unavailableRegions
            .split(',')
            .map((value) => Number(value.trim()))
            .filter((value) => Number.isInteger(value))
            .join(',')
        : null;
    const normalizedPreferredRoles = Array.isArray(preferredRoles)
      ? preferredRoles.map((role) => role.trim()).filter(Boolean).join(',')
      : typeof preferredRoles === 'string'
        ? preferredRoles.split(',').map((role) => role.trim()).filter(Boolean).join(',')
        : null;
    const normalizedIsBackup = isBackup ? 1 : 0;
    const normalizedConsecutiveNights = Math.max(0, Number(consecutiveNightDuties) || 0);
    const normalizedRotationLocked = regionRotationLocked ? 1 : 0;
    const normalizedRotationIndex = Math.max(0, Number(regionRotationIndex) || 0);
    const normalizedRegionExperience = regionExperience && typeof regionExperience === 'object' && Object.keys(regionExperience).length
      ? JSON.stringify(regionExperience)
      : null;
    const normalizedRegionPreferences = Array.isArray(regionPreferences)
      ? regionPreferences
          .map((pref) => ({
            regionId: Number(pref.regionId ?? pref.id ?? pref.region_id),
            preferenceLevel: Number(pref.preferenceLevel ?? pref.level ?? pref.preference_level ?? 0)
          }))
          .filter((pref) => Number.isInteger(pref.regionId) && pref.preferenceLevel > 0)
      : [];

    const organizationScopedId = resolveOrganizationId(organizationId);

    if (existingId) {
      const existingWorker = await wrapGet(
        'SELECT id FROM workers WHERE id = ? AND organization_id = ?',
        [existingId, organizationScopedId]
      );
      if (!existingWorker) {
        const error = new Error('Worker not found for this organization.');
        error.code = 'WORKER_NOT_FOUND';
        throw error;
      }
    }

    const workerId = existingId || (await run(
      `INSERT INTO workers (organization_id, name, position, email, phone, start_date, status, shift_id,
        hours_worked_this_week, overtime_hours, last_work_date, notes,
        national_id, education, reciprocal_shift, reciprocal_with,
        shift_label, shift_preference, region_label, company,
        operator_certificate, license_status,
        home_region_id, fixed_region, fixed_shift_id, shift_preference_weight,
        mobility_level, unavailable_regions, preferred_roles, is_backup,
        consecutive_night_duties, region_rotation_locked, region_rotation_index, region_experience)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [organizationScopedId, name, position, email, phone, startDate, status, shiftId,
        hoursWorkedThisWeek, overtimeHours, lastWorkDate, notes,
        nationalId, education, reciprocalShift, reciprocalWith,
        shiftLabel, shiftPreference, regionLabel, company,
        operatorCertificate, licenseStatus,
        normalizedHomeRegionId, normalizedFixedRegion, normalizedFixedShiftId, normalizedShiftPreferenceWeight,
        normalizedMobilityLevel, normalizedUnavailableRegions, normalizedPreferredRoles, normalizedIsBackup,
        normalizedConsecutiveNights, normalizedRotationLocked, normalizedRotationIndex, normalizedRegionExperience]
    )).lastID;

    if (existingId) {
      await run(
        `UPDATE workers SET name = ?, position = ?, email = ?, phone = ?, start_date = ?,
         status = ?, shift_id = ?, hours_worked_this_week = ?, overtime_hours = ?,
         last_work_date = ?, notes = ?, national_id = ?, education = ?,
         reciprocal_shift = ?, reciprocal_with = ?, shift_label = ?, shift_preference = ?,
         region_label = ?, company = ?, operator_certificate = ?, license_status = ?,
         home_region_id = ?, fixed_region = ?, fixed_shift_id = ?, shift_preference_weight = ?, mobility_level = ?,
         unavailable_regions = ?, preferred_roles = ?, is_backup = ?,
         consecutive_night_duties = ?, region_rotation_locked = ?, region_rotation_index = ?,
         region_experience = ? WHERE id = ? AND organization_id = ?`,
        [name, position, email, phone, startDate, status, shiftId,
          hoursWorkedThisWeek, overtimeHours, lastWorkDate, notes,
          nationalId, education, reciprocalShift, reciprocalWith,
          shiftLabel, shiftPreference, regionLabel, company,
          operatorCertificate, licenseStatus,
          normalizedHomeRegionId, normalizedFixedRegion, normalizedFixedShiftId, normalizedShiftPreferenceWeight,
          normalizedMobilityLevel, normalizedUnavailableRegions, normalizedPreferredRoles, normalizedIsBackup,
          normalizedConsecutiveNights, normalizedRotationLocked, normalizedRotationIndex, normalizedRegionExperience,
          workerId, organizationScopedId]
      );
    }

    await run('DELETE FROM worker_performance WHERE worker_id = ?', [workerId]);
    await run(
      'INSERT INTO worker_performance (worker_id, efficiency, reliability, rating) VALUES (?, ?, ?, ?)',
      [workerId, performance.efficiency ?? 0, performance.reliability ?? 0, performance.rating ?? 0]
    );

    await run('DELETE FROM worker_preferences WHERE worker_id = ?', [workerId]);
    await run(
      'INSERT INTO worker_preferences (worker_id, preferred_shifts, max_hours_per_week, notes) VALUES (?, ?, ?, ?)',
      [workerId, preferredShifts.join(','), preferences.maxHoursPerWeek ?? 40, preferences.notes || null]
    );

    await run('DELETE FROM worker_shift_preferences WHERE worker_id = ?', [workerId]);
    for (const pref of normalizedShiftPreferences) {
      const level = clamp(pref.preferenceLevel || 3, 1, 5);
      const priority = clamp(pref.priority || 1, 1, 5);
      await run(
        'INSERT INTO worker_shift_preferences (worker_id, shift_id, preference_level, priority, notes) VALUES (?, ?, ?, ?, ?)',
        [workerId, pref.shiftId, level, priority, pref.notes]
      );
    }

    await run('DELETE FROM worker_skills WHERE worker_id = ?', [workerId]);
    for (const skill of skills) {
      await run('INSERT INTO worker_skills (worker_id, skill_code) VALUES (?, ?)', [workerId, skill]);
    }

    await run('DELETE FROM worker_availability WHERE worker_id = ?', [workerId]);
    for (const [day, info] of Object.entries(availability)) {
      const isAvailable = info && info.available ? 1 : 0;
      const shifts = info && Array.isArray(info.shifts) ? info.shifts.join(',') : null;
      await run(
        'INSERT INTO worker_availability (worker_id, day_of_week, is_available, shift_slots) VALUES (?, ?, ?, ?)',
        [workerId, day, isAvailable, shifts || null]
      );
    }

    await run('DELETE FROM worker_region_preferences WHERE worker_id = ?', [workerId]);
    for (const pref of normalizedRegionPreferences) {
      const level = clamp(pref.preferenceLevel, 1, 5);
      await run(
        'INSERT INTO worker_region_preferences (worker_id, region_id, preference_level) VALUES (?, ?, ?)',
        [workerId, pref.regionId, level]
      );
    }

    await run('DELETE FROM worker_emergency_contacts WHERE worker_id = ?', [workerId]);
    if (emergencyContact) {
      await run(
        'INSERT INTO worker_emergency_contacts (worker_id, contact_name, contact_phone, relationship) VALUES (?, ?, ?, ?)',
        [workerId, emergencyContact.name, emergencyContact.phone, emergencyContact.relation]
      );
    }

    return workerId;
  };

  const deleteWorker = async (id, organizationId = DEFAULT_ORGANIZATION_ID) => {
    const orgId = resolveOrganizationId(organizationId);
    const existing = await wrapGet('SELECT id FROM workers WHERE id = ? AND organization_id = ?', [id, orgId]);
    if (!existing) {
      const error = new Error('Worker not found.');
      error.code = 'WORKER_NOT_FOUND';
      throw error;
    }

    await run('DELETE FROM worker_skills WHERE worker_id = ?', [id]);
    await run('DELETE FROM worker_availability WHERE worker_id = ?', [id]);
    await run('DELETE FROM worker_performance WHERE worker_id = ?', [id]);
    await run('DELETE FROM worker_preferences WHERE worker_id = ?', [id]);
    await run('DELETE FROM worker_emergency_contacts WHERE worker_id = ?', [id]);
    await run('DELETE FROM worker_shift_preferences WHERE worker_id = ?', [id]);
    await run('DELETE FROM worker_region_preferences WHERE worker_id = ?', [id]);
    await run('DELETE FROM shift_worker_assignments WHERE worker_id = ?', [id]);
    await run('DELETE FROM workers WHERE id = ? AND organization_id = ?', [id, orgId]);
  };

  const saveAIPlan = async ({ date, generatedAt, options = {}, summary = {}, plan = [], organizationId = DEFAULT_ORGANIZATION_ID }) => {
    if (!date) {
      throw new Error('Plan date is required to save AI plan.');
    }

    const orgId = resolveOrganizationId(organizationId);

    return runTransaction(async () => {
      await run(
        'DELETE FROM ai_shift_plan_assignments WHERE plan_entry_id IN (SELECT id FROM ai_shift_plan_entries WHERE plan_id IN (SELECT id FROM ai_shift_plans WHERE plan_date = ? AND organization_id = ?))',
        [date, orgId]
      );
      await run(
        'DELETE FROM ai_shift_plan_entries WHERE plan_id IN (SELECT id FROM ai_shift_plans WHERE plan_date = ? AND organization_id = ?)',
        [date, orgId]
      );
      await run('DELETE FROM ai_shift_plans WHERE plan_date = ? AND organization_id = ?', [date, orgId]);

      const planResult = await run(
        'INSERT INTO ai_shift_plans (organization_id, plan_date, generated_at, options_json, summary_json) VALUES (?, ?, ?, ?, ?)',
        [orgId, date, generatedAt || new Date().toISOString(), JSON.stringify(options || {}), JSON.stringify(summary || {})]
      );
      const planId = planResult.lastID;

      for (const entry of plan) {
        const requirements = Array.isArray(entry.requirements) ? entry.requirements : [];
        const alternates = Array.isArray(entry.alternates) ? entry.alternates : [];
        const entryResult = await run(
          `INSERT INTO ai_shift_plan_entries (
            plan_id, shift_id, region_id, region_shift_id, coverage_status, confidence, notes,
            summary_text, policy_meta, requirements_json, alternates_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)` ,
          [
            planId,
            entry.shift?.id || null,
            entry.region?.id || null,
            entry.regionShiftId || null,
            entry.coverageStatus || null,
            entry.confidence ?? null,
            Array.isArray(entry.notes) ? entry.notes.join('\n') : (entry.notes || null),
            entry.summaryText || null,
            entry.policyMeta ? JSON.stringify(entry.policyMeta) : null,
            JSON.stringify(requirements),
            JSON.stringify(alternates)
          ]
        );
        const planEntryId = entryResult.lastID;

        for (const assignment of entry.assigned || []) {
          await run(
            `INSERT INTO ai_shift_plan_assignments (
              plan_entry_id, worker_id, role, score, confidence, flags_json, reasons_json, remaining_hours, max_hours
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)` ,
            [
              planEntryId,
              assignment.workerId,
              assignment.role || null,
              assignment.score ?? null,
              assignment.confidence ?? null,
              JSON.stringify(assignment.flags || []),
              JSON.stringify(assignment.reasons || []),
              assignment.remainingHours ?? null,
              assignment.maxHours ?? null
            ]
          );

          await run(
            `UPDATE workers SET
              last_work_date = ?,
              last_assigned_shift_id = ?,
              last_assigned_region_id = ?,
              last_region_id = ?,
              shift_id = ?
            WHERE id = ?`,
            [
              date,
              entry.shift?.id || null,
              entry.region?.id || null,
              entry.region?.id || null,
              entry.shift?.id || null,
              assignment.workerId
            ]
          );
        }
      }
    });
  };

  const getAIPlanByDate = async (planDate, organizationId = DEFAULT_ORGANIZATION_ID) => {
    if (!planDate) {
      return null;
    }

    const orgId = resolveOrganizationId(organizationId);

    const planRow = await wrapGet(
      'SELECT id, plan_date AS planDate, generated_at AS generatedAt, options_json AS optionsJson, summary_json AS summaryJson FROM ai_shift_plans WHERE plan_date = ? AND organization_id = ?',
      [planDate, orgId]
    );

    if (!planRow) {
      return null;
    }

    const entryRows = await wrapAll(
      `SELECT e.id,
              e.shift_id AS shiftId,
              e.region_id AS regionId,
              e.region_shift_id AS regionShiftId,
              e.coverage_status AS coverageStatus,
              e.confidence,
              e.notes,
              e.summary_text AS summaryText,
              e.policy_meta AS policyMeta,
              e.requirements_json AS requirementsJson,
              e.alternates_json AS alternatesJson,
              r.name AS regionName,
              r.description AS regionDescription,
              s.name AS shiftName,
              s.start_time AS shiftStart,
              s.end_time AS shiftEnd,
              s.description AS shiftDescription
       FROM ai_shift_plan_entries e
       LEFT JOIN regions r ON r.id = e.region_id
       LEFT JOIN shifts s ON s.id = e.shift_id
       WHERE e.plan_id = ?
       ORDER BY e.id ASC`,
      [planRow.id]
    );

    const entryIds = entryRows.map((row) => row.id);
    let assignmentRows = [];
    if (entryIds.length) {
      const placeholders = entryIds.map(() => '?').join(',');
      assignmentRows = await wrapAll(
        `SELECT a.plan_entry_id AS planEntryId,
                a.worker_id AS workerId,
                a.role,
                a.score,
                a.confidence,
                a.flags_json AS flagsJson,
                a.reasons_json AS reasonsJson,
                a.remaining_hours AS remainingHours,
                a.max_hours AS maxHours,
                w.name AS workerName,
                w.position AS workerPosition,
                w.status AS workerStatus,
                w.home_region_id AS homeRegionId
         FROM ai_shift_plan_assignments a
         JOIN workers w ON w.id = a.worker_id
         WHERE a.plan_entry_id IN (${placeholders})
         ORDER BY a.id ASC`,
        entryIds
      );
    }

    const assignmentsByEntry = new Map();
    assignmentRows.forEach((row) => {
      if (!assignmentsByEntry.has(row.planEntryId)) {
        assignmentsByEntry.set(row.planEntryId, []);
      }
      assignmentsByEntry.get(row.planEntryId).push({
        workerId: row.workerId,
        name: row.workerName,
        position: row.workerPosition,
        status: row.workerStatus,
        homeRegionId: row.homeRegionId != null ? Number(row.homeRegionId) : null,
        role: row.role || null,
        score: row.score ?? null,
        confidence: row.confidence ?? null,
        flags: row.flagsJson ? JSON.parse(row.flagsJson) : [],
        reasons: row.reasonsJson ? JSON.parse(row.reasonsJson) : [],
        remainingHours: row.remainingHours ?? null,
        maxHours: row.maxHours ?? null
      });
    });

    const plan = entryRows.map((row) => ({
      region: row.regionId ? {
        id: row.regionId,
        name: row.regionName || 'Genel Bölge',
        description: row.regionDescription || null
      } : null,
      shift: row.shiftId ? {
        id: row.shiftId,
        name: row.shiftName || `Shift ${row.shiftId}`,
        startTime: row.shiftStart,
        endTime: row.shiftEnd,
        description: row.shiftDescription || null
      } : null,
      regionShiftId: row.regionShiftId || null,
      coverageStatus: row.coverageStatus || null,
      confidence: row.confidence ?? null,
      assigned: assignmentsByEntry.get(row.id) || [],
      alternates: row.alternatesJson ? JSON.parse(row.alternatesJson) : [],
      notes: row.notes ? row.notes.split('\n').filter(Boolean) : [],
      summaryText: row.summaryText || null,
      requirements: row.requirementsJson ? JSON.parse(row.requirementsJson) : [],
      policyMeta: row.policyMeta ? JSON.parse(row.policyMeta) : null
    }));

    return {
      date: planRow.planDate,
      generatedAt: planRow.generatedAt,
      options: planRow.optionsJson ? JSON.parse(planRow.optionsJson) : {},
      summary: planRow.summaryJson ? JSON.parse(planRow.summaryJson) : {},
      plan,
      persisted: true
    };
  };

  const mapShiftInstances = async (rows) => {
    if (!rows.length) {
      return [];
    }

    const instanceIds = rows.map((row) => row.id);
    const placeholders = instanceIds.map(() => '?').join(',');

    const [workerRows, vehicleRows] = await Promise.all([
      wrapAll(`
        SELECT swa.shift_instance_id AS shiftInstanceId,
               swa.id,
               swa.role,
               swa.assigned_hours AS assignedHours,
               w.id AS workerId,
               w.name AS workerName,
               w.position AS workerPosition,
               w.status AS workerStatus
        FROM shift_worker_assignments swa
        JOIN workers w ON w.id = swa.worker_id
        WHERE swa.shift_instance_id IN (${placeholders})
      `, instanceIds),
      wrapAll(`
        SELECT sva.shift_instance_id AS shiftInstanceId,
               sva.id,
               sva.status AS vehicleAssignmentStatus,
               v.id AS vehicleId,
               v.plate,
               v.type,
               v.status AS vehicleStatus,
               v.last_task AS lastTask
        FROM shift_vehicle_assignments sva
        JOIN vehicles v ON v.id = sva.vehicle_id
        WHERE sva.shift_instance_id IN (${placeholders})
      `, instanceIds)
    ]);

    const workersByInstance = new Map();
    workerRows.forEach((row) => {
      if (!workersByInstance.has(row.shiftInstanceId)) {
        workersByInstance.set(row.shiftInstanceId, []);
      }
      workersByInstance.get(row.shiftInstanceId).push({
        assignmentId: row.id,
        workerId: row.workerId,
        name: row.workerName,
        position: row.workerPosition,
        status: row.workerStatus,
        role: row.role || null,
        assignedHours: row.assignedHours
      });
    });

    const vehiclesByInstance = new Map();
    vehicleRows.forEach((row) => {
      if (!vehiclesByInstance.has(row.shiftInstanceId)) {
        vehiclesByInstance.set(row.shiftInstanceId, []);
      }
      vehiclesByInstance.get(row.shiftInstanceId).push({
        assignmentId: row.id,
        vehicleId: row.vehicleId,
        plate: row.plate,
        type: row.type,
        status: row.vehicleStatus,
        assignmentStatus: row.vehicleAssignmentStatus,
        lastTask: row.lastTask || null
      });
    });

    return rows.map((row) => ({
      id: row.id,
      shiftId: row.shiftId,
      shiftDate: row.shiftDate,
      status: row.status,
      isActive: !!row.isActive,
      notes: row.notes || null,
      shift: {
        id: row.shiftId,
        name: row.shiftName,
        startTime: row.startTime,
        endTime: row.endTime,
        description: row.shiftDescription || null
      },
      workers: workersByInstance.get(row.id) || [],
      vehicles: vehiclesByInstance.get(row.id) || []
    }));
  };

  const normalizeReportRun = (row) => {
    if (!row) {
      return null;
    }

    let parsedSummary = null;
    if (row.summary_json) {
      try {
        parsedSummary = JSON.parse(row.summary_json);
      } catch (error) {
        parsedSummary = null;
      }
    }

    const recipientList = row.recipients
      ? row.recipients.split(',').map((value) => value.trim()).filter(Boolean)
      : [];

    return {
      id: row.id,
      generatedAt: row.generated_at,
      periodStart: row.period_start,
      periodEnd: row.period_end,
      csvPath: row.csv_path || null,
      pdfPath: row.pdf_path || null,
      status: row.status,
      recipients: recipientList,
      recipientsRaw: row.recipients || null,
      error: row.error || null,
      summary: parsedSummary
    };
  };

  const buildRangeClause = ({ startDate, endDate }) => {
    const params = [];
    const clauses = [];

    if (startDate) {
      clauses.push('si.shift_date >= ?');
      params.push(startDate);
    }

    if (endDate) {
      clauses.push('si.shift_date <= ?');
      params.push(endDate);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    return { where, params };
  };

  const listShiftInstancesInRange = async ({ startDate, endDate } = {}) => {
    const { where, params } = buildRangeClause({ startDate, endDate });

    const rows = await wrapAll(`
      SELECT si.id,
             si.shift_id AS shiftId,
             si.shift_date AS shiftDate,
             si.status,
             si.is_active AS isActive,
             si.notes,
             s.name AS shiftName,
             s.start_time AS startTime,
             s.end_time AS endTime,
             s.description AS shiftDescription
      FROM shift_instances si
      JOIN shifts s ON s.id = si.shift_id
      ${where}
      ORDER BY si.shift_date ASC, s.start_time ASC
    `, params);

    return mapShiftInstances(rows);
  };

  const getWorkerAssignmentsSummary = async ({ startDate, endDate } = {}) => {
    const { where, params } = buildRangeClause({ startDate, endDate });
    const rows = await wrapAll(`
      SELECT swa.worker_id AS workerId,
             SUM(COALESCE(swa.assigned_hours, 0)) AS totalHours,
             COUNT(DISTINCT swa.shift_instance_id) AS shiftCount
      FROM shift_worker_assignments swa
      JOIN shift_instances si ON si.id = swa.shift_instance_id
      ${where}
      GROUP BY swa.worker_id
    `, params);

    return rows.map((row) => ({
      workerId: row.workerId,
      totalHours: Number(row.totalHours || 0),
      shiftCount: Number(row.shiftCount || 0)
    }));
  };

  const getVehicleAssignmentsSummary = async ({ startDate, endDate } = {}) => {
    const { where, params } = buildRangeClause({ startDate, endDate });
    const rows = await wrapAll(`
      SELECT si.id AS shiftInstanceId,
             si.shift_date AS shiftDate,
             si.status,
             s.name AS shiftName,
             COUNT(sva.id) AS vehicleCount,
             SUM(CASE WHEN LOWER(COALESCE(sva.status, '')) IN ('completed', 'complete', 'done', 'cleaned') THEN 1 ELSE 0 END) AS completedVehicleCount
      FROM shift_instances si
      JOIN shifts s ON s.id = si.shift_id
      LEFT JOIN shift_vehicle_assignments sva ON sva.shift_instance_id = si.id
      ${where}
      GROUP BY si.id
      ORDER BY si.shift_date ASC, s.start_time ASC
    `, params);

    return rows.map((row) => ({
      shiftInstanceId: row.shiftInstanceId,
      shiftDate: row.shiftDate,
      status: row.status,
      shiftName: row.shiftName,
      vehicleCount: Number(row.vehicleCount || 0),
      completedVehicleCount: Number(row.completedVehicleCount || 0)
    }));
  };

  const createReportRun = async ({
    generatedAt,
    periodStart,
    periodEnd,
    csvPath = null,
    pdfPath = null,
    status = 'generated',
    recipients = [],
    summary,
    error = null,
    organizationId = DEFAULT_ORGANIZATION_ID
  }) => {
    if (!periodStart || !periodEnd) {
      throw new Error('periodStart and periodEnd are required to create a report run.');
    }

    const recipientValue = Array.isArray(recipients)
      ? recipients.join(',')
      : (recipients || null);
    const summaryJson = summary ? JSON.stringify(summary) : null;
    const result = await run(
      `INSERT INTO report_runs (
        organization_id, generated_at, period_start, period_end, csv_path, pdf_path, status, recipients, summary_json, error
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [resolveOrganizationId(organizationId), generatedAt || new Date().toISOString(), periodStart, periodEnd, csvPath, pdfPath, status, recipientValue, summaryJson, error]
    );

    return result.lastID;
  };

  const updateReportRun = async (id, updates = {}, organizationId = DEFAULT_ORGANIZATION_ID) => {
    const setClauses = [];
    const params = [];

    if (updates.generatedAt !== undefined) {
      setClauses.push('generated_at = ?');
      params.push(updates.generatedAt);
    }
    if (updates.periodStart !== undefined) {
      setClauses.push('period_start = ?');
      params.push(updates.periodStart);
    }
    if (updates.periodEnd !== undefined) {
      setClauses.push('period_end = ?');
      params.push(updates.periodEnd);
    }
    if (updates.csvPath !== undefined) {
      setClauses.push('csv_path = ?');
      params.push(updates.csvPath);
    }
    if (updates.pdfPath !== undefined) {
      setClauses.push('pdf_path = ?');
      params.push(updates.pdfPath);
    }
    if (updates.status !== undefined) {
      setClauses.push('status = ?');
      params.push(updates.status);
    }
    if (updates.recipients !== undefined) {
      const value = Array.isArray(updates.recipients)
        ? updates.recipients.join(',')
        : (updates.recipients || null);
      setClauses.push('recipients = ?');
      params.push(value);
    }
    if (updates.summary !== undefined) {
      setClauses.push('summary_json = ?');
      params.push(updates.summary ? JSON.stringify(updates.summary) : null);
    }
    if (updates.error !== undefined) {
      setClauses.push('error = ?');
      params.push(updates.error);
    }

    if (!setClauses.length) {
      return;
    }

    params.push(id, resolveOrganizationId(organizationId));
    await run(`UPDATE report_runs SET ${setClauses.join(', ')} WHERE id = ? AND organization_id = ?`, params);
  };

  const getLatestReportRun = async (organizationId = DEFAULT_ORGANIZATION_ID) => {
    const row = await wrapGet(`
      SELECT *
      FROM report_runs
      WHERE organization_id = ?
      ORDER BY generated_at DESC
      LIMIT 1
    `, [resolveOrganizationId(organizationId)]);

    return normalizeReportRun(row);
  };

  const getReportRunById = async (id, organizationId = DEFAULT_ORGANIZATION_ID) => {
    const row = await wrapGet('SELECT * FROM report_runs WHERE id = ? AND organization_id = ?', [id, resolveOrganizationId(organizationId)]);
    return normalizeReportRun(row);
  };

  const listReportRuns = async ({ limit = 20, offset = 0, organizationId = DEFAULT_ORGANIZATION_ID } = {}) => {
    const rows = await wrapAll(
      `SELECT *
       FROM report_runs
       WHERE organization_id = ?
       ORDER BY generated_at DESC
       LIMIT ? OFFSET ?`,
      [resolveOrganizationId(organizationId), limit, offset]
    );

    return rows.map(normalizeReportRun);
  };

  const listShiftInstances = async ({ date } = {}) => {
    const params = [];
    let whereClause = '';

    if (date) {
      whereClause = 'WHERE si.shift_date = ?';
      params.push(date);
    }

    const rows = await wrapAll(`
      SELECT si.id,
             si.shift_id AS shiftId,
             si.shift_date AS shiftDate,
             si.status,
             si.is_active AS isActive,
             si.notes,
             s.name AS shiftName,
             s.start_time AS startTime,
             s.end_time AS endTime,
             s.description AS shiftDescription
      FROM shift_instances si
      JOIN shifts s ON s.id = si.shift_id
      ${whereClause}
      ORDER BY si.shift_date ASC, s.start_time ASC
    `, params);

    return mapShiftInstances(rows);
  };

  const getShiftInstanceById = async (id) => {
    const row = await wrapGet(`
      SELECT si.id,
             si.shift_id AS shiftId,
             si.shift_date AS shiftDate,
             si.status,
             si.is_active AS isActive,
             si.notes,
             s.name AS shiftName,
             s.start_time AS startTime,
             s.end_time AS endTime,
             s.description AS shiftDescription
      FROM shift_instances si
      JOIN shifts s ON s.id = si.shift_id
      WHERE si.id = ?
    `, [id]);

    if (!row) {
      return null;
    }

    const [instance] = await mapShiftInstances([row]);
    return instance || null;
  };

  const listShiftTemplates = async ({ date } = {}) => {
    const shifts = await wrapAll(`
      SELECT id,
             name,
             start_time AS startTime,
             end_time AS endTime,
             description
      FROM shifts
      ORDER BY start_time ASC
    `);

    if (!date) {
      return shifts.map((shift) => ({
        ...shift,
        currentInstance: null
      }));
    }

    const instances = await listShiftInstances({ date });
    const instanceByShift = new Map();
    instances.forEach((instance) => {
      instanceByShift.set(instance.shiftId, instance);
    });

    return shifts.map((shift) => ({
      ...shift,
      currentInstance: instanceByShift.get(shift.id) || null
    }));
  };

  const getShiftTemplateById = async (id, { date } = {}) => {
    const shift = await wrapGet(`
      SELECT id,
             name,
             start_time AS startTime,
             end_time AS endTime,
             description
      FROM shifts WHERE id = ?
    `, [id]);

    if (!shift) {
      return null;
    }

    if (date) {
      const instances = await listShiftInstances({ date });
      const currentInstance = instances.find((instance) => instance.shiftId === shift.id) || null;
      return {
        ...shift,
        currentInstance
      };
    }

    return {
      ...shift,
      currentInstance: null
    };
  };

  const createShiftTemplate = async ({ name, startTime, endTime, description = null }) => {
    if (!name || !startTime || !endTime) {
      throw new Error('Missing required shift fields.');
    }

    const result = await run(
      'INSERT INTO shifts (name, start_time, end_time, description) VALUES (?, ?, ?, ?)',
      [name, startTime, endTime, description]
    );

    return result.lastID;
  };

  const updateShiftTemplate = async (id, { name, startTime, endTime, description }) => {
    const existing = await wrapGet('SELECT id FROM shifts WHERE id = ?', [id]);
    if (!existing) {
      throw new Error('Shift template not found.');
    }

    const updates = [];
    const params = [];

    if (name !== undefined) {
      updates.push('name = ?');
      params.push(name);
    }
    if (startTime !== undefined) {
      updates.push('start_time = ?');
      params.push(startTime);
    }
    if (endTime !== undefined) {
      updates.push('end_time = ?');
      params.push(endTime);
    }
    if (description !== undefined) {
      updates.push('description = ?');
      params.push(description);
    }

    if (updates.length) {
      params.push(id);
      await run(`UPDATE shifts SET ${updates.join(', ')} WHERE id = ?`, params);
    }
  };

  const deleteShiftTemplate = async (id) => {
    const existing = await wrapGet('SELECT id FROM shifts WHERE id = ?', [id]);
    if (!existing) {
      throw new Error('Shift template not found.');
    }
    await run('DELETE FROM shifts WHERE id = ?', [id]);
  };

  const createShiftInstance = async ({ shiftId, shiftDate, status = 'planned', isActive = false, notes = null }) => {
    if (!shiftId || !shiftDate) {
      throw new Error('Missing required shift instance fields.');
    }

    return runTransaction(async () => {
      const shift = await wrapGet('SELECT id FROM shifts WHERE id = ?', [shiftId]);
      if (!shift) {
        throw new Error('Shift template not found.');
      }

      const existing = await wrapGet(
        'SELECT id FROM shift_instances WHERE shift_id = ? AND shift_date = ?',
        [shiftId, shiftDate]
      );
      if (existing) {
        throw new Error('Shift instance already exists for this shift and date.');
      }

      if (isActive) {
        await run('UPDATE shift_instances SET is_active = 0 WHERE shift_date = ?', [shiftDate]);
      }

      const result = await run(
        'INSERT INTO shift_instances (shift_id, shift_date, status, is_active, notes) VALUES (?, ?, ?, ?, ?)',
        [shiftId, shiftDate, status, isActive ? 1 : 0, notes]
      );

      return result.lastID;
    });
  };

  const updateShiftInstance = async (id, { shiftDate, status, isActive, notes }) => {
    return runTransaction(async () => {
      const existing = await wrapGet('SELECT shift_id AS shiftId, shift_date AS shiftDate FROM shift_instances WHERE id = ?', [id]);
      if (!existing) {
        throw new Error('Shift instance not found.');
      }

      const updates = [];
      const params = [];
      let effectiveDate = existing.shiftDate;

      if (shiftDate !== undefined) {
        updates.push('shift_date = ?');
        params.push(shiftDate);
        effectiveDate = shiftDate;
      }
      if (status !== undefined) {
        updates.push('status = ?');
        params.push(status);
      }
      if (notes !== undefined) {
        updates.push('notes = ?');
        params.push(notes);
      }

      if (isActive === true) {
        await run('UPDATE shift_instances SET is_active = 0 WHERE shift_date = ?', [effectiveDate]);
        updates.push('is_active = 1');
        if (status === undefined) {
          updates.push("status = 'in_progress'");
        }
      } else if (isActive === false) {
        updates.push('is_active = 0');
      }

      if (updates.length) {
        params.push(id);
        await run(`UPDATE shift_instances SET ${updates.join(', ')} WHERE id = ?`, params);
      }
    });
  };

  const setShiftInstanceActive = async (id) => {
    return runTransaction(async () => {
      const instance = await wrapGet('SELECT shift_date AS shiftDate FROM shift_instances WHERE id = ?', [id]);
      if (!instance) {
        throw new Error('Shift instance not found.');
      }
      await run('UPDATE shift_instances SET is_active = 0 WHERE shift_date = ?', [instance.shiftDate]);
      await run("UPDATE shift_instances SET is_active = 1, status = CASE WHEN status = 'planned' THEN 'in_progress' ELSE status END WHERE id = ?", [id]);
    });
  };

  const replaceShiftWorkers = async (shiftInstanceId, assignments = []) => {
    return runTransaction(async () => {
      const instance = await wrapGet('SELECT shift_id AS shiftId FROM shift_instances WHERE id = ?', [shiftInstanceId]);
      if (!instance) {
        throw new Error('Shift instance not found.');
      }

      const previousAssignments = await wrapAll(
        'SELECT worker_id FROM shift_worker_assignments WHERE shift_instance_id = ?',
        [shiftInstanceId]
      );

      await run('DELETE FROM shift_worker_assignments WHERE shift_instance_id = ?', [shiftInstanceId]);

      const newWorkerIds = new Set();

      for (const assignment of assignments) {
        if (!assignment.workerId) {
          throw new Error('Assignment is missing workerId.');
        }
        const worker = await wrapGet('SELECT id FROM workers WHERE id = ?', [assignment.workerId]);
        if (!worker) {
          throw new Error(`Worker ${assignment.workerId} not found.`);
        }

        await run(
          'INSERT INTO shift_worker_assignments (shift_instance_id, worker_id, role, assigned_hours) VALUES (?, ?, ?, ?)',
          [shiftInstanceId, assignment.workerId, assignment.role || null, assignment.assignedHours ?? 4]
        );

        await run('UPDATE workers SET shift_id = ? WHERE id = ?', [instance.shiftId, assignment.workerId]);
        newWorkerIds.add(assignment.workerId);
      }

      for (const previous of previousAssignments) {
        if (!newWorkerIds.has(previous.worker_id)) {
          await run('UPDATE workers SET shift_id = NULL WHERE id = ?', [previous.worker_id]);
        }
      }
    });
  };

  const replaceShiftVehicles = async (shiftInstanceId, assignments = []) => {
    return runTransaction(async () => {
      const instance = await wrapGet('SELECT id FROM shift_instances WHERE id = ?', [shiftInstanceId]);
      if (!instance) {
        throw new Error('Shift instance not found.');
      }

      await run('DELETE FROM shift_vehicle_assignments WHERE shift_instance_id = ?', [shiftInstanceId]);

      for (const assignment of assignments) {
        if (!assignment.vehicleId) {
          throw new Error('Assignment is missing vehicleId.');
        }
        const vehicle = await wrapGet('SELECT id FROM vehicles WHERE id = ?', [assignment.vehicleId]);
        if (!vehicle) {
          throw new Error(`Vehicle ${assignment.vehicleId} not found.`);
        }

        await run(
          'INSERT INTO shift_vehicle_assignments (shift_instance_id, vehicle_id, status) VALUES (?, ?, ?)',
          [shiftInstanceId, assignment.vehicleId, assignment.status || 'scheduled']
        );
      }
    });
  };

  const classifyShift = (shift) => {
    const name = (shift.name || '').toLowerCase();
    const description = (shift.description || '').toLowerCase();
    const text = `${name} ${description}`;

    return {
      requiresDriver: /şoför|sürücü|araç|toplama|süpürge/.test(text),
      requiresSupervisor: /süperviz|koordin|lider/.test(text),
      intensity: /gece/.test(text) ? 'night' : /akşam/.test(text) ? 'late' : 'normal'
    };
  };

  const generateAIShiftPlan = async ({ date, options = {}, organizationId = DEFAULT_ORGANIZATION_ID }) => {
    const orgId = resolveOrganizationId(organizationId);
    const targetDate = date || new Date().toISOString().slice(0, 10);
    const dayKey = toDayKey(targetDate);
    const allowAssigned = !!options.allowAssigned;
    const strategy = options.strategy || 'balanced';
    const includeFatigue = options.includeFatigue !== false;
    const minRestDays = Math.max(0, Math.min(Number(options.minRestDays) || 0, 7));
    const rawPreferenceBias = Number(options.preferenceBias);
    const preferenceBias = Number.isFinite(rawPreferenceBias) ? clamp(rawPreferenceBias, 0, 3) : 1;

    const [shifts, workers, regionConfigs] = await Promise.all([
      listShiftTemplates({ date: targetDate }),
      listWorkers({ organizationId: orgId }),
      listRegionShiftConfigs({ organizationId: orgId })
    ]);

    if (!workers.length) {
      return {
        date: targetDate,
        dayKey,
        generatedAt: new Date().toISOString(),
        options: { allowAssigned, strategy, includeFatigue },
        summary: {
          totalShifts: 0,
          totalAssignments: 0,
          fullyCovered: 0,
          partiallyCovered: 0,
          uncovered: 0,
          coverageRate: 0,
          averageConfidence: 0,
          reusedWorkers: 0,
          flaggedFatigue: 0,
          uniqueWorkers: 0
        },
        plan: [],
        insights: ['Personel bulunamadığı için plan oluşturulamadı.']
      };
    }

    const shiftById = new Map(shifts.map((shift) => [shift.id, shift]));
    const rawConfigs = regionConfigs.length
      ? regionConfigs
      : shifts.map((shift) => ({
          id: shift.id,
          regionId: null,
          regionName: 'Genel',
          regionDescription: null,
          shiftId: shift.id,
          shiftName: shift.name,
          startTime: shift.startTime,
          endTime: shift.endTime,
          shiftDescription: shift.description,
          requiredTeamSize: options.teamSize || 3,
          priority: 1,
          requirements: [],
          shiftDurationHours: calculateShiftHours(shift.startTime, shift.endTime)
        }));

    const groupedConfigs = new Map();
    rawConfigs.forEach((cfg) => {
      if (!groupedConfigs.has(cfg.shiftId)) {
        groupedConfigs.set(cfg.shiftId, []);
      }
      groupedConfigs.get(cfg.shiftId).push(cfg);
    });

    const shiftIdsForHistory = Array.from(groupedConfigs.keys());
    const rotationHistoryByShift = new Map();
    if (shiftIdsForHistory.length) {
      const placeholdersHistory = shiftIdsForHistory.map(() => '?').join(',');
      const historyRows = await wrapAll(
        `SELECT shift_id AS shiftId, region_id AS regionId, assignment_date AS assignmentDate
         FROM shift_region_history
         WHERE shift_id IN (${placeholdersHistory})
         ORDER BY assignment_date DESC`,
        shiftIdsForHistory
      );

      historyRows.forEach((row) => {
        if (!rotationHistoryByShift.has(row.shiftId)) {
          rotationHistoryByShift.set(row.shiftId, new Map());
        }
        const regionHistory = rotationHistoryByShift.get(row.shiftId);
        if (!regionHistory.has(row.regionId)) {
          regionHistory.set(row.regionId, row.assignmentDate);
        }
      });
    }

    const orderedConfigs = [];
    const regionNameLookup = new Map();
    const policyWarnings = [];
    Array.from(groupedConfigs.entries())
      .sort((a, b) => a[0] - b[0])
      .forEach(([shiftId, list]) => {
        const policy = SHIFT_POLICIES[shiftId] || {};
        const sortedList = [...list].sort((a, b) => {
          if ((policy.maxRegions === 1 || policy.minRegions === 1) && rotationHistoryByShift.has(shiftId)) {
            const historyMap = rotationHistoryByShift.get(shiftId);
            const aDate = historyMap.get(a.regionId) || null;
            const bDate = historyMap.get(b.regionId) || null;
            if (aDate && bDate) {
              const diff = new Date(aDate).getTime() - new Date(bDate).getTime();
              if (diff !== 0) {
                return diff; // older assignment first
              }
            } else if (aDate && !bDate) {
              return 1;
            } else if (!aDate && bDate) {
              return -1;
            }
          }
          return (Number(b.priority) || 0) - (Number(a.priority) || 0);
        });
        const maxRegions = policy.maxRegions ? Math.min(policy.maxRegions, sortedList.length) : sortedList.length;
        const selected = sortedList.slice(0, maxRegions).map((item, index) => ({
          ...item,
          shiftDurationHours: Number.isFinite(item.shiftDurationHours)
            ? item.shiftDurationHours
            : calculateShiftHours(item.startTime, item.endTime),
          policyMeta: {
            policy,
            selectedIndex: index,
            totalAvailable: sortedList.length
          }
        }));

        if (policy.minRegions && selected.length < policy.minRegions) {
          policyWarnings.push(`${policy.label || `Shift ${shiftId}`} için tanımlı bölge sayısı ${selected.length}. En az ${policy.minRegions} bölge gerekir.`);
        }

        selected.forEach((item) => {
          if (item.regionId != null) {
            regionNameLookup.set(item.regionId, item.regionName || 'Genel Bölge');
          }
        });
        orderedConfigs.push(...selected);
      });

    // If there is a shift without explicit policy (e.g. fallback), ensure configs still processed
    rawConfigs
      .filter((cfg) => !groupedConfigs.has(cfg.shiftId))
      .forEach((cfg) => {
        if (cfg.regionId != null) {
          regionNameLookup.set(cfg.regionId, cfg.regionName || 'Genel Bölge');
        }
        orderedConfigs.push({
          ...cfg,
          shiftDurationHours: Number.isFinite(cfg.shiftDurationHours)
            ? cfg.shiftDurationHours
            : calculateShiftHours(cfg.startTime, cfg.endTime),
          policyMeta: { policy: {} }
        });
      });

    const workerUsage = new Map();
    const multiAssigned = new Set();
    const plan = [];
    const singleRegionSelections = new Map();
    let assignmentCount = 0;
    let confidenceAccumulator = 0;
    let fullyCovered = 0;
    let partiallyCovered = 0;
    let uncovered = 0;
    let fatigueAlerts = 0;

    const getRegionPreference = (worker, regionId) => {
      return worker.regionPreferences?.find((pref) => pref.regionId === regionId)?.preferenceLevel || 0;
    };

    const hasSkillForRole = (worker, role) => {
      const skills = worker.skills || [];
      if (skills.includes(role)) {
        return true;
      }
      const preferredRoles = worker.preferredRoles || [];
      return preferredRoles.includes(role);
    };

    const evaluateWorker = (worker, usageCount, config, shift, shiftTags) => {
      const reasons = [];
      const flags = [];
      const usedBefore = usageCount > 0;
      const minRestSatisfied = (() => {
        if (!minRestDays || !worker.lastWorkDate) {
          return true;
        }
        const lastWork = new Date(worker.lastWorkDate);
        if (Number.isNaN(lastWork.getTime())) {
          return true;
        }
        const current = new Date(targetDate);
        const diffMs = current.getTime() - lastWork.getTime();
        const diffDays = diffMs / (1000 * 60 * 60 * 24);
        return diffDays >= minRestDays;
      })();
      const preferenceScale = preferenceBias;

      if (worker.fixedRegion && worker.homeRegionId !== config.regionId) {
        return { score: -200, normalized: 0, reasons: ['Sabit bölge uyuşmazlığı'], flags: ['fixed-mismatch'] };
      }
      if (worker.fixedShiftId && worker.fixedShiftId !== config.shiftId) {
        return { score: -200, normalized: 0, reasons: ['Sabit vardiya uyuşmazlığı'], flags: ['fixed-mismatch'] };
      }
      if (config.regionId && worker.unavailableRegions?.includes(config.regionId)) {
        return { score: -180, normalized: 0, reasons: ['Bölge için uygun değil'], flags: ['region-unavailable'] };
      }

      const preferences = worker.preferences?.preferredShifts || [];
      const detailedPreference = worker.preferences?.shiftPreferences?.find((pref) => pref.shiftId === config.shiftId) || null;
      const shiftPreferenceWeight = Number(worker.shiftPreferenceWeight || 1);
      const skills = worker.skills || [];
      const maxHours = worker.preferences?.maxHoursPerWeek || 40;
      const hoursWorked = worker.hoursWorkedThisWeek || 0;
      const remainingHours = Math.max(maxHours - hoursWorked, 0);
      let score = 10;

      const availability = worker.availability?.[dayKey];
      if (!availability) {
        score -= 28;
        flags.push('availability-unknown');
        reasons.push('Müsaitlik kaydı bulunamadı.');
      } else if (!availability.available) {
        return {
          score: -160,
          normalized: 5,
          reasons: ['Bu personel belirtilen gün için müsait değil.'],
          flags: ['unavailable']
        };
      }

      const regionPreferenceLevel = config.regionId ? getRegionPreference(worker, config.regionId) : 0;
      if (regionPreferenceLevel) {
        score += regionPreferenceLevel * 8 * preferenceScale;
        reasons.push(`Bölge tercihi seviye ${regionPreferenceLevel}`);
      } else if (config.regionId) {
        score -= 6 * preferenceScale;
        reasons.push('Bölge tercihi bulunmuyor');
      }

      if (config.regionId && worker.homeRegionId === config.regionId) {
        score += 14;
        reasons.push('Ev bölgesi');
      } else if (config.regionId && worker.mobilityLevel <= 1) {
        score -= 12;
        reasons.push('Mobilite kısıtı');
      } else if (worker.mobilityLevel >= 3) {
        score += 5;
        reasons.push('Yüksek mobilite');
      }

      if (availability?.shifts?.includes(config.shiftId)) {
        score += 18;
        reasons.push('Vardiya slotu ile eşleşiyor');
      } else if (Array.isArray(availability?.shifts) && availability?.shifts.length) {
        score += 5;
        reasons.push('Slot esnekliği mevcut');
      }

      if (!allowAssigned && worker.status === 'assigned') {
        score -= 35;
        reasons.push('Halihazırda görevde');
        flags.push('currently-assigned');
      } else if (worker.status === 'assigned') {
        score -= 12;
        reasons.push('Halihazırda görevde');
      } else if (worker.status === 'available') {
        score += 10;
        reasons.push('Durum: Müsait');
      }

      // Saat kısıtları artık değerlendirmeden kaldırıldı.

      if (worker.lastAssignedShiftId === config.shiftId && worker.lastAssignedRegionId === config.regionId) {
        score -= 18;
        if (!flags.includes('rotation-risk')) {
          flags.push('rotation-risk');
        }
        reasons.push('Son planlama aynı vardiya ve bölgede');
      } else if (worker.lastAssignedRegionId === config.regionId) {
        score -= 8;
        reasons.push('Son planlama aynı bölgede');
      }

      if (shiftTags.intensity === 'night' && Number(worker.consecutiveNightDuties || 0) >= 2) {
        score -= 18;
        if (!flags.includes('fatigue')) {
          flags.push('fatigue');
        }
        reasons.push('Art arda gece vardiyası');
      }

      if (!minRestSatisfied) {
        const restPenalty = 14 + (minRestDays * 2);
        score -= restPenalty;
        if (!flags.includes('hours-limit')) {
          flags.push('hours-limit');
        }
        reasons.push(`Dinlenme süresi (${minRestDays} gün) tamamlanmadı`);
      }

      if (detailedPreference) {
        const baseBoost = (detailedPreference.preferenceLevel * 5) + (detailedPreference.priority * 2);
        const weightedBoost = baseBoost * shiftPreferenceWeight * preferenceScale;
        score += weightedBoost;
        if (detailedPreference.preferenceLevel >= 4) {
          reasons.push(`Vardiya tercihi seviyesi ${detailedPreference.preferenceLevel}`);
        } else if (detailedPreference.preferenceLevel <= 2) {
          flags.push('preference-mismatch');
          reasons.push('Düşük öncelikli vardiya tercihi');
          score -= (3 - detailedPreference.preferenceLevel) * 6 * preferenceScale;
        } else {
          reasons.push('Orta seviye tercih');
        }
      } else if (preferences.includes(config.shiftId)) {
        score += (strategy === 'preference-heavy' ? 24 : 16) * shiftPreferenceWeight * preferenceScale;
        reasons.push('Vardiya tercihi');
      } else if (strategy === 'preference-heavy' && preferences.length) {
        score -= 10 * preferenceScale;
        flags.push('preference-mismatch');
        reasons.push('Tercihlerde değil');
      }

      if (includeFatigue) {
        if (remainingHours <= 2) {
          score -= 32;
          flags.push('hours-limit');
          reasons.push('Haftalık saat limiti dolmak üzere');
        } else if (remainingHours <= 6) {
          score -= 10;
          reasons.push('Saat limiti düşük');
        } else if (remainingHours >= 12) {
          score += 8;
          reasons.push('Saat dengesi uygun');
        }
      } else {
        score += remainingHours >= 8 ? 3 : -3;
      }

      if (strategy === 'fatigue-safe') {
        score += remainingHours >= 10 ? 6 : -6;
        if (worker.overtimeHours > 2) {
          score -= 6;
        }
      }

      if (worker.overtimeHours > 0) {
        score -= includeFatigue ? worker.overtimeHours * 1.5 : worker.overtimeHours;
        flags.push('fatigue');
        reasons.push(`Son haftada ${worker.overtimeHours} saat fazla mesai`);
      }

      const roleMatches = [];
      (config.requirements || []).forEach((req) => {
        if (hasSkillForRole(worker, req.role)) {
          roleMatches.push(req.role);
          score += req.requiredCount * 6;
        }
      });
      if (roleMatches.length) {
        reasons.push(`Rol uygunluğu: ${roleMatches.join(', ')}`);
      }

      if (shiftTags.requiresDriver) {
        if (skills.includes('driver')) {
          score += strategy === 'skill-priority' ? 16 : 10;
          reasons.push('Sürücü sertifikası');
        } else {
          score -= strategy === 'skill-priority' ? 16 : 10;
          flags.push('skill-gap');
          reasons.push('Sürücü yetkinliği eksik');
        }
      }

      if (shiftTags.requiresSupervisor) {
        if (skills.includes('supervisor') || skills.includes('coordinator')) {
          score += strategy === 'skill-priority' ? 14 : 8;
          reasons.push('Koordinasyon deneyimi');
        } else {
          score -= 8;
          flags.push('skill-gap');
          reasons.push('Koordinasyon yetkinliği eksik');
        }
      }

      if (worker.performance) {
        const efficiency = Number(worker.performance.efficiency) || 0;
        const reliability = Number(worker.performance.reliability) || 0;
        const perfMean = (efficiency + reliability) / 2;
        const perfBoost = (perfMean - 85) * (strategy === 'skill-priority' ? 0.35 : 0.25);
        score += perfBoost;
        if (perfMean >= 95) {
          reasons.push('Yüksek performans ortalaması');
        } else if (perfMean < 88) {
          flags.push('performance-risk');
          reasons.push('Performans desteği önerilir');
        }
      }

      if (usageCount > 0) {
        score -= 14 * usageCount;
        flags.push('multi-assignment');
        reasons.push(`Diğer önerilerle çakışıyor (${usageCount})`);
      }

      const normalized = clamp(Math.round(((score + 70) / 140) * 100), 5, 98);
      return { score, normalized, reasons, flags, remainingHours, roleMatches };
    };

    const rolePriority = (role) => {
      if (!role) {
        return 0;
      }
      if (/supervisor|lead|amir|koordin/.test(role)) {
        return 100;
      }
      if (/driver|sürücü|şoför/.test(role)) {
        return 80;
      }
      if (/operator|operatör|equipment/.test(role)) {
        return 70;
      }
      if (/maintenance|bakım|technic/.test(role)) {
        return 60;
      }
      if (/safety|quality|destek/.test(role)) {
        return 55;
      }
      return 40;
    };

    const describeRoleEmphasis = (role) => {
      if (!role) {
        return null;
      }
      if (/supervisor|amir/.test(role)) {
        return 'Politika: Bölge amiri slotu önceliklendirildi';
      }
      if (/driver|sürücü|şoför/.test(role)) {
        return 'Rol önceliği: Sürücü ihtiyacı karşılandı';
      }
      if (/operator|operatör|equipment/.test(role)) {
        return 'Rol önceliği: Operatör ihtiyacı karşılandı';
      }
      if (/maintenance|bakım|technic/.test(role)) {
        return 'Rol önceliği: Bakım/teknik uzman gereksinimi karşılandı';
      }
      return `Rol önceliği: ${role}`;
    };

    const assignedWorkers = new Set();

    for (const config of orderedConfigs) {
      const policyInfo = config.policyMeta?.policy || {};
      const shift = shiftById.get(config.shiftId) || {
        id: config.shiftId,
        name: config.shiftName,
        startTime: config.startTime,
        endTime: config.endTime,
        description: config.shiftDescription,
        currentInstance: null
      };

      const shiftTags = classifyShift(shift);
      let baseTeamSize = clamp(Number(config.requiredTeamSize) || Number(options.teamSize) || 3, 2, 8);
      if (shiftTags.intensity === 'night' && baseTeamSize > 2) {
        baseTeamSize -= 1;
      }

      const roleNeeds = new Map();
      (config.requirements || []).forEach((req) => {
        roleNeeds.set(req.role, Number(req.requiredCount) || 1);
      });

      const mandatoryRoleCount = Array.from(roleNeeds.values()).reduce((sum, value) => sum + value, 0);
      let targetTeamSize = Math.max(baseTeamSize, mandatoryRoleCount);
      const teamSizeExpanded = targetTeamSize > baseTeamSize;

      const assigned = [];
      const alternates = [];

      const takeWorker = (candidate, meta, primaryRole = null) => {
        const shiftPreference = candidate.preferences?.shiftPreferences?.find((pref) => pref.shiftId === config.shiftId) || null;
        const candidateRoles = Array.isArray(meta.roleMatches) ? meta.roleMatches : [];
        const creditedRole = primaryRole
          || (candidateRoles.slice().sort((a, b) => rolePriority(b) - rolePriority(a))[0] || null);
        const roleSummary = describeRoleEmphasis(creditedRole);

        if (roleSummary && !meta.reasons.includes(roleSummary)) {
          meta.reasons.unshift(roleSummary);
        }

        assigned.push({
          workerId: candidate.id,
          name: candidate.name,
          position: candidate.position,
          status: candidate.status,
          homeRegionId: candidate.homeRegionId,
          score: Math.round(meta.score),
          confidence: meta.normalized,
          reasons: meta.reasons.slice(0, 5),
          flags: meta.flags,
          skills: candidate.skills || [],
          regionPreferences: candidate.regionPreferences || [],
          remainingHours: meta.remainingHours,
          maxHours: candidate.preferences?.maxHoursPerWeek || 40,
          shiftPreference,
          role: creditedRole,
          roles: candidateRoles
        });

        if (creditedRole && roleNeeds.has(creditedRole)) {
          roleNeeds.set(creditedRole, Math.max(0, roleNeeds.get(creditedRole) - 1));
        }

        assignmentCount += 1;
        meta.flags.forEach((flag) => {
          if (flag === 'fatigue' || flag === 'hours-limit') {
            fatigueAlerts += 1;
          }
        });

        const currentUsage = workerUsage.get(candidate.id) || 0;
        workerUsage.set(candidate.id, currentUsage + 1);
        if (currentUsage >= 1) {
          multiAssigned.add(candidate.id);
        }
        assignedWorkers.add(candidate.id);
      };

      const fixedCandidates = workers.filter((worker) => {
        if (!worker.fixedRegion) {
          return false;
        }
        if (worker.homeRegionId !== config.regionId) {
          return false;
        }
        if (worker.fixedShiftId && worker.fixedShiftId !== config.shiftId) {
          return false;
        }
        if (assignedWorkers.has(worker.id) && !allowAssigned) {
          return false;
        }
        return true;
      });

      if (fixedCandidates.length) {
        targetTeamSize = Math.max(targetTeamSize, fixedCandidates.length);
      }

      fixedCandidates.forEach((worker) => {
        const usageCount = workerUsage.get(worker.id) || 0;
        const meta = evaluateWorker(worker, usageCount, config, shift, shiftTags);
        takeWorker(worker, meta);
      });

      const evaluations = workers
        .filter((worker) => {
          if (assignedWorkers.has(worker.id) && !allowAssigned) {
            return false;
          }
          if (assigned.some((item) => item.workerId === worker.id)) {
            return false;
          }
          if (fixedCandidates.some((fixed) => fixed.id === worker.id)) {
            return false;
          }
          return true;
        })
        .map((worker) => {
          const usageCount = workerUsage.get(worker.id) || 0;
          const result = evaluateWorker(worker, usageCount, config, shift, shiftTags);
          return {
            worker,
            ...result
          };
        })
        .filter((evaluation) => evaluation.score > -120)
        .sort((a, b) => {
          if (b.normalized !== a.normalized) {
            return b.normalized - a.normalized;
          }
          if (b.score !== a.score) {
            return b.score - a.score;
          }
          const usageA = workerUsage.get(a.worker.id) || 0;
          const usageB = workerUsage.get(b.worker.id) || 0;
          return usageA - usageB;
        });

      const availableCandidates = [...evaluations];

      const pickCandidate = (predicate) => {
        let bestIndex = -1;
        let bestCandidate = null;
        for (let idx = 0; idx < availableCandidates.length; idx += 1) {
          const candidate = availableCandidates[idx];
          if (!predicate(candidate)) {
            continue;
          }
          if (!bestCandidate
            || candidate.normalized > bestCandidate.normalized
            || (candidate.normalized === bestCandidate.normalized && candidate.score > bestCandidate.score)) {
            bestCandidate = candidate;
            bestIndex = idx;
          }
        }

        if (bestIndex === -1) {
          return null;
        }

        return availableCandidates.splice(bestIndex, 1)[0];
      };

      const roleFillOrder = Array.from(roleNeeds.entries())
        .filter(([, count]) => count > 0)
        .flatMap(([role, count]) => new Array(count).fill(role))
        .sort((a, b) => rolePriority(b) - rolePriority(a));

      for (const role of roleFillOrder) {
        if ((roleNeeds.get(role) || 0) === 0 || assigned.length >= targetTeamSize) {
          continue;
        }
        const candidate = pickCandidate((item) => Array.isArray(item.roleMatches) && item.roleMatches.includes(role));
        if (!candidate) {
          continue;
        }
        takeWorker(candidate.worker, candidate, role);
      }

      while (assigned.length < targetTeamSize) {
        const candidate = pickCandidate(() => true);
        if (!candidate) {
          break;
        }
        if (assignedWorkers.has(candidate.worker.id) && !allowAssigned) {
          continue;
        }
        takeWorker(candidate.worker, candidate);
      }

      for (const candidate of availableCandidates) {
        if (alternates.length >= 3) {
          break;
        }
        if (candidate.score <= -30) {
          continue;
        }
        alternates.push({
          workerId: candidate.worker.id,
          name: candidate.worker.name,
          position: candidate.worker.position,
          score: Math.round(candidate.score),
          confidence: candidate.normalized,
          reasons: candidate.reasons.slice(0, 3),
          flags: candidate.flags
        });
      }

      const coverageStatus = assigned.length === 0
        ? 'critical'
        : assigned.length < targetTeamSize
          ? 'partial'
          : 'full';

      if (coverageStatus === 'full') {
        fullyCovered += 1;
      } else if (coverageStatus === 'partial') {
        partiallyCovered += 1;
      } else {
        uncovered += 1;
      }

      const shiftConfidence = assigned.length
        ? Math.round(assigned.reduce((sum, item) => sum + item.confidence, 0) / assigned.length)
        : 0;
      confidenceAccumulator += shiftConfidence;

      const unmetRoles = Array.from(roleNeeds.entries())
        .filter(([, count]) => count > 0)
        .map(([role, count]) => `${role} (${count})`);

      const notes = [];
      if (teamSizeExpanded) {
        notes.push('Rol gereksinimleri nedeniyle ekip genişletildi.');
      }
      if (policyInfo.maxRegions === 1) {
        notes.push('Tek bölge politikası: seçili bölge öncelik sıralamasına göre belirlendi.');
      }
      if (unmetRoles.length) {
        notes.push(`Eksik rol: ${unmetRoles.join(', ')}`);
      }
      if (coverageStatus !== 'full') {
        notes.push('Kadronun tamamı dolmadı.');
      }

      plan.push({
        region: {
          id: config.regionId,
          name: config.regionName || 'Genel Bölge',
          description: config.regionDescription || null
        },
        shift: {
          id: shift.id,
          name: shift.name,
          startTime: shift.startTime,
          endTime: shift.endTime,
          description: shift.description,
          currentInstance: shift.currentInstance || null
        },
        regionShiftId: config.id,
        priority: config.priority,
        requirements: config.requirements || [],
        targetTeamSize,
        coverageStatus,
        confidence: shiftConfidence,
        assigned,
        alternates,
        notes,
        summaryText: `${assigned.length}/${targetTeamSize} personel önerildi`,
        policyMeta: policyInfo
      });

      if ((policyInfo.maxRegions === 1 || policyInfo.minRegions === 1) && config.regionId != null && !singleRegionSelections.has(config.shiftId)) {
        singleRegionSelections.set(config.shiftId, config.regionId);
      }
    }

    const totalShifts = plan.length;
    const coverageRate = totalShifts ? Math.round((fullyCovered / totalShifts) * 100) : 0;
    const averageConfidence = totalShifts ? Math.round(confidenceAccumulator / totalShifts) : 0;
    const reusedWorkers = Array.from(workerUsage.values()).filter((count) => count > 1).length;

      const summary = {
      totalShifts,
      totalAssignments: assignmentCount,
      fullyCovered,
      partiallyCovered,
      uncovered,
      coverageRate,
      averageConfidence,
      reusedWorkers,
      flaggedFatigue: fatigueAlerts,
      uniqueWorkers: workerUsage.size
    };

    const insights = [...policyWarnings];
    if (summary.uncovered > 0) {
      insights.push(`${summary.uncovered} bölge vardiyası boş kaldı, manuel aksiyon gerekli.`);
    }
    if (summary.partiallyCovered > 0) {
      insights.push(`${summary.partiallyCovered} bölge vardiyası kısmi dolu, destek ekibi planlayın.`);
    }
    if (summary.reusedWorkers > 0) {
      insights.push(`${summary.reusedWorkers} personel birden fazla bölge vardiyasına önerildi.`);
    }
    if (fatigueAlerts > 0) {
      insights.push(`${fatigueAlerts} öneride yorgunluk veya saat sınırı uyarısı var.`);
    }
    if (!insights.length) {
      insights.push('Plan dengeli görünüyor; öneriler uygulamaya hazır.');
    }

    if (Math.abs(preferenceBias - 1) > 0.01) {
      insights.push(`Personel tercih etkisi ${preferenceBias.toFixed(1)}x olarak uygulandı.`);
    }
    if (minRestDays > 0) {
      insights.push(`Plan minimum ${minRestDays} gün dinlenme şartını uyguluyor.`);
    }

    if (singleRegionSelections.size) {
      singleRegionSelections.forEach((regionId, shiftId) => {
        const shiftName = shiftById.get(shiftId)?.name || `Shift ${shiftId}`;
        const regionName = regionNameLookup.get(regionId) || 'Genel Bölge';
        insights.push(`${shiftName} rotasyonda ${regionName} bölgesine planlandı.`);
      });

      await runTransaction(async () => {
        for (const [shiftId, regionId] of singleRegionSelections.entries()) {
          await run('DELETE FROM shift_region_history WHERE shift_id = ? AND assignment_date = ?', [shiftId, targetDate]);
          await run('INSERT INTO shift_region_history (shift_id, region_id, assignment_date) VALUES (?, ?, ?)', [shiftId, regionId, targetDate]);
        }
      });
    }

      return {
        date: targetDate,
        dayKey,
        generatedAt: new Date().toISOString(),
        options: { allowAssigned, strategy, includeFatigue, teamSize: options.teamSize || null, preferenceBias, minRestDays },
        summary,
        plan,
        insights
      };
  };
  const listVehicles = async ({ organizationId } = {}) => {
    const orgId = resolveOrganizationId(organizationId);
    return wrapAll(`
      SELECT id,
             plate,
             type,
             status,
             brand,
             model,
             category,
             production_year AS productionYear,
             usage_location AS usageLocation,
             fuel_type AS fuelType,
             last_task AS lastTask,
             last_known_latitude AS lastKnownLatitude,
             last_known_longitude AS lastKnownLongitude,
             notes,
             organization_id AS organizationId
      FROM vehicles
      WHERE organization_id = ?
      ORDER BY id ASC
    `, [orgId]);
  };

  const getVehicleById = async (id, organizationId = DEFAULT_ORGANIZATION_ID) => {
    const orgId = resolveOrganizationId(organizationId);
    return wrapGet(`
      SELECT id,
             plate,
             type,
             status,
             brand,
             model,
             category,
             production_year AS productionYear,
             usage_location AS usageLocation,
             fuel_type AS fuelType,
             last_task AS lastTask,
             last_known_latitude AS lastKnownLatitude,
             last_known_longitude AS lastKnownLongitude,
             notes,
             organization_id AS organizationId
      FROM vehicles WHERE id = ? AND organization_id = ?
    `, [id, orgId]);
  };

  const createVehicle = async ({
    plate,
    type,
    status = 'available',
    brand = null,
    model = null,
    category = null,
    productionYear = null,
    usageLocation = null,
    fuelType = null,
    lastTask = null,
    lastKnownLatitude = null,
    lastKnownLongitude = null,
    notes = null,
    organizationId = DEFAULT_ORGANIZATION_ID
  }) => {
    if (!plate) {
      throw new Error('Vehicle plate is required.');
    }

    const resolvedType = type || category || 'Araç';
    const orgId = resolveOrganizationId(organizationId);

    const result = await run(
      `INSERT INTO vehicles (
        organization_id, plate, type, status, brand, model, category, production_year,
        usage_location, fuel_type, last_task, last_known_latitude,
        last_known_longitude, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orgId,
        plate,
        resolvedType,
        status || 'available',
        brand,
        model,
        category,
        productionYear,
        usageLocation,
        fuelType,
        lastTask,
        lastKnownLatitude,
        lastKnownLongitude,
        notes
      ]
    );

    return result.lastID;
  };

  const updateVehicle = async (id, {
    plate,
    type,
    status,
    brand,
    model,
    category,
    productionYear,
    usageLocation,
    fuelType,
    lastTask,
    lastKnownLatitude,
    lastKnownLongitude,
    notes,
    organizationId = DEFAULT_ORGANIZATION_ID
  }) => {
    const orgId = resolveOrganizationId(organizationId);
    const existing = await wrapGet('SELECT id FROM vehicles WHERE id = ? AND organization_id = ?', [id, orgId]);
    if (!existing) {
      throw new Error('Vehicle not found.');
    }

    const updates = [];
    const params = [];

    if (plate !== undefined) {
      updates.push('plate = ?');
      params.push(plate);
    }
    if (type !== undefined) {
      updates.push('type = ?');
      params.push(type);
    }
    if (status !== undefined) {
      updates.push('status = ?');
      params.push(status);
    }
    if (brand !== undefined) {
      updates.push('brand = ?');
      params.push(brand);
    }
    if (model !== undefined) {
      updates.push('model = ?');
      params.push(model);
    }
    if (category !== undefined) {
      updates.push('category = ?');
      params.push(category);
    }
    if (productionYear !== undefined) {
      updates.push('production_year = ?');
      params.push(productionYear);
    }
    if (usageLocation !== undefined) {
      updates.push('usage_location = ?');
      params.push(usageLocation);
    }
    if (fuelType !== undefined) {
      updates.push('fuel_type = ?');
      params.push(fuelType);
    }
    if (lastTask !== undefined) {
      updates.push('last_task = ?');
      params.push(lastTask);
    }
    if (lastKnownLatitude !== undefined) {
      updates.push('last_known_latitude = ?');
      params.push(lastKnownLatitude);
    }
    if (lastKnownLongitude !== undefined) {
      updates.push('last_known_longitude = ?');
      params.push(lastKnownLongitude);
    }
    if (notes !== undefined) {
      updates.push('notes = ?');
      params.push(notes);
    }

    if (updates.length) {
      params.push(id, orgId);
      await run(`UPDATE vehicles SET ${updates.join(', ')} WHERE id = ? AND organization_id = ?`, params);
    }
  };

  const deleteVehicle = async (id, organizationId = DEFAULT_ORGANIZATION_ID) => {
    const orgId = resolveOrganizationId(organizationId);
    const existing = await wrapGet('SELECT id FROM vehicles WHERE id = ? AND organization_id = ?', [id, orgId]);
    if (!existing) {
      const error = new Error('Vehicle not found.');
      error.code = 'VEHICLE_NOT_FOUND';
      throw error;
    }
    await run('DELETE FROM shift_vehicle_assignments WHERE vehicle_id = ?', [id]);
    await run('DELETE FROM vehicles WHERE id = ? AND organization_id = ?', [id, orgId]);
  };

  const listRegions = async ({ organizationId } = {}) => {
    const orgId = resolveOrganizationId(organizationId);
    return wrapAll('SELECT id, name, description, organization_id AS organizationId FROM regions WHERE organization_id = ? ORDER BY id ASC', [orgId]);
  };

  const listRegionShiftConfigs = async ({ organizationId } = {}) => {
    const orgId = resolveOrganizationId(organizationId);
    const regionShifts = await wrapAll(`
      SELECT rs.id,
             rs.region_id AS regionId,
             rs.shift_id AS shiftId,
             rs.required_team_size AS requiredTeamSize,
             rs.priority,
             r.name AS regionName,
             r.description AS regionDescription,
             s.name AS shiftName,
             s.start_time AS startTime,
             s.end_time AS endTime,
             s.description AS shiftDescription,
             rs.organization_id AS organizationId
      FROM region_shifts rs
      JOIN regions r ON r.id = rs.region_id
      JOIN shifts s ON s.id = rs.shift_id
      WHERE rs.organization_id = ?
      ORDER BY r.id ASC, rs.priority DESC
    `, [orgId]);

    if (!regionShifts.length) {
      return [];
    }

    const ids = regionShifts.map((rs) => rs.id);
    const placeholders = ids.map(() => '?').join(',');
    const requirements = await wrapAll(
      `SELECT region_shift_id AS regionShiftId, role, required_count AS requiredCount, notes
       FROM shift_requirements
       WHERE region_shift_id IN (${placeholders})`,
      ids
    );

    const requirementsByRegionShift = new Map();
    requirements.forEach((row) => {
      if (!requirementsByRegionShift.has(row.regionShiftId)) {
        requirementsByRegionShift.set(row.regionShiftId, []);
      }
      requirementsByRegionShift.get(row.regionShiftId).push({
        role: row.role,
        requiredCount: Number(row.requiredCount),
        notes: row.notes || null
      });
    });

    return regionShifts.map((item) => ({
      ...item,
      requiredTeamSize: Number(item.requiredTeamSize),
      priority: Number(item.priority),
      requirements: requirementsByRegionShift.get(item.id) || []
    }));
  };

  const getRegionById = async (id, organizationId = DEFAULT_ORGANIZATION_ID) => {
    const orgId = resolveOrganizationId(organizationId);
    return wrapGet('SELECT id, name, description FROM regions WHERE id = ? AND organization_id = ?', [id, orgId]);
  };

  const createRegion = async ({ name, description = null, organizationId = DEFAULT_ORGANIZATION_ID }) => {
    if (!name || !name.trim()) {
      throw new Error('Region name is required.');
    }
    const orgId = resolveOrganizationId(organizationId);
    const result = await run('INSERT INTO regions (organization_id, name, description) VALUES (?, ?, ?)', [orgId, name.trim(), description || null]);
    return result.lastID;
  };

  const updateRegion = async (id, { name, description, organizationId = DEFAULT_ORGANIZATION_ID }) => {
    const orgId = resolveOrganizationId(organizationId);
    const existing = await getRegionById(id, orgId);
    if (!existing) {
      throw new Error('Region not found.');
    }

    const updates = [];
    const params = [];

    if (name !== undefined) {
      if (!name || !name.trim()) {
        throw new Error('Region name cannot be empty.');
      }
      updates.push('name = ?');
      params.push(name.trim());
    }

    if (description !== undefined) {
      updates.push('description = ?');
      params.push(description || null);
    }

    if (updates.length) {
      params.push(id, orgId);
      await run(`UPDATE regions SET ${updates.join(', ')} WHERE id = ? AND organization_id = ?`, params);
    }
  };

  const deleteRegion = async (id, organizationId = DEFAULT_ORGANIZATION_ID) => {
    const orgId = resolveOrganizationId(organizationId);
    const existing = await getRegionById(id, orgId);
    if (!existing) {
      throw new Error('Region not found.');
    }
    await run('DELETE FROM regions WHERE id = ? AND organization_id = ?', [id, orgId]);
  };

  const getRegionShiftById = async (id, organizationId = DEFAULT_ORGANIZATION_ID) => {
    const orgId = resolveOrganizationId(organizationId);
    const config = await wrapGet(`
      SELECT rs.id,
             rs.region_id AS regionId,
             rs.shift_id AS shiftId,
             rs.required_team_size AS requiredTeamSize,
             rs.priority,
             r.name AS regionName,
             r.description AS regionDescription,
             s.name AS shiftName,
             s.start_time AS startTime,
             s.end_time AS endTime,
             s.description AS shiftDescription,
             rs.organization_id AS organizationId
      FROM region_shifts rs
      JOIN regions r ON r.id = rs.region_id
      JOIN shifts s ON s.id = rs.shift_id
      WHERE rs.id = ? AND rs.organization_id = ?
    `, [id, orgId]);

    if (!config) {
      return null;
    }

    const requirements = await wrapAll(
      'SELECT role, required_count AS requiredCount, notes FROM shift_requirements WHERE region_shift_id = ?',
      [id]
    );

    return {
      ...config,
      requiredTeamSize: Number(config.requiredTeamSize),
      priority: Number(config.priority),
      requirements: requirements.map((req) => ({
        role: req.role,
        requiredCount: Number(req.requiredCount),
        notes: req.notes || null
      }))
    };
  };

  const createRegionShift = async ({
    regionId,
    shiftId,
    requiredTeamSize = 4,
    priority = 1,
    requirements = [],
    organizationId = DEFAULT_ORGANIZATION_ID
  }) => {
    if (!regionId || !shiftId) {
      throw new Error('regionId ve shiftId alanları zorunludur.');
    }

    const orgId = resolveOrganizationId(organizationId);

    const region = await wrapGet('SELECT id, organization_id FROM regions WHERE id = ? AND organization_id = ?', [regionId, orgId]);
    if (!region) {
      throw new Error('Region not found.');
    }

    const shift = await wrapGet('SELECT id FROM shifts WHERE id = ?', [shiftId]);
    if (!shift) {
      throw new Error('Shift not found.');
    }

    return runTransaction(async () => {
      const result = await run(
        'INSERT INTO region_shifts (organization_id, region_id, shift_id, required_team_size, priority) VALUES (?, ?, ?, ?, ?)',
        [orgId, regionId, shiftId, requiredTeamSize, priority]
      );
      const regionShiftId = result.lastID;

      await run('DELETE FROM shift_requirements WHERE region_shift_id = ?', [regionShiftId]);
      for (const req of requirements) {
        const role = (req.role || '').trim();
        if (!role) {
          continue;
        }
        await run(
          'INSERT INTO shift_requirements (region_shift_id, role, required_count, notes) VALUES (?, ?, ?, ?)',
          [regionShiftId, role, Number(req.requiredCount) || 1, req.notes || null]
        );
      }

      return regionShiftId;
    });
  };

  const updateRegionShift = async (id, {
    regionId,
    shiftId,
    requiredTeamSize,
    priority,
    requirements = [],
    organizationId = DEFAULT_ORGANIZATION_ID
  }) => {
    const orgId = resolveOrganizationId(organizationId);
    const existing = await wrapGet('SELECT id, organization_id FROM region_shifts WHERE id = ? AND organization_id = ?', [id, orgId]);
    if (!existing) {
      throw new Error('Region shift configuration not found.');
    }

    return runTransaction(async () => {
      const updates = [];
      const params = [];

      if (regionId !== undefined) {
        const region = await wrapGet('SELECT id FROM regions WHERE id = ? AND organization_id = ?', [regionId, orgId]);
        if (!region) {
          throw new Error('Region not found.');
        }
        updates.push('region_id = ?');
        params.push(regionId);
      }

      if (shiftId !== undefined) {
        const shift = await wrapGet('SELECT id FROM shifts WHERE id = ?', [shiftId]);
        if (!shift) {
          throw new Error('Shift not found.');
        }
        updates.push('shift_id = ?');
        params.push(shiftId);
      }

      if (requiredTeamSize !== undefined) {
        updates.push('required_team_size = ?');
        params.push(requiredTeamSize);
      }

      if (priority !== undefined) {
        updates.push('priority = ?');
        params.push(priority);
      }

      if (updates.length) {
        params.push(id, orgId);
        await run(`UPDATE region_shifts SET ${updates.join(', ')} WHERE id = ? AND organization_id = ?`, params);
      }

      await run('DELETE FROM shift_requirements WHERE region_shift_id = ?', [id]);
      for (const req of requirements) {
        const role = (req.role || '').trim();
        if (!role) {
          continue;
        }
        await run(
          'INSERT INTO shift_requirements (region_shift_id, role, required_count, notes) VALUES (?, ?, ?, ?)',
          [id, role, Number(req.requiredCount) || 1, req.notes || null]
        );
      }
    });
  };

  const deleteRegionShift = async (id, organizationId = DEFAULT_ORGANIZATION_ID) => {
    const orgId = resolveOrganizationId(organizationId);
    const existing = await wrapGet('SELECT id FROM region_shifts WHERE id = ? AND organization_id = ?', [id, orgId]);
    if (!existing) {
      throw new Error('Region shift configuration not found.');
    }
    await run('DELETE FROM region_shifts WHERE id = ? AND organization_id = ?', [id, orgId]);
  };

  const listVehicleIssues = async () => {
    return wrapAll(`
      SELECT vi.id,
             vi.vehicle_id AS vehicleId,
             vi.title,
             vi.description,
             vi.status,
             vi.severity,
             vi.reported_at AS reportedAt,
             vi.reported_by AS reportedBy,
             vi.resolution_notes AS resolutionNotes,
             vi.resolved_at AS resolvedAt,
             v.plate,
             v.type,
             v.status AS vehicleStatus,
             v.notes AS vehicleNotes
      FROM vehicle_issues vi
      JOIN vehicles v ON v.id = vi.vehicle_id
      ORDER BY vi.reported_at DESC, vi.id DESC
    `);
  };

  const getVehicleIssueById = async (id) => {
    return wrapGet(`
      SELECT vi.id,
             vi.vehicle_id AS vehicleId,
             vi.title,
             vi.description,
             vi.status,
             vi.severity,
             vi.reported_at AS reportedAt,
             vi.reported_by AS reportedBy,
             vi.resolution_notes AS resolutionNotes,
             vi.resolved_at AS resolvedAt,
             v.plate,
             v.type,
             v.status AS vehicleStatus,
             v.notes AS vehicleNotes
      FROM vehicle_issues vi
      JOIN vehicles v ON v.id = vi.vehicle_id
      WHERE vi.id = ?
    `, [id]);
  };

  const createVehicleIssue = async ({
    vehicleId,
    title,
    description = null,
    status = 'open',
    severity = 'medium',
    reportedAt = null,
    reportedBy = null,
    resolutionNotes = null,
    resolvedAt = null
  }) => {
    if (!vehicleId || !title) {
      throw new Error('Missing required issue fields.');
    }

    const vehicle = await wrapGet('SELECT id FROM vehicles WHERE id = ?', [vehicleId]);
    if (!vehicle) {
      throw new Error('Vehicle not found for issue.');
    }

    const normalizedStatus = (status || 'open').toLowerCase();
    if (!VEHICLE_ISSUE_ALLOWED_STATUSES.has(normalizedStatus)) {
      throw new Error('Invalid issue status.');
    }

    const normalizedSeverity = (severity || 'medium').toLowerCase();
    if (!VEHICLE_ISSUE_ALLOWED_SEVERITIES.has(normalizedSeverity)) {
      throw new Error('Invalid issue severity.');
    }

    const timestamp = reportedAt || new Date().toISOString();

    const result = await run(
      `INSERT INTO vehicle_issues (
        vehicle_id, title, description, status, severity, reported_at, reported_by, resolution_notes, resolved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      , [vehicleId, title, description || null, normalizedStatus, normalizedSeverity, timestamp, reportedBy || null, resolutionNotes || null, resolvedAt || null]
    );

    return result.lastID;
  };

  const updateVehicleIssue = async (id, {
    title,
    description,
    status,
    severity,
    reportedAt,
    reportedBy,
    resolutionNotes,
    resolvedAt
  }) => {
    const existing = await wrapGet('SELECT id FROM vehicle_issues WHERE id = ?', [id]);
    if (!existing) {
      throw new Error('Vehicle issue not found.');
    }

    const updates = [];
    const params = [];

    if (title !== undefined) {
      if (!title) {
        throw new Error('Issue title cannot be empty.');
      }
      updates.push('title = ?');
      params.push(title);
    }

    if (description !== undefined) {
      updates.push('description = ?');
      params.push(description || null);
    }

    if (status !== undefined) {
      const normalizedStatus = status.toLowerCase();
      if (!VEHICLE_ISSUE_ALLOWED_STATUSES.has(normalizedStatus)) {
        throw new Error('Invalid issue status.');
      }
      updates.push('status = ?');
      params.push(normalizedStatus);
    }

    if (severity !== undefined) {
      const normalizedSeverity = severity.toLowerCase();
      if (!VEHICLE_ISSUE_ALLOWED_SEVERITIES.has(normalizedSeverity)) {
        throw new Error('Invalid issue severity.');
      }
      updates.push('severity = ?');
      params.push(normalizedSeverity);
    }

    if (reportedAt !== undefined) {
      updates.push('reported_at = ?');
      params.push(reportedAt);
    }

    if (reportedBy !== undefined) {
      updates.push('reported_by = ?');
      params.push(reportedBy || null);
    }

    if (resolutionNotes !== undefined) {
      updates.push('resolution_notes = ?');
      params.push(resolutionNotes || null);
    }

    if (resolvedAt !== undefined) {
      updates.push('resolved_at = ?');
      params.push(resolvedAt || null);
    }

    if (!updates.length) {
      return;
    }

    params.push(id);
    await run(`UPDATE vehicle_issues SET ${updates.join(', ')} WHERE id = ?`, params);
  };

  const getUserByUsername = async (username) => {
    return wrapGet(`
      SELECT id,
             username,
             password_hash AS passwordHash,
             role,
             department_key AS departmentKey,
             full_name AS fullName,
             email,
             phone,
             avatar_url AS avatarUrl,
             token_version AS tokenVersion,
             last_login_at AS lastLoginAt,
             created_at AS createdAt,
             updated_at AS updatedAt
      FROM users
      WHERE username = ?
    `, [username]);
  };

  const getUserById = async (id) => {
    return wrapGet(`
      SELECT id,
             username,
             password_hash AS passwordHash,
             role,
             department_key AS departmentKey,
             full_name AS fullName,
             email,
             phone,
             avatar_url AS avatarUrl,
             token_version AS tokenVersion,
             last_login_at AS lastLoginAt,
             created_at AS createdAt,
             updated_at AS updatedAt
      FROM users
      WHERE id = ?
    `, [id]);
  };

  const listUsers = async () => {
    return wrapAll(`
      SELECT id,
             username,
             role,
             department_key AS departmentKey,
             full_name AS fullName,
             email,
             phone,
             avatar_url AS avatarUrl,
             created_at AS createdAt,
             updated_at AS updatedAt,
             last_login_at AS lastLoginAt
      FROM users
      ORDER BY username ASC
    `);
  };

  const createUserAccount = async ({ username, password, role, departmentKey, fullName, email, phone, avatarUrl }) => {
    if (!username || !username.trim() || !password || !role) {
      throw new Error('Username, password and role are required.');
    }

    const normalizedUsername = username.trim();
    const normalizedRole = role.trim().toLowerCase();
    if (!USER_ALLOWED_ROLES.has(normalizedRole)) {
      throw new Error('Role must be admin, supervisor or mayor.');
    }

    const existing = await wrapGet('SELECT id FROM users WHERE username = ?', [normalizedUsername]);
    if (existing) {
      throw new Error('Username already in use.');
    }

    const passwordText = String(password);
    if (passwordText.length < 6) {
      throw new Error('Password must be at least 6 characters.');
    }

    const passwordHash = bcrypt.hashSync(passwordText, 10);
    const now = new Date().toISOString();
    let normalizedDepartmentKey = departmentKey != null ? String(departmentKey).trim() : null;

    if (normalizedDepartmentKey === '') {
      normalizedDepartmentKey = null;
    }

    if (normalizedRole === 'supervisor') {
      if (!normalizedDepartmentKey) {
        throw new Error('Supervisors must have an assigned department.');
      }
      const departmentId = Number.parseInt(normalizedDepartmentKey, 10);
      if (!Number.isFinite(departmentId)) {
        throw new Error('Department key must be a numeric region id.');
      }
      const region = await getRegionById(departmentId, DEFAULT_ORGANIZATION_ID);
      if (!region) {
        throw new Error('Department not found.');
      }
      normalizedDepartmentKey = String(region.id);
    } else {
      normalizedDepartmentKey = null;
    }

    const result = await run(
      'INSERT INTO users (username, password_hash, role, department_key, full_name, email, phone, avatar_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [normalizedUsername, passwordHash, normalizedRole, normalizedDepartmentKey, fullName || null, email || null, phone || null, avatarUrl || null, now, now]
    );

    return wrapGet(`
      SELECT id,
             username,
             role,
             department_key AS departmentKey,
             full_name AS fullName,
             email,
             phone,
             avatar_url AS avatarUrl,
             created_at AS createdAt,
             updated_at AS updatedAt,
             last_login_at AS lastLoginAt
      FROM users
      WHERE id = ?
    `, [result.lastID]);
  };

  const updateUserAccount = async (id, { role, password, departmentKey, fullName, email, phone, avatarUrl }) => {
    const existing = await getUserById(id);
    if (!existing) {
      throw new Error('User not found.');
    }

    const updates = [];
    const params = [];
    const now = new Date().toISOString();
    let bumpTokenVersion = false;
    let targetRole = existing.role;

    if (role !== undefined) {
      const normalizedRole = String(role).trim().toLowerCase();
      if (!USER_ALLOWED_ROLES.has(normalizedRole)) {
        throw new Error('Role must be admin, supervisor or mayor.');
      }
      updates.push('role = ?');
      params.push(normalizedRole);
      targetRole = normalizedRole;
    }

    if (password) {
      const passwordText = String(password);
      if (passwordText.length < 6) {
        throw new Error('Password must be at least 6 characters.');
      }
      const passwordHash = bcrypt.hashSync(passwordText, 10);
      updates.push('password_hash = ?');
      params.push(passwordHash);
      updates.push('password_changed_at = ?');
      params.push(now);
      bumpTokenVersion = true;
    }

    if (fullName !== undefined) {
      updates.push('full_name = ?');
      params.push(fullName || null);
    }

    if (email !== undefined) {
      updates.push('email = ?');
      params.push(email || null);
    }

    if (phone !== undefined) {
      updates.push('phone = ?');
      params.push(phone || null);
    }

    if (avatarUrl !== undefined) {
      updates.push('avatar_url = ?');
      params.push(avatarUrl || null);
    }

    let departmentShouldUpdate = departmentKey !== undefined;
    let departmentValue = departmentShouldUpdate
      ? (departmentKey != null ? String(departmentKey).trim() : null)
      : existing.departmentKey != null
        ? String(existing.departmentKey)
        : null;

    if (departmentShouldUpdate && departmentValue === '') {
      departmentValue = null;
    }

    if (targetRole === 'supervisor') {
      if (!departmentShouldUpdate && !departmentValue) {
        departmentShouldUpdate = true;
        departmentValue = existing.departmentKey != null ? String(existing.departmentKey) : null;
      }
      if (!departmentValue) {
        throw new Error('Supervisors must have an assigned department.');
      }
      const departmentId = Number.parseInt(departmentValue, 10);
      if (!Number.isFinite(departmentId)) {
        throw new Error('Department key must be a numeric region id.');
      }
      const region = await getRegionById(departmentId, DEFAULT_ORGANIZATION_ID);
      if (!region) {
        throw new Error('Department not found.');
      }
      departmentValue = String(region.id);
      departmentShouldUpdate = true;
    } else if (departmentShouldUpdate || (existing.departmentKey && targetRole !== 'supervisor')) {
      departmentShouldUpdate = true;
      departmentValue = null;
    }

    if (departmentShouldUpdate) {
      updates.push('department_key = ?');
      params.push(departmentValue || null);
    }

    if (!updates.length) {
      return wrapGet(`
        SELECT id,
               username,
               role,
               department_key AS departmentKey,
               full_name AS fullName,
               email,
               phone,
               avatar_url AS avatarUrl,
               created_at AS createdAt,
               updated_at AS updatedAt,
               last_login_at AS lastLoginAt
        FROM users WHERE id = ?
      `, [id]);
    }

    updates.push('updated_at = ?');
    params.push(now);
    if (bumpTokenVersion) {
      updates.push('token_version = token_version + 1');
    }

    params.push(id);
    await run(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

    return wrapGet(`
      SELECT id,
             username,
             role,
             department_key AS departmentKey,
             full_name AS fullName,
             email,
             phone,
             avatar_url AS avatarUrl,
             created_at AS createdAt,
             updated_at AS updatedAt,
             last_login_at AS lastLoginAt
      FROM users WHERE id = ?
    `, [id]);
  };

  const deleteUserAccount = async (id) => {
    await run('DELETE FROM users WHERE id = ?', [id]);
  };

  const updateUserProfile = async (id, { fullName, email, phone, avatarUrl }) => {
    const existing = await getUserById(id);
    if (!existing) {
      throw new Error('User not found.');
    }

    const updates = [];
    const params = [];
    const now = new Date().toISOString();

    if (fullName !== undefined) {
      updates.push('full_name = ?');
      params.push(fullName || null);
    }

    if (email !== undefined) {
      updates.push('email = ?');
      params.push(email || null);
    }

    if (phone !== undefined) {
      updates.push('phone = ?');
      params.push(phone || null);
    }

    if (avatarUrl !== undefined) {
      updates.push('avatar_url = ?');
      params.push(avatarUrl || null);
    }

    if (!updates.length) {
      return existing;
    }

    updates.push('updated_at = ?');
    params.push(now);
    params.push(id);

    await run(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

    return getUserById(id);
  };

  const recordUserLoginEvent = async ({
    userId,
    eventType,
    success = true,
    message = null,
    ipAddress = null,
    userAgent = null,
    touchLastLogin = false
  }) => {
    if (!userId || !eventType) {
      return;
    }

    await run(
      `INSERT INTO user_login_events (user_id, event_type, success, message, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [userId, eventType, success ? 1 : 0, message || null, ipAddress || null, userAgent || null]
    );

    if (touchLastLogin && success) {
      const now = new Date().toISOString();
      await run(
        'UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?',
        [now, now, userId]
      );
    }
  };

  const listUserLoginEvents = async (userId, limit = 50) => {
    const effectiveLimit = Math.max(1, Math.min(Number(limit) || 20, 200));
    return wrapAll(
      `SELECT id,
              event_type AS eventType,
              event_at AS eventAt,
              success,
              message,
              ip_address AS ipAddress,
              user_agent AS userAgent
       FROM user_login_events
       WHERE user_id = ?
       ORDER BY event_at DESC
       LIMIT ?`,
      [userId, effectiveLimit]
    );
  };

  const findSupervisorForDepartment = async ({ departmentKey, organizationId = DEFAULT_ORGANIZATION_ID }) => {
    if (!departmentKey) {
      return null;
    }
    const normalizedKey = String(departmentKey).trim();
    if (!normalizedKey) {
      return null;
    }
    return wrapGet(
      `SELECT id, username, role, department_key AS departmentKey
         FROM users
        WHERE role = 'supervisor'
          AND department_key = ?
        ORDER BY COALESCE(last_login_at, updated_at, created_at) DESC
        LIMIT 1`,
      [normalizedKey]
    );
  };

  const getVoiceMessageById = async (id, organizationId = DEFAULT_ORGANIZATION_ID) => {
    const orgId = resolveOrganizationId(organizationId);
    return wrapGet(
      `SELECT vm.id,
              vm.organization_id AS organizationId,
              vm.submitted_by_user_id AS submittedByUserId,
              submitter.username AS submittedByUsername,
              vm.assigned_to_user_id AS assignedToUserId,
              assignee.username AS assignedToUsername,
              vm.department_key AS departmentKey,
              vm.department_label AS departmentLabel,
              vm.audio_path AS audioPath,
              vm.audio_mime_type AS audioMimeType,
              vm.transcription_text AS transcriptionText,
              vm.analysis_summary AS analysisSummary,
              vm.analysis_json AS analysisJson,
              vm.status,
              vm.error_message AS errorMessage,
              vm.created_at AS createdAt,
              vm.processed_at AS processedAt,
              vm.assigned_at AS assignedAt,
              vm.acknowledged_at AS acknowledgedAt,
              vm.acknowledged_by_user_id AS acknowledgedByUserId,
              acknowledger.username AS acknowledgedByUsername
         FROM voice_messages vm
         LEFT JOIN users submitter ON submitter.id = vm.submitted_by_user_id
         LEFT JOIN users assignee ON assignee.id = vm.assigned_to_user_id
         LEFT JOIN users acknowledger ON acknowledger.id = vm.acknowledged_by_user_id
        WHERE vm.id = ?
          AND vm.organization_id = ?`,
      [id, orgId]
    );
  };

  const createVoiceMessage = async ({
    organizationId = DEFAULT_ORGANIZATION_ID,
    submittedByUserId,
    assignedToUserId = null,
    departmentKey,
    departmentLabel,
    audioPath,
    audioMimeType,
    status = 'processing'
  }) => {
    if (!submittedByUserId || !audioPath || !departmentKey) {
      throw new Error('submittedByUserId, audioPath and departmentKey are required.');
    }
    if (!VOICE_MESSAGE_STATUSES.has(status)) {
      throw new Error('Invalid voice message status.');
    }
    const orgId = resolveOrganizationId(organizationId);
    const now = new Date().toISOString();
    const normalizedKey = String(departmentKey).trim();
    const normalizedLabel = departmentLabel ? String(departmentLabel).trim() : null;
    const result = await run(
      `INSERT INTO voice_messages (
          organization_id,
          submitted_by_user_id,
          assigned_to_user_id,
          assigned_at,
          department_key,
          department_label,
          audio_path,
          audio_mime_type,
          status,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)` ,
      [
        orgId,
        submittedByUserId,
        assignedToUserId || null,
        assignedToUserId ? now : null,
        normalizedKey,
        normalizedLabel,
        audioPath,
        audioMimeType || null,
        status,
        now
      ]
    );

    return getVoiceMessageById(result.lastID, orgId);
  };

  const updateVoiceMessage = async (id, updates = {}, organizationId = DEFAULT_ORGANIZATION_ID) => {
    if (!id) {
      throw new Error('Voice message id is required.');
    }
    const orgId = resolveOrganizationId(organizationId);
    const sets = [];
    const params = [];

    if (updates.assignedToUserId !== undefined) {
      sets.push('assigned_to_user_id = ?');
      params.push(updates.assignedToUserId || null);
      sets.push('assigned_at = ?');
      params.push(updates.assignedToUserId ? new Date().toISOString() : null);
    }

    if (updates.transcriptionText !== undefined) {
      sets.push('transcription_text = ?');
      params.push(updates.transcriptionText || null);
    }

    if (updates.analysisSummary !== undefined) {
      sets.push('analysis_summary = ?');
      params.push(updates.analysisSummary || null);
    }

    if (updates.analysisJson !== undefined) {
      const jsonValue = updates.analysisJson == null
        ? null
        : typeof updates.analysisJson === 'string'
          ? updates.analysisJson
          : JSON.stringify(updates.analysisJson);
      sets.push('analysis_json = ?');
      params.push(jsonValue);
    }

    if (updates.status !== undefined) {
      const normalizedStatus = String(updates.status).trim().toLowerCase();
      if (!VOICE_MESSAGE_STATUSES.has(normalizedStatus)) {
        throw new Error('Invalid voice message status.');
      }
      sets.push('status = ?');
      params.push(normalizedStatus);
    }

    if (updates.errorMessage !== undefined) {
      sets.push('error_message = ?');
      params.push(updates.errorMessage || null);
    }

    if (updates.processedAt !== undefined) {
      sets.push('processed_at = ?');
      params.push(updates.processedAt || null);
    }

    if (updates.acknowledgedAt !== undefined) {
      sets.push('acknowledged_at = ?');
      params.push(updates.acknowledgedAt || null);
    }

    if (updates.acknowledgedByUserId !== undefined) {
      sets.push('acknowledged_by_user_id = ?');
      params.push(updates.acknowledgedByUserId || null);
    }

    if (!sets.length) {
      return getVoiceMessageById(id, orgId);
    }

    params.push(id, orgId);
    await run(`UPDATE voice_messages SET ${sets.join(', ')} WHERE id = ? AND organization_id = ?`, params);
    return getVoiceMessageById(id, orgId);
  };

  const listVoiceMessages = async ({
    organizationId = DEFAULT_ORGANIZATION_ID,
    assignedToUserId,
    departmentKey,
    submittedByUserId,
    limit = 50
  } = {}) => {
    const orgId = resolveOrganizationId(organizationId);
    const where = ['vm.organization_id = ?'];
    const params = [orgId];

    if (assignedToUserId != null) {
      where.push('vm.assigned_to_user_id = ?');
      params.push(assignedToUserId);
    }

    if (departmentKey) {
      where.push('vm.department_key = ?');
      params.push(String(departmentKey));
    }

    if (submittedByUserId != null) {
      where.push('vm.submitted_by_user_id = ?');
      params.push(submittedByUserId);
    }

    const effectiveLimit = Math.max(1, Math.min(Number(limit) || 50, 200));

    const rows = await wrapAll(
      `SELECT vm.id,
              vm.organization_id AS organizationId,
              vm.submitted_by_user_id AS submittedByUserId,
              submitter.username AS submittedByUsername,
              vm.assigned_to_user_id AS assignedToUserId,
              assignee.username AS assignedToUsername,
              vm.department_key AS departmentKey,
              vm.department_label AS departmentLabel,
              vm.audio_path AS audioPath,
              vm.audio_mime_type AS audioMimeType,
              vm.transcription_text AS transcriptionText,
              vm.analysis_summary AS analysisSummary,
              vm.analysis_json AS analysisJson,
              vm.status,
              vm.error_message AS errorMessage,
              vm.created_at AS createdAt,
              vm.processed_at AS processedAt,
              vm.assigned_at AS assignedAt,
              vm.acknowledged_at AS acknowledgedAt,
              vm.acknowledged_by_user_id AS acknowledgedByUserId,
              acknowledger.username AS acknowledgedByUsername
         FROM voice_messages vm
         LEFT JOIN users submitter ON submitter.id = vm.submitted_by_user_id
         LEFT JOIN users assignee ON assignee.id = vm.assigned_to_user_id
         LEFT JOIN users acknowledger ON acknowledger.id = vm.acknowledged_by_user_id
        WHERE ${where.join(' AND ')}
        ORDER BY vm.created_at DESC
        LIMIT ?`,
      [...params, effectiveLimit]
    );

    return rows;
  };

  // Notification DAL functions
  const createNotification = async ({
    organizationId = DEFAULT_ORGANIZATION_ID,
    userId,
    title,
    message,
    type = 'info',
    priority = null,
    metadata = null
  }) => {
    const orgId = resolveOrganizationId(organizationId);
    const metadataJson = metadata ? JSON.stringify(metadata) : null;
    
    const result = await run(
      `INSERT INTO notifications (
        organization_id,
        user_id,
        title,
        message,
        type,
        priority,
        metadata_json,
        created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        orgId,
        userId,
        title,
        message,
        type,
        priority,
        metadataJson,
        new Date().toISOString()
      ]
    );
    
    return {
      id: result.lastID,
      organizationId: orgId,
      userId,
      title,
      message,
      type,
      priority,
      metadataJson,
      isRead: 0,
      readAt: null,
      createdAt: new Date().toISOString()
    };
  };

  const listNotifications = async ({
    organizationId = DEFAULT_ORGANIZATION_ID,
    userId,
    isRead = null,
    limit = 50
  }) => {
    const orgId = resolveOrganizationId(organizationId);
    const where = ['organization_id = ?', 'user_id = ?'];
    const params = [orgId, userId];

    if (isRead !== null) {
      where.push('is_read = ?');
      params.push(isRead ? 1 : 0);
    }

    const effectiveLimit = Math.max(1, Math.min(Number(limit) || 50, 200));

    const rows = await wrapAll(
      `SELECT id,
              organization_id AS organizationId,
              user_id AS userId,
              title,
              message,
              type,
              priority,
              metadata_json AS metadataJson,
              is_read AS isRead,
              read_at AS readAt,
              created_at AS createdAt
       FROM notifications
       WHERE ${where.join(' AND ')}
       ORDER BY created_at DESC
       LIMIT ?`,
      [...params, effectiveLimit]
    );

    return rows.map((row) => ({
      ...row,
      metadata: row.metadataJson ? JSON.parse(row.metadataJson) : null
    }));
  };

  const markNotificationAsRead = async (id, userId, organizationId = DEFAULT_ORGANIZATION_ID) => {
    const orgId = resolveOrganizationId(organizationId);
    await run(
      `UPDATE notifications
       SET is_read = 1,
           read_at = ?
       WHERE id = ?
         AND user_id = ?
         AND organization_id = ?`,
      [new Date().toISOString(), id, userId, orgId]
    );
    return wrapGet(
      `SELECT id,
              organization_id AS organizationId,
              user_id AS userId,
              title,
              message,
              type,
              priority,
              metadata_json AS metadataJson,
              is_read AS isRead,
              read_at AS readAt,
              created_at AS createdAt
       FROM notifications
       WHERE id = ?`,
      [id]
    );
  };

  const markAllNotificationsAsRead = async (userId, organizationId = DEFAULT_ORGANIZATION_ID) => {
    const orgId = resolveOrganizationId(organizationId);
    await run(
      `UPDATE notifications
       SET is_read = 1,
           read_at = ?
       WHERE user_id = ?
         AND organization_id = ?
         AND is_read = 0`,
      [new Date().toISOString(), userId, orgId]
    );
  };

  const getUnreadNotificationCount = async (userId, organizationId = DEFAULT_ORGANIZATION_ID) => {
    const orgId = resolveOrganizationId(organizationId);
    const row = await wrapGet(
      `SELECT COUNT(*) AS count
       FROM notifications
       WHERE user_id = ?
         AND organization_id = ?
         AND is_read = 0`,
      [userId, orgId]
    );
    return row ? row.count : 0;
  };

  const deleteNotification = async (id, userId, organizationId = DEFAULT_ORGANIZATION_ID) => {
    const orgId = resolveOrganizationId(organizationId);
    await run(
      `DELETE FROM notifications
       WHERE id = ?
         AND user_id = ?
         AND organization_id = ?`,
      [id, userId, orgId]
    );
  };

  return {
    // workers
    listWorkers,
    getWorkerById,
    createWorker: (payload, organizationId) => runTransaction(() => upsertWorkerData(payload, undefined, organizationId)),
    updateWorker: (id, payload, organizationId) => runTransaction(() => upsertWorkerData(payload, id, organizationId)),
    deleteWorker,
    // shifts
    listShiftTemplates,
    getShiftTemplateById,
    createShiftTemplate,
    updateShiftTemplate,
    deleteShiftTemplate,
    listShiftInstances,
    listShiftInstancesInRange,
    getShiftInstanceById,
    createShiftInstance,
    updateShiftInstance,
    setShiftInstanceActive,
    replaceShiftWorkers,
    replaceShiftVehicles,
    generateAIShiftPlan,
    saveAIPlan,
    getAIPlanByDate,
    // vehicles
    listVehicles,
    getVehicleById,
    createVehicle,
    updateVehicle,
    deleteVehicle,
    // vehicle issues
    listVehicleIssues,
    getVehicleIssueById,
    createVehicleIssue: (payload) => runTransaction(() => createVehicleIssue(payload)),
    updateVehicleIssue: (id, payload) => runTransaction(() => updateVehicleIssue(id, payload)),
    getWorkerAssignmentsSummary,
    getVehicleAssignmentsSummary,
    // auth
    getUserByUsername,
    getUserById,
    listUsers,
    createUserAccount,
    updateUserAccount,
    deleteUserAccount,
    updateUserProfile,
    recordUserLoginEvent,
    listUserLoginEvents,
    // voice messages
    findSupervisorForDepartment,
    createVoiceMessage,
    updateVoiceMessage,
    getVoiceMessageById,
    listVoiceMessages,
    // notifications
    createNotification,
    listNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    getUnreadNotificationCount,
    deleteNotification,
    // regions
    listRegions,
    listRegionShiftConfigs,
    getRegionById,
    getRegionShiftById,
    createRegion,
    updateRegion,
    deleteRegion,
    createRegionShift,
    updateRegionShift,
    deleteRegionShift,
    // reports
    createReportRun,
    updateReportRun,
    getLatestReportRun,
    getReportRunById,
    listReportRuns,
    // onboarding
    createPendingSignup,
    getPendingSignupByEmail,
    getPendingSignupById,
    verifyPendingSignup,
    listInvitations,
    createInvitation: createInvitationRecord,
    deleteInvitation,
    acceptInvitation,
    getOrganizationTrialInfo,
    extendOrganizationTrial,
    getProvisioningJobBySignupId,
    getOrganizationById,
    listOrganizationsForUser,
    // raw db instance for legacy code
    db
  };
}

function registerLegacyRoutes({ app, dal, db, authenticateRequest, reportService, broadcastNotification }) {

  // Reporting routes (must stay above default error handler)
  app.get('/reports/runs/latest', authorize('admin', 'supervisor'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const latest = await reportService.getLatest(organizationId);
      if (!latest) {
        return res.status(404).json({ error: 'No reports have been generated yet.' });
      }
      res.json(latest);
    } catch (error) {
      console.error('[reports] failed to load latest run', error);
      res.status(500).json({ error: 'Unable to load latest report.' });
    }
  });

  app.get('/reports/runs', authorize('admin'), async (req, res) => {
    try {
      const limit = Number.parseInt(req.query.limit, 10) || 20;
      const offset = Number.parseInt(req.query.offset, 10) || 0;
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const runs = await reportService.list({ limit, offset, organizationId });
      res.json({ runs });
    } catch (error) {
      console.error('[reports] failed to list runs', error);
      res.status(500).json({ error: 'Unable to list report runs.' });
    }
  });

  app.get('/reports/runs/:id/download', authorize('admin', 'supervisor'), async (req, res) => {
    try {
      const runId = Number(req.params.id);
      const type = (req.query.type || 'pdf').toString().toLowerCase();
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const run = await reportService.getById(runId, organizationId);
      if (!run) {
        return res.status(404).json({ error: 'Report run not found.' });
      }

      const targetPath = type === 'csv' ? run.csvPath : run.pdfPath;
      if (!targetPath) {
        return res.status(404).json({ error: `Requested artifact (${type}) is not available.` });
      }

      if (!fs.existsSync(targetPath)) {
        return res.status(410).json({ error: 'Report file no longer exists on the server.' });
      }

      res.download(targetPath, (err) => {
        if (err) {
          console.error('[reports] download failed', err);
        }
      });
    } catch (error) {
      console.error('[reports] failed to download run', error);
      res.status(500).json({ error: 'Unable to download report.' });
    }
  });

  app.post('/reports/runs', authorize('admin'), async (req, res) => {
    try {
      const { startDate, endDate, recipients } = req.body || {};
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const result = await reportService.run({ startDate, endDate, recipients, triggeredBy: req.user, organizationId });
      res.status(202).json({
        runId: result.runId,
        status: result.status,
        csvPath: result.csvPath,
        pdfPath: result.pdfPath,
        emailStatus: result.emailStatus,
        summary: result.report.summary
      });
    } catch (error) {
      console.error('[reports] manual run failed', error);
      res.status(500).json({ error: error.message || 'Unable to generate report.' });
    }
  });

  app.get('/voice-messages/departments', authorize('admin', 'supervisor', 'mayor'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const regions = await dal.listRegions({ organizationId });
      const departments = regions.map((region) => ({
        key: String(region.id),
        label: region.name,
        description: region.description || null
      }));
      res.json(departments);
    } catch (error) {
      console.error('[voice] failed to list departments', error);
      res.status(500).json({ error: 'Birim listesi getirilemedi.' });
    }
  });

  app.post('/voice-messages', authorize('admin', 'mayor'), async (req, res) => {
    const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
    let audioPath = null;

    try {
      try {
        ensureGoogleAIReady();
      } catch (error) {
        return res.status(503).json({ error: error.message || 'Ses analizi yapılamıyor.' });
      }

      const { departmentKey, departmentLabel, audioBase64, audioMimeType } = req.body || {};
      const normalizedKey = typeof departmentKey === 'number' || typeof departmentKey === 'string'
        ? String(departmentKey).trim()
        : '';
      if (!normalizedKey) {
        return res.status(400).json({ error: 'Lütfen birim seçimi yapın.' });
      }

      const base64Payload = sanitizeBase64Input(audioBase64 || '');
      if (!base64Payload) {
        return res.status(400).json({ error: 'Ses kaydı bulunamadı.' });
      }

      let audioBuffer;
      try {
        audioBuffer = Buffer.from(base64Payload, 'base64');
      } catch (error) {
        return res.status(400).json({ error: 'Ses kaydı çözümlenemedi.' });
      }

      if (!audioBuffer || !audioBuffer.length) {
        return res.status(400).json({ error: 'Ses kaydı boş.' });
      }

      if (audioBuffer.length > MAX_AUDIO_BYTES) {
        const limitMb = Math.round(MAX_AUDIO_BYTES / (1024 * 1024));
        return res.status(413).json({ error: `Ses kaydı ${limitMb}MB sınırını aşıyor.` });
      }

      const departmentId = Number.parseInt(normalizedKey, 10);
      if (!Number.isFinite(departmentId)) {
        return res.status(400).json({ error: 'Geçerli bir birim seçmelisiniz.' });
      }

      const region = await dal.getRegionById(departmentId, organizationId);
      if (!region) {
        return res.status(404).json({ error: 'Seçilen birim bulunamadı.' });
      }

      const supervisor = await dal.findSupervisorForDepartment({ departmentKey: String(region.id), organizationId });
      if (!supervisor) {
        return res.status(409).json({ error: 'Seçilen birime atanmış şef bulunamadı.' });
      }

      ensureDirectoryExists(PATHS.voiceMessagesDir);
      const fileName = `${Date.now()}-${crypto.randomUUID()}.${resolveAudioFileExtension(audioMimeType)}`;
      audioPath = path.join(PATHS.voiceMessagesDir, fileName);
      fs.writeFileSync(audioPath, audioBuffer);

      const voiceRecord = await dal.createVoiceMessage({
        organizationId,
        submittedByUserId: req.user.id,
        assignedToUserId: supervisor.id,
        departmentKey: String(region.id),
        departmentLabel: (departmentLabel || '').trim() || region.name,
        audioPath,
        audioMimeType: audioMimeType || null,
        status: 'processing'
      });

      try {
        const transcriptionText = await transcribeAudioFile(audioPath, audioMimeType);
        const analysis = await analyzeVoiceTranscript({
          transcript: transcriptionText,
          departmentKey: region.id,
          departmentLabel: region.name
        });
        const summary = analysis.summary || (transcriptionText ? transcriptionText.slice(0, 240) : 'İçerik boş.');
        const updated = await dal.updateVoiceMessage(
          voiceRecord.id,
          {
            transcriptionText,
            analysisSummary: summary,
            analysisJson: analysis.details,
            status: 'completed',
            processedAt: new Date().toISOString()
          },
          organizationId
        );
        
        // Create notification for assigned supervisor
        if (updated.assignedToUserId) {
          try {
            const notification = await dal.createNotification({
              organizationId,
              userId: updated.assignedToUserId,
              title: 'Yeni Sesli Talimat',
              message: `${updated.departmentLabel || 'Birim'}: ${summary.substring(0, 100)}${summary.length > 100 ? '...' : ''}`,
              type: 'voice_message',
              priority: analysis.priority || 'normal',
              metadata: {
                voiceMessageId: updated.id,
                departmentKey: updated.departmentKey,
                departmentLabel: updated.departmentLabel,
                urgencyScore: analysis.urgencyScore
              }
            });
            
            // Broadcast notification via WebSocket
            if (broadcastNotification) {
              broadcastNotification(updated.assignedToUserId, notification);
            }
          } catch (notificationError) {
            console.error('[voice] notification creation failed', notificationError);
            // Don't fail the request if notification fails
          }
        }
        
        return res.status(201).json(mapVoiceMessageRow(updated));
      } catch (processingError) {
        console.error('[voice] processing failed', processingError);
        await dal.updateVoiceMessage(
          voiceRecord.id,
          {
            status: 'failed',
            errorMessage: processingError.message || 'Transkripsiyon başarısız oldu.',
            processedAt: new Date().toISOString()
          },
          organizationId
        );
        return res.status(502).json({ error: 'Ses kaydı analiz edilirken hata oluştu.', details: processingError.message });
      }
    } catch (error) {
      if (audioPath) {
        safeUnlink(audioPath);
      }
      console.error('[voice] create message failed', error);
      res.status(500).json({ error: 'Ses kaydı gönderilemedi.' });
    }
  });

  app.get('/voice-messages/inbox', authorize('admin', 'supervisor'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const limit = Number.parseInt(req.query.limit, 10);
      const listParams = {
        organizationId,
        limit: Number.isFinite(limit) ? limit : req.user.role === 'admin' ? 100 : 50
      };

      if (req.user.role === 'supervisor') {
        listParams.assignedToUserId = req.user.id;
      } else if (req.query.assignedTo) {
        const assignedTo = Number.parseInt(req.query.assignedTo, 10);
        if (Number.isFinite(assignedTo)) {
          listParams.assignedToUserId = assignedTo;
        }
      }

      if (req.query.department) {
        listParams.departmentKey = String(req.query.department);
      }

      const messages = await dal.listVoiceMessages(listParams);
      res.json(messages.map(mapVoiceMessageRow));
    } catch (error) {
      console.error('[voice] inbox fetch failed', error);
      res.status(500).json({ error: 'Ses mesajları yüklenemedi.' });
    }
  });

  app.get('/voice-messages/sent', authorize('admin', 'mayor'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const limit = Number.parseInt(req.query.limit, 10);
      const listParams = {
        organizationId,
        limit: Number.isFinite(limit) ? limit : 50
      };

      if (req.user.role === 'mayor') {
        listParams.submittedByUserId = req.user.id;
      } else if (req.query.submittedBy) {
        const submittedBy = Number.parseInt(req.query.submittedBy, 10);
        if (Number.isFinite(submittedBy)) {
          listParams.submittedByUserId = submittedBy;
        }
      }

      const messages = await dal.listVoiceMessages(listParams);
      res.json(messages.map(mapVoiceMessageRow));
    } catch (error) {
      console.error('[voice] sent list failed', error);
      res.status(500).json({ error: 'Gönderilen ses mesajları yüklenemedi.' });
    }
  });

  app.post('/voice-messages/:id/acknowledge', authorize('admin', 'supervisor'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id)) {
        return res.status(400).json({ error: 'Geçerli bir kayıt seçin.' });
      }
      const record = await dal.getVoiceMessageById(id, organizationId);
      if (!record) {
        return res.status(404).json({ error: 'Ses kaydı bulunamadı.' });
      }
      if (req.user.role === 'supervisor' && record.assignedToUserId !== req.user.id) {
        return res.status(403).json({ error: 'Bu kayıt size atanmadı.' });
      }
      const updated = await dal.updateVoiceMessage(
        id,
        {
          status: 'acknowledged',
          acknowledgedAt: new Date().toISOString(),
          acknowledgedByUserId: req.user.id
        },
        organizationId
      );
      res.json(mapVoiceMessageRow(updated));
    } catch (error) {
      console.error('[voice] acknowledge failed', error);
      res.status(500).json({ error: 'Kayıt onaylanamadı.' });
    }
  });

  app.get('/voice-messages/:id/audio', authorize('admin', 'supervisor', 'mayor'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(id)) {
        return res.status(400).json({ error: 'Geçersiz kayıt.' });
      }
      const record = await dal.getVoiceMessageById(id, organizationId);
      if (!record) {
        return res.status(404).json({ error: 'Ses kaydı bulunamadı.' });
      }

      if (req.user.role === 'supervisor' && record.assignedToUserId !== req.user.id) {
        return res.status(403).json({ error: 'Bu kaydı görüntüleme yetkiniz yok.' });
      }

      if (req.user.role === 'mayor' && record.submittedByUserId !== req.user.id) {
        return res.status(403).json({ error: 'Bu kaydı görüntüleme yetkiniz yok.' });
      }

      if (!record.audioPath || !fs.existsSync(record.audioPath)) {
        return res.status(410).json({ error: 'Ses kaydı artık mevcut değil.' });
      }

      const stats = fs.statSync(record.audioPath);
      res.setHeader('Content-Type', record.audioMimeType || 'application/octet-stream');
      res.setHeader('Content-Length', stats.size);
      res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');

      const stream = fs.createReadStream(record.audioPath);
      stream.on('error', (error) => {
        console.error('[voice] audio stream failed', error);
        if (!res.headersSent) {
          res.status(500).end();
        } else {
          res.end();
        }
      });
      stream.pipe(res);
    } catch (error) {
      console.error('[voice] audio fetch failed', error);
      res.status(500).json({ error: 'Ses kaydı aktarılırken hata oluştu.' });
    }
  });

  // Avatar upload endpoint
  app.post('/profile/avatar', authorize('admin', 'supervisor', 'mayor'), async (req, res) => {
    let avatarPath = null;
    
    try {
      const { imageBase64, imageMimeType } = req.body || {};
      
      const base64Payload = sanitizeBase64Input(imageBase64 || '');
      if (!base64Payload) {
        return res.status(400).json({ error: 'Image data required.' });
      }

      let imageBuffer;
      try {
        imageBuffer = Buffer.from(base64Payload, 'base64');
      } catch (error) {
        return res.status(400).json({ error: 'Invalid image data.' });
      }

      if (!imageBuffer || !imageBuffer.length) {
        return res.status(400).json({ error: 'Image data is empty.' });
      }

      const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB
      if (imageBuffer.length > MAX_IMAGE_BYTES) {
        return res.status(413).json({ error: 'Image size exceeds 5MB limit.' });
      }

      // Validate mime type
      const allowedMimeTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
      const normalizedMimeType = (imageMimeType || '').toLowerCase().trim();
      if (!allowedMimeTypes.includes(normalizedMimeType)) {
        return res.status(400).json({ error: 'Unsupported image format. Use JPEG, PNG, GIF, or WebP.' });
      }

      const extensionMap = {
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/png': 'png',
        'image/gif': 'gif',
        'image/webp': 'webp'
      };

      ensureDirectoryExists(PATHS.avatarsDir);
      const fileName = `avatar-${req.user.id}-${Date.now()}.${extensionMap[normalizedMimeType] || 'jpg'}`;
      avatarPath = path.join(PATHS.avatarsDir, fileName);
      fs.writeFileSync(avatarPath, imageBuffer);

      // Delete old avatar if exists
      const existingUser = await dal.getUserById(req.user.id);
      if (existingUser && existingUser.avatarUrl) {
        const oldAvatarPath = path.join(PATHS.avatarsDir, path.basename(existingUser.avatarUrl));
        if (fs.existsSync(oldAvatarPath)) {
          safeUnlink(oldAvatarPath);
        }
      }

      // Update user with avatar URL (relative path)
      const avatarUrl = `/profile/avatar/${fileName}`;
      await dal.updateUserProfile(req.user.id, { avatarUrl });

      res.json({ avatarUrl });
    } catch (error) {
      if (avatarPath) {
        safeUnlink(avatarPath);
      }
      console.error('[profile] avatar upload failed', error);
      res.status(500).json({ error: 'Failed to upload avatar.' });
    }
  });

  // Serve avatar files
  app.get('/profile/avatar/:filename', async (req, res) => {
    try {
      const filename = req.params.filename;
      if (!filename || filename.includes('..') || filename.includes('/')) {
        return res.status(400).json({ error: 'Invalid filename.' });
      }

      const avatarPath = path.join(PATHS.avatarsDir, filename);
      if (!fs.existsSync(avatarPath)) {
        return res.status(404).json({ error: 'Avatar not found.' });
      }

      const ext = path.extname(filename).toLowerCase();
      const mimeTypes = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.gif': 'image/gif',
        '.webp': 'image/webp'
      };

      const mimeType = mimeTypes[ext] || 'application/octet-stream';
      const stats = fs.statSync(avatarPath);
      
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', stats.size);
      res.setHeader('Cache-Control', 'public, max-age=86400'); // 1 day cache

      const stream = fs.createReadStream(avatarPath);
      stream.on('error', (error) => {
        console.error('[profile] avatar stream failed', error);
        if (!res.headersSent) {
          res.status(500).end();
        } else {
          res.end();
        }
      });
      stream.pipe(res);
    } catch (error) {
      console.error('[profile] avatar fetch failed', error);
      res.status(500).json({ error: 'Failed to load avatar.' });
    }
  });

  app.post('/voice-commands/interpret', authorize('admin', 'supervisor', 'mayor'), async (req, res) => {
    try {
      const commandText = typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';
      const saveCommand = req.body?.save !== false; // Save by default
      
      if (!commandText) {
        return res.status(400).json({ error: 'Komut metni bulunamadı.' });
      }
      try {
        ensureGoogleAIReady();
      } catch (error) {
        return res.status(503).json({ error: error.message || 'Komut analizi yapılamıyor.' });
      }
      
      const analysis = await interpretVoiceCommand({ transcript: commandText, role: req.user?.role || 'admin' });
      
      // Save command to database if requested
      let commandId = null;
      if (saveCommand && req.user) {
        const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
        const recommendedActionsJson = Array.isArray(analysis.recommendedActions) 
          ? JSON.stringify(analysis.recommendedActions) 
          : null;
        
        const insertSql = `
          INSERT INTO voice_commands (
            organization_id, user_id, transcript, title, summary, 
            priority, suggested_navigation, recommended_actions, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', CURRENT_TIMESTAMP)
        `;
        
        await new Promise((resolve, reject) => {
          db.run(
            insertSql,
            [
              organizationId,
              req.user.id,
              commandText,
              analysis.title || 'Sesli Komut',
              analysis.summary || commandText,
              analysis.priority || 'belirsiz',
              analysis.suggestedNavigation || null,
              recommendedActionsJson
            ],
            function(err) {
              if (err) return reject(err);
              commandId = this.lastID;
              resolve();
            }
          );
        });
      }
      
      res.json({ 
        transcript: commandText, 
        analysis,
        commandId 
      });
    } catch (error) {
      console.error('[voice-command] interpret failed', error);
      res.status(500).json({ error: 'Komut analizi gerçekleştirilemedi.' });
    }
  });

  // Get voice command history
  app.get('/voice-commands', authorize('admin', 'supervisor', 'mayor'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const userId = req.user?.id;
      const status = req.query.status; // 'pending', 'completed', 'cancelled', or undefined for all
      
      let sql = `
        SELECT 
          id, user_id, transcript, title, summary, priority, 
          suggested_navigation, recommended_actions, status,
          completed_at, created_at
        FROM voice_commands
        WHERE organization_id = ? AND user_id = ?
      `;
      const params = [organizationId, userId];
      
      if (status && VOICE_COMMAND_STATUSES.has(status)) {
        sql += ' AND status = ?';
        params.push(status);
      }
      
      sql += ' ORDER BY created_at DESC LIMIT 100';
      
      const commands = await new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
          if (err) return reject(err);
          resolve((rows || []).map(row => ({
            id: row.id,
            userId: row.user_id,
            transcript: row.transcript,
            title: row.title,
            summary: row.summary,
            priority: row.priority,
            suggestedNavigation: row.suggested_navigation,
            recommendedActions: row.recommended_actions ? JSON.parse(row.recommended_actions) : [],
            status: row.status,
            completedAt: row.completed_at,
            createdAt: row.created_at
          })));
        });
      });
      
      res.json({ commands });
    } catch (error) {
      console.error('[voice-commands] list failed', error);
      res.status(500).json({ error: 'Komut listesi alınamadı.' });
    }
  });

  // Mark voice command as complete
  app.put('/voice-commands/:id/complete', authorize('admin', 'supervisor', 'mayor'), async (req, res) => {
    try {
      const commandId = parseInt(req.params.id, 10);
      const userId = req.user?.id;
      
      if (!commandId || !userId) {
        return res.status(400).json({ error: 'Geçersiz istek.' });
      }
      
      // Verify ownership
      const checkSql = 'SELECT user_id FROM voice_commands WHERE id = ?';
      const command = await new Promise((resolve, reject) => {
        db.get(checkSql, [commandId], (err, row) => {
          if (err) return reject(err);
          resolve(row);
        });
      });
      
      if (!command) {
        return res.status(404).json({ error: 'Komut bulunamadı.' });
      }
      
      if (command.user_id !== userId) {
        return res.status(403).json({ error: 'Bu komutu tamamlamak için yetkiniz yok.' });
      }
      
      const updateSql = `
        UPDATE voice_commands 
        SET status = 'completed', completed_at = CURRENT_TIMESTAMP 
        WHERE id = ?
      `;
      
      await new Promise((resolve, reject) => {
        db.run(updateSql, [commandId], (err) => {
          if (err) return reject(err);
          resolve();
        });
      });
      
      res.json({ success: true, message: 'Komut tamamlandı olarak işaretlendi.' });
    } catch (error) {
      console.error('[voice-commands] complete failed', error);
      res.status(500).json({ error: 'Komut güncellenemedi.' });
    }
  });

  // Delete voice command
  app.delete('/voice-commands/:id', authorize('admin', 'supervisor', 'mayor'), async (req, res) => {
    try {
      const commandId = parseInt(req.params.id, 10);
      const userId = req.user?.id;
      
      if (!commandId || !userId) {
        return res.status(400).json({ error: 'Geçersiz istek.' });
      }
      
      // Verify ownership
      const checkSql = 'SELECT user_id FROM voice_commands WHERE id = ?';
      const command = await new Promise((resolve, reject) => {
        db.get(checkSql, [commandId], (err, row) => {
          if (err) return reject(err);
          resolve(row);
        });
      });
      
      if (!command) {
        return res.status(404).json({ error: 'Komut bulunamadı.' });
      }
      
      if (command.user_id !== userId) {
        return res.status(403).json({ error: 'Bu komutu silmek için yetkiniz yok.' });
      }
      
      const deleteSql = 'DELETE FROM voice_commands WHERE id = ?';
      
      await new Promise((resolve, reject) => {
        db.run(deleteSql, [commandId], (err) => {
          if (err) return reject(err);
          resolve();
        });
      });
      
      res.json({ success: true, message: 'Komut silindi.' });
    } catch (error) {
      console.error('[voice-commands] delete failed', error);
      res.status(500).json({ error: 'Komut silinemedi.' });
    }
  });

  // Notification endpoints
  app.get('/notifications', authorize('admin', 'supervisor', 'mayor'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const userId = req.user?.id;
      const isRead = req.query.unread === 'true' ? false : null;
      const limit = parseInt(req.query.limit, 10) || 50;

      const notifications = await dal.listNotifications({
        organizationId,
        userId,
        isRead,
        limit
      });

      res.json(notifications);
    } catch (error) {
      console.error('[notifications] list failed', error);
      res.status(500).json({ error: 'Bildirimler yüklenemedi.' });
    }
  });

  app.get('/notifications/unread-count', authorize('admin', 'supervisor', 'mayor'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const userId = req.user?.id;

      const count = await dal.getUnreadNotificationCount(userId, organizationId);

      res.json({ count });
    } catch (error) {
      console.error('[notifications] unread count failed', error);
      res.status(500).json({ error: 'Okunmamış bildirim sayısı alınamadı.' });
    }
  });

  app.put('/notifications/:id/read', authorize('admin', 'supervisor', 'mayor'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const notificationId = parseInt(req.params.id, 10);
      const userId = req.user?.id;

      if (!notificationId || !userId) {
        return res.status(400).json({ error: 'Geçersiz istek.' });
      }

      const updated = await dal.markNotificationAsRead(notificationId, userId, organizationId);

      if (!updated) {
        return res.status(404).json({ error: 'Bildirim bulunamadı.' });
      }

      res.json(updated);
    } catch (error) {
      console.error('[notifications] mark read failed', error);
      res.status(500).json({ error: 'Bildirim güncellenemedi.' });
    }
  });

  app.put('/notifications/mark-all-read', authorize('admin', 'supervisor', 'mayor'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const userId = req.user?.id;

      await dal.markAllNotificationsAsRead(userId, organizationId);

      res.json({ success: true, message: 'Tüm bildirimler okundu olarak işaretlendi.' });
    } catch (error) {
      console.error('[notifications] mark all read failed', error);
      res.status(500).json({ error: 'Bildirimler güncellenemedi.' });
    }
  });

  app.delete('/notifications/:id', authorize('admin', 'supervisor', 'mayor'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const notificationId = parseInt(req.params.id, 10);
      const userId = req.user?.id;

      if (!notificationId || !userId) {
        return res.status(400).json({ error: 'Geçersiz istek.' });
      }

      await dal.deleteNotification(notificationId, userId, organizationId);

      res.json({ success: true, message: 'Bildirim silindi.' });
    } catch (error) {
      console.error('[notifications] delete failed', error);
      res.status(500).json({ error: 'Bildirim silinemedi.' });
    }
  });

  // Worker endpoints
  app.get('/workers', authorize('admin'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const workers = await dal.listWorkers({ organizationId });
      res.json(workers);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch workers.' });
    }
  });

  app.get('/workers/:id', authorize('admin'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const worker = await dal.getWorkerById({ id: Number(req.params.id), organizationId });
      if (!worker) {
        return res.status(404).json({ error: 'Worker not found.' });
      }
      res.json(worker);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch worker.' });
    }
  });

  app.post('/workers', authorize('admin'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const errors = validateWorkerPayload(req.body);
      if (errors.length) {
        return res.status(400).json({ error: errors.join(' ') });
      }
      const id = await dal.createWorker(req.body, organizationId);
      const worker = await dal.getWorkerById({ id, organizationId });
      res.status(201).json(worker);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to create worker.' });
    }
  });

  app.put('/workers/:id', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const existing = await dal.getWorkerById({ id, organizationId });
      if (!existing) {
        return res.status(404).json({ error: 'Worker not found.' });
      }
      const errors = validateWorkerPayload(req.body);
      if (errors.length) {
        return res.status(400).json({ error: errors.join(' ') });
      }
      await dal.updateWorker(id, req.body, organizationId);
      const worker = await dal.getWorkerById({ id, organizationId });
      res.json(worker);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to update worker.' });
    }
  });

  app.delete('/workers/:id', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const existing = await dal.getWorkerById({ id, organizationId });
      if (!existing) {
        return res.status(404).json({ error: 'Worker not found.' });
      }
      await dal.deleteWorker(id, organizationId);
      res.status(204).send();
    } catch (error) {
      console.error(error);
      if (error?.code === 'WORKER_NOT_FOUND') {
        return res.status(404).json({ error: 'Worker not found.' });
      }
      res.status(500).json({ error: 'Failed to delete worker.' });
    }
  });

  // AI planner endpoints
  app.get('/ai/shift-plan', authorize('admin', 'supervisor'), async (req, res) => {
    try {
      const date = req.query.date || new Date().toISOString().slice(0, 10);
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const plan = await dal.getAIPlanByDate(date, organizationId);
      if (!plan) {
        return res.status(404).json({ error: 'Plan not found for requested date.' });
      }
      res.json(plan);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: error.message || 'Failed to fetch AI shift plan.' });
    }
  });

  app.get('/ai/shift-plan/report', authorize('admin', 'supervisor'), async (req, res) => {
    try {
      const date = req.query.date || new Date().toISOString().slice(0, 10);
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const plan = await dal.getAIPlanByDate(date, organizationId);
      if (!plan) {
        return res.status(404).type('text/plain').send('Belirtilen tarih için kayıtlı plan bulunamadı.');
      }
      const report = formatShiftPlanAsTable(plan);
      res.type('text/plain').send(report);
    } catch (error) {
      console.error(error);
      res.status(500).type('text/plain').send(error.message || 'Vardiya raporu oluşturulamadı.');
    }
  });

  app.post('/ai/shift-plan', authorize('admin'), async (req, res) => {
    try {
      const { date, options = {}, save = false } = req.body || {};
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const plan = await dal.generateAIShiftPlan({ date, options, organizationId });
      if (save) {
        await dal.saveAIPlan({
          date: plan.date,
          generatedAt: plan.generatedAt,
          options: plan.options,
          summary: plan.summary,
          plan: plan.plan,
          organizationId
        });
      }
      res.json({ ...plan, persisted: save });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: error.message || 'Failed to generate AI shift plan.' });
    }
  });

  // Shift template endpoints
  app.get('/shifts', authorize('admin'), async (req, res) => {
    try {
      const date = req.query.date || new Date().toISOString().slice(0, 10);
      const shifts = await dal.listShiftTemplates({ date });
      res.json({ date, shifts });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch shifts.' });
    }
  });

  app.get('/shifts/:id', authorize('admin'), async (req, res) => {
    try {
      const date = req.query.date || null;
      const shift = await dal.getShiftTemplateById(Number(req.params.id), { date });
      if (!shift) {
        return res.status(404).json({ error: 'Shift not found.' });
      }
      res.json(shift);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch shift.' });
    }
  });

  app.post('/shifts', authorize('admin'), async (req, res) => {
    try {
      const id = await dal.createShiftTemplate(req.body);
      const shift = await dal.getShiftTemplateById(id, { date: null });
      res.status(201).json(shift);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to create shift.' });
    }
  });

  app.put('/shifts/:id', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      await dal.updateShiftTemplate(id, req.body);
      const shift = await dal.getShiftTemplateById(id, { date: req.body.date || null });
      res.json(shift);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to update shift.' });
    }
  });

  app.delete('/shifts/:id', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      await dal.deleteShiftTemplate(id);
      res.status(204).send();
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to delete shift.' });
    }
  });

  // Shift instance endpoints
  app.get('/shift-instances', authorize('admin'), async (req, res) => {
    try {
      const date = req.query.date || null;
      const instances = await dal.listShiftInstances({ date });
      res.json({ date, instances });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch shift instances.' });
    }
  });

  app.get('/shift-instances/:id', authorize('admin'), async (req, res) => {
    try {
      const instance = await dal.getShiftInstanceById(Number(req.params.id));
      if (!instance) {
        return res.status(404).json({ error: 'Shift instance not found.' });
      }
      res.json(instance);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch shift instance.' });
    }
  });

  app.post('/shift-instances', authorize('admin'), async (req, res) => {
    try {
      const id = await dal.createShiftInstance(req.body);
      const instance = await dal.getShiftInstanceById(id);
      res.status(201).json(instance);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to create shift instance.' });
    }
  });

  app.patch('/shift-instances/:id', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      await dal.updateShiftInstance(id, req.body);
      const instance = await dal.getShiftInstanceById(id);
      res.json(instance);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to update shift instance.' });
    }
  });

  app.post('/shift-instances/:id/activate', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      await dal.setShiftInstanceActive(id);
      const instance = await dal.getShiftInstanceById(id);
      res.json(instance);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to activate shift instance.' });
    }
  });

  app.post('/shift-instances/:id/workers', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const assignments = Array.isArray(req.body.assignments) ? req.body.assignments : [];
      await dal.replaceShiftWorkers(id, assignments);
      const instance = await dal.getShiftInstanceById(id);
      res.json(instance);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to update shift workers.' });
    }
  });

  app.post('/shift-instances/:id/vehicles', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const assignments = Array.isArray(req.body.assignments) ? req.body.assignments : [];
      await dal.replaceShiftVehicles(id, assignments);
      const instance = await dal.getShiftInstanceById(id);
      res.json(instance);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to update shift vehicles.' });
    }
  });

  // Vehicle endpoints
  app.get('/vehicles', authorize('admin'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const vehicles = await dal.listVehicles({ organizationId });
      res.json(vehicles);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch vehicles.' });
    }
  });

  app.get('/vehicles/:id', authorize('admin'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const vehicle = await dal.getVehicleById(Number(req.params.id), organizationId);
      if (!vehicle) {
        return res.status(404).json({ error: 'Vehicle not found.' });
      }
      res.json(vehicle);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch vehicle.' });
    }
  });

  app.post('/vehicles', authorize('admin'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const id = await dal.createVehicle({ ...req.body, organizationId });
      const vehicle = await dal.getVehicleById(id, organizationId);
      res.status(201).json(vehicle);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to create vehicle.' });
    }
  });

  app.put('/vehicles/:id', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      await dal.updateVehicle(id, { ...req.body, organizationId });
      const vehicle = await dal.getVehicleById(id, organizationId);
      res.json(vehicle);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to update vehicle.' });
    }
  });

  app.delete('/vehicles/:id', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      await dal.deleteVehicle(id, organizationId);
      res.status(204).send();
    } catch (error) {
      console.error(error);
      if (error?.code === 'VEHICLE_NOT_FOUND') {
        return res.status(404).json({ error: 'Vehicle not found.' });
      }
      res.status(400).json({ error: error.message || 'Failed to delete vehicle.' });
    }
  });

  // Vehicle issue endpoints
  app.get('/regions', authorize('admin'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const regions = await dal.listRegions({ organizationId });
      res.json(regions);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch regions.' });
    }
  });

  app.get('/region-shifts', authorize('admin'), async (req, res) => {
    try {
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const configs = await dal.listRegionShiftConfigs({ organizationId });
      res.json(configs);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch region shift configurations.' });
    }
  });

  app.post('/regions', authorize('admin'), async (req, res) => {
    try {
      const { name, description } = req.body || {};
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const id = await dal.createRegion({ name, description, organizationId });
      const region = await dal.getRegionById(id, organizationId);
      res.status(201).json(region);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to create region.' });
    }
  });

  app.put('/regions/:id', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      await dal.updateRegion(id, { ...(req.body || {}), organizationId });
      const region = await dal.getRegionById(id, organizationId);
      if (!region) {
        return res.status(404).json({ error: 'Region not found.' });
      }
      res.json(region);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to update region.' });
    }
  });

  app.delete('/regions/:id', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      await dal.deleteRegion(id, organizationId);
      res.status(204).send();
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to delete region.' });
    }
  });

  app.post('/region-shifts', authorize('admin'), async (req, res) => {
    try {
      const payload = { ...(req.body || {}) };
      payload.requirements = Array.isArray(payload.requirements) ? payload.requirements : [];
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const id = await dal.createRegionShift({ ...payload, organizationId });
      const config = await dal.getRegionShiftById(id, organizationId);
      res.status(201).json(config);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to create region shift configuration.' });
    }
  });

  app.put('/region-shifts/:id', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const payload = { ...(req.body || {}) };
      payload.requirements = Array.isArray(payload.requirements) ? payload.requirements : [];
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      await dal.updateRegionShift(id, { ...payload, organizationId });
      const config = await dal.getRegionShiftById(id, organizationId);
      if (!config) {
        return res.status(404).json({ error: 'Region shift configuration not found.' });
      }
      res.json(config);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to update region shift configuration.' });
    }
  });

  app.delete('/region-shifts/:id', authorize('admin'), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      await dal.deleteRegionShift(id, organizationId);
      res.status(204).send();
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to delete region shift configuration.' });
    }
  });

  app.get('/vehicle-issues', authorize('admin', 'supervisor'), async (_req, res) => {
    try {
      const issues = await dal.listVehicleIssues();
      res.json(issues);
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'Failed to fetch vehicle issues.' });
    }
  });

  app.post('/vehicle-issues', authorize('admin', 'supervisor'), async (req, res) => {
    try {
      const { errors, value } = validateVehicleIssuePayload(req.body, { partial: false });
      if (errors.length) {
        return res.status(400).json({ error: errors.join(' ') });
      }
      const id = await dal.createVehicleIssue({
        ...value,
        description: value.description ?? null,
        resolutionNotes: value.resolutionNotes ?? null,
        reportedBy: value.reportedBy ?? (req.user?.username || null)
      });
      const issue = await dal.getVehicleIssueById(id);
      res.status(201).json(issue);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to create vehicle issue.' });
    }
  });

  app.patch('/vehicle-issues/:id', authorize('admin', 'supervisor'), async (req, res) => {
    try {
      const { errors, value } = validateVehicleIssuePayload(req.body, { partial: true });
      if (errors.length) {
        return res.status(400).json({ error: errors.join(' ') });
      }
      const id = Number(req.params.id);
      await dal.updateVehicleIssue(id, value);
      const issue = await dal.getVehicleIssueById(id);
      if (!issue) {
        return res.status(404).json({ error: 'Vehicle issue not found.' });
      }
      res.json(issue);
    } catch (error) {
      console.error(error);
      res.status(400).json({ error: error.message || 'Failed to update vehicle issue.' });
    }
  });

  app.get('/routes/optimized', authorize('admin', 'supervisor'), async (req, res) => {
    try {
      const settings = extractRouteSettings(req.query);
      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const vehicles = await dal.listVehicles({ organizationId });
      const result = await optimizeRoutes({
        vehicleCount: settings.vehicleCount,
        maxStopsPerVehicle: settings.maxStopsPerVehicle,
        maxDistanceKm: settings.maxDistanceKm,
        strategy: settings.strategy,
        vehicles,
        overrides: routeAssignmentOverrides
      });
      pruneRouteAssignments(result);
      res.json(result);
    } catch (error) {
      console.error('[routes/optimized] failed', error);
      res.status(500).json({ error: 'Temizlik rotaları optimize edilemedi.' });
    }
  });

  app.post('/routes/assignments', authorize('admin', 'supervisor'), async (req, res) => {
    try {
      const { routeId, vehicleId } = req.body || {};
      if (!routeId) {
        return res.status(400).json({ error: 'routeId is required.' });
      }

      if (vehicleId === null || vehicleId === undefined || vehicleId === '') {
        routeAssignmentOverrides.delete(String(routeId));
      } else {
        const numericVehicleId = Number(vehicleId);
        if (!Number.isFinite(numericVehicleId)) {
          return res.status(400).json({ error: 'vehicleId must be a valid number.' });
        }
        routeAssignmentOverrides.set(String(routeId), numericVehicleId);
      }

      const settingsInput = { ...(req.body || {}), ...(req.body?.settings || {}) };
      const settings = extractRouteSettings(settingsInput);

      const organizationId = req.tenant?.id || DEFAULT_ORGANIZATION_ID;
      const vehicles = await dal.listVehicles({ organizationId });
      const result = await optimizeRoutes({
        vehicleCount: settings.vehicleCount,
        maxStopsPerVehicle: settings.maxStopsPerVehicle,
        maxDistanceKm: settings.maxDistanceKm,
        strategy: settings.strategy,
        vehicles,
        overrides: routeAssignmentOverrides
      });

      pruneRouteAssignments(result);

      if (!result.routes.some((route) => route.id === routeId)) {
        routeAssignmentOverrides.delete(String(routeId));
      }

      res.json(result);
    } catch (error) {
      console.error('[routes/assignments] failed', error);
      res.status(500).json({ error: 'Araç ataması güncellenemedi.' });
    }
  });

  app.use((err, _req, res, _next) => {
    console.error('Unhandled error', err);
    res.status(500).json({ error: 'Internal server error.' });
  });
}

// WebSocket client tracking
const wsClients = new Map(); // userId -> Set of WebSocket connections

function setupWebSocketServer(server, dal) {
  console.log('[ws] Setting up WebSocket server with JWT_SECRET:', JWT_SECRET);
  const wss = new WebSocketServer({ server, path: '/ws-notifications' });

  wss.on('connection', async (ws, req) => {
    let userId = null;

    try {
      // Extract token from query parameter
      const url = new URL(req.url, `http://${req.headers.host}`);
      const token = url.searchParams.get('token');

      if (!token) {
        ws.send(JSON.stringify({ type: 'error', message: 'Authentication required' }));
        ws.close();
        return;
      }

      // Verify token
      const jwt = require('jsonwebtoken');
      console.log('[ws] Verifying token with JWT_SECRET:', JWT_SECRET);
      const payload = jwt.verify(token, JWT_SECRET);
      console.log('[ws] Token payload:', payload);
      const user = await dal.getUserById(payload.sub);
      console.log('[ws] User found:', user);

      if (!user) {
        ws.send(JSON.stringify({ type: 'error', message: 'Invalid token' }));
        ws.close();
        return;
      }

      // Check token version
      if ((user.tokenVersion || 0) !== (payload.tokenVersion || 0)) {
        ws.send(JSON.stringify({ type: 'error', message: 'Session expired' }));
        ws.close();
        return;
      }

      userId = user.id;

      // Track this connection
      if (!wsClients.has(userId)) {
        wsClients.set(userId, new Set());
      }
      wsClients.get(userId).add(ws);

      // Send connection success
      ws.send(JSON.stringify({ type: 'connected', userId: userId }));

      // Handle disconnect
      ws.on('close', () => {
        if (userId && wsClients.has(userId)) {
          wsClients.get(userId).delete(ws);
          if (wsClients.get(userId).size === 0) {
            wsClients.delete(userId);
          }
        }
      });

      // Handle ping/pong for keepalive
      ws.on('pong', () => {
        ws.isAlive = true;
      });

    } catch (error) {
      console.error('[ws] connection error', error);
      ws.send(JSON.stringify({ type: 'error', message: 'Authentication failed' }));
      ws.close();
    }
  });

  // Keepalive ping every 30 seconds
  const interval = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (ws.isAlive === false) {
        return ws.terminate();
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on('close', () => {
    clearInterval(interval);
  });

  return wss;
}

function broadcastNotification(userId, notification) {
  if (!wsClients.has(userId)) {
    return; // User not connected
  }

  const message = JSON.stringify({
    type: 'notification',
    payload: notification
  });

  wsClients.get(userId).forEach((ws) => {
    if (ws.readyState === ws.OPEN) {
      ws.send(message);
    }
  });
}

function broadcastVehiclePosition(positionData) {
  const message = JSON.stringify({
    type: 'vehicle_position',
    payload: positionData
  });

  // Broadcast to all connected clients
  wsClients.forEach((connections) => {
    connections.forEach((ws) => {
      if (ws.readyState === ws.OPEN) {
        ws.send(message);
      }
    });
  });
}

async function main() {
  await ensureDatabase();
  const dal = createDataAccessLayer();
  
  // Extend DAL with password reset functions
  const passwordResetDal = createPasswordResetDal(dal.db);
  Object.assign(dal, passwordResetDal);
  
  const app = express();
  const authenticateRequest = createAuthenticateRequest({ getUserById: dal.getUserById });
  const reportService = createReportService({ dal, logger: console });

  app.use(express.json({ limit: '1mb' }));
  app.use(createCorsMiddleware());

  // Simple login endpoint (temporary fix)
  app.post('/auth/login', async (req, res) => {
    try {
      const { username, password } = req.body || {};
      if (!username || !password) {
        return res.status(400).json({ error: 'Username and password required.' });
      }

      const user = await dal.getUserByUsername(username.trim());
      if (!user) {
        return res.status(401).json({ error: 'Invalid credentials.' });
      }

      const isValid = await bcrypt.compare(password, user.passwordHash);
      if (!isValid) {
        await dal.recordUserLoginEvent({
          userId: user.id,
          eventType: 'login',
          success: false,
          message: 'Invalid password',
          ipAddress: req.ip || null,
          userAgent: req.headers['user-agent'] || null
        });
        return res.status(401).json({ error: 'Invalid credentials.' });
      }

      const jwt = require('jsonwebtoken');
      const token = jwt.sign(
        { sub: user.id, username: user.username, role: user.role, tokenVersion: user.tokenVersion || 0 },
        JWT_SECRET,
        { expiresIn: TOKEN_EXPIRY_SECONDS }
      );

      await dal.recordUserLoginEvent({
        userId: user.id,
        eventType: 'login',
        success: true,
        ipAddress: req.ip || null,
        userAgent: req.headers['user-agent'] || null,
        touchLastLogin: true
      });

      // resetLoginAttempts(req); // Not needed without rate limiting

      return res.json({
        token,
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
          departmentKey: user.departmentKey,
          fullName: user.fullName,
          email: user.email,
          phone: user.phone,
          avatarUrl: user.avatarUrl
        }
      });
    } catch (error) {
      console.error('[auth] login failed', error);
      return res.status(500).json({ error: 'Unable to login.' });
    }
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Test endpoint without authentication
  app.get('/test', (_req, res) => {
    res.json({ message: 'Test endpoint works' });
  });

  // GPS ingestion endpoint for vehicle tracking
  app.post('/ingest', async (req, res) => {
    try {
      const { vehicleId, cleaning = false, gps = [], routeId, nextStopId } = req.body;

      if (!vehicleId || !Array.isArray(gps) || gps.length < 2) {
        return res.status(400).json({ error: 'vehicleId and at least two gps points are required.' });
      }

      // Get latest position
      const latestPosition = gps[gps.length - 1];
      const previousPosition = gps[gps.length - 2];
      
      // Calculate heading
      const calculateBearing = (from, to) => {
        const toRad = (deg) => (deg * Math.PI) / 180;
        const toDeg = (rad) => (rad * 180) / Math.PI;
        const lat1 = toRad(from.lat);
        const lat2 = toRad(to.lat);
        const dLng = toRad(to.lng - from.lng);
        const y = Math.sin(dLng) * Math.cos(lat2);
        const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
        const bearing = toDeg(Math.atan2(y, x));
        return (bearing + 360) % 360;
      };
      
      const heading = calculateBearing(previousPosition, latestPosition);

      // Update vehicle position in database
      try {
        console.log('[ingest] Updating vehicle position for vehicle:', vehicleId);
        await dal.updateVehicle(vehicleId, {
          lastKnownLatitude: latestPosition.lat,
          lastKnownLongitude: latestPosition.lng
        });
        console.log('[ingest] Vehicle position updated successfully');
      } catch (dbError) {
        console.warn('[ingest] Failed to update vehicle position:', dbError.message);
      }

      // Broadcast vehicle position via WebSocket
      try {
        broadcastVehiclePosition({
          vehicleId: String(vehicleId),
          lat: latestPosition.lat,
          lng: latestPosition.lng,
          timestamp: new Date().toISOString(),
          routeId,
          nextStopId,
          heading,
          cleaning
        });
      } catch (wsError) {
        console.warn('[ingest] Failed to broadcast vehicle position:', wsError.message);
      }

      res.json({
        vehicleId,
        cleaning,
        snappedCount: gps.length,
        position: { lat: latestPosition.lat, lng: latestPosition.lng, heading }
      });
    } catch (error) {
      console.error('[ingest] Error processing GPS data:', error);
      res.status(500).json({ error: 'Failed to process GPS data.' });
    }
  });

  // Debug endpoint to verify user profile schema
  app.get('/debug/profile-schema', async (_req, res) => {
    try {
      const users = await dal.listUsers();
      const sampleUser = users[0];
      
      res.json({
        status: 'ok',
        schemaFields: sampleUser ? Object.keys(sampleUser) : [],
        sampleData: sampleUser ? {
          id: sampleUser.id,
          username: sampleUser.username,
          role: sampleUser.role,
          hasFullName: !!sampleUser.fullName,
          hasEmail: !!sampleUser.email,
          hasPhone: !!sampleUser.phone,
          hasAvatar: !!sampleUser.avatarUrl,
          departmentKey: sampleUser.departmentKey
        } : null,
        totalUsers: users.length,
        websocketEnabled: true
      });
    } catch (error) {
      res.status(500).json({
        status: 'error',
        error: error.message
      });
    }
  });

  // Apply authentication to all routes except public ones
  const publicPaths = ['/health', '/auth/login', '/ingest'];
  app.use((req, res, next) => {
    console.log('[auth] Checking authentication for path:', req.path);
    if (publicPaths.includes(req.path)) {
      console.log('[auth] Public path, skipping authentication');
      return next();
    }
    console.log('[auth] Protected path, applying authentication');
    return authenticateRequest(req, res, next);
  });

  // Register routes with broadcastNotification callback
  registerLegacyRoutes({ app, dal, db: dal.db, authenticateRequest, reportService, broadcastNotification });

  const server = app.listen(PORT, () => {
    console.log(`API server listening on port ${PORT}`);
  });

  // Setup WebSocket server
  const wss = setupWebSocketServer(server, dal);
  console.log('WebSocket notification server ready on /ws-notifications');

  reportService.schedule();

  return { app, server, dal, reportService, wss, broadcastNotification };
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Failed to start API server', err);
    process.exit(1);
  });
}

module.exports = {
  PORT,
  ensureDatabase,
  createDataAccessLayer,
  createAuthenticateRequest,
  createReportService,
  createCorsMiddleware,
  registerLegacyRoutes,
  rateLimitLoginAttempts,
  resetLoginAttempts,
  main
};
