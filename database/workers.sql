-- Schema and seed data for worker and shift information
-- Compatible with PostgreSQL / SQLite

PRAGMA foreign_keys = ON;

BEGIN TRANSACTION;

-- Drop existing tables if they exist (drop dependents first)
DROP TABLE IF EXISTS shift_vehicle_assignments;
DROP TABLE IF EXISTS shift_worker_assignments;
DROP TABLE IF EXISTS shift_instances;
DROP TABLE IF EXISTS provisioning_jobs;
DROP TABLE IF EXISTS tenant_settings;
DROP TABLE IF EXISTS invitations;
DROP TABLE IF EXISTS organization_users;
DROP TABLE IF EXISTS organizations;
DROP TABLE IF EXISTS pending_signups;
DROP TABLE IF EXISTS vehicles;
DROP TABLE IF EXISTS vehicle_issues;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS shift_requirements;
DROP TABLE IF EXISTS region_shifts;
DROP TABLE IF EXISTS ai_shift_plan_assignments;
DROP TABLE IF EXISTS ai_shift_plan_entries;
DROP TABLE IF EXISTS ai_shift_plans;
DROP TABLE IF EXISTS shift_region_history;
DROP TABLE IF EXISTS worker_region_preferences;
DROP TABLE IF EXISTS regions;
DROP TABLE IF EXISTS shifts;
DROP TABLE IF EXISTS worker_availability;
DROP TABLE IF EXISTS worker_skills;
DROP TABLE IF EXISTS worker_preferences;
DROP TABLE IF EXISTS worker_shift_preferences;
DROP TABLE IF EXISTS worker_performance;
DROP TABLE IF EXISTS worker_emergency_contacts;
DROP TABLE IF EXISTS workers;

-- Shift definitions (recurring shift templates)
CREATE TABLE shifts (
    id INTEGER PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    description TEXT
);

CREATE TABLE regions (
    id INTEGER PRIMARY KEY,
    organization_id TEXT NOT NULL DEFAULT 'default-tenant',
    name VARCHAR(80) NOT NULL,
    description TEXT
);
CREATE INDEX IF NOT EXISTS idx_regions_organization_id ON regions(organization_id);

-- Core worker table
CREATE TABLE workers (
    id INTEGER PRIMARY KEY,
    organization_id TEXT NOT NULL DEFAULT 'default-tenant',
    name VARCHAR(100) NOT NULL,
    position VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL,
    phone VARCHAR(30),
    start_date DATE,
    status VARCHAR(20) NOT NULL,
    shift_id INTEGER,
    hours_worked_this_week INTEGER DEFAULT 0,
    overtime_hours INTEGER DEFAULT 0,
    last_work_date DATE,
    notes TEXT,
    national_id TEXT,
    education TEXT,
    reciprocal_shift TEXT,
    reciprocal_with TEXT,
    shift_label TEXT,
    shift_preference TEXT,
    region_label TEXT,
    company TEXT,
    operator_certificate TEXT,
    license_status TEXT,
    home_region_id INTEGER,
    fixed_region INTEGER NOT NULL DEFAULT 0,
    fixed_shift_id INTEGER,
    shift_preference_weight INTEGER NOT NULL DEFAULT 1,
    mobility_level INTEGER NOT NULL DEFAULT 2,
    unavailable_regions TEXT,
    preferred_roles TEXT,
    is_backup INTEGER NOT NULL DEFAULT 0,
    last_region_id INTEGER,
    consecutive_night_duties INTEGER NOT NULL DEFAULT 0,
    last_assigned_region_id INTEGER,
    last_assigned_shift_id INTEGER,
    region_rotation_index INTEGER NOT NULL DEFAULT 0,
    region_rotation_locked INTEGER NOT NULL DEFAULT 0,
    region_experience TEXT,
    FOREIGN KEY (shift_id) REFERENCES shifts(id),
    FOREIGN KEY (home_region_id) REFERENCES regions(id)
);
CREATE INDEX IF NOT EXISTS idx_workers_organization_id ON workers(organization_id);

-- Performance metrics per worker
CREATE TABLE worker_performance (
    worker_id INTEGER PRIMARY KEY,
    efficiency DECIMAL(5,2) NOT NULL,
    reliability DECIMAL(5,2) NOT NULL,
    rating DECIMAL(3,1) NOT NULL,
    FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

-- Preferences per worker
CREATE TABLE worker_preferences (
    worker_id INTEGER PRIMARY KEY,
    preferred_shifts TEXT NOT NULL,
    max_hours_per_week INTEGER NOT NULL,
    notes TEXT,
    FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

-- Detailed per-shift preferences with weights
CREATE TABLE worker_shift_preferences (
    worker_id INTEGER NOT NULL,
    shift_id INTEGER NOT NULL,
    preference_level INTEGER NOT NULL DEFAULT 3,
    priority INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    PRIMARY KEY (worker_id, shift_id),
    FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE,
    FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE
);

-- Skills, one row per skill
CREATE TABLE worker_skills (
    worker_id INTEGER NOT NULL,
    skill_code VARCHAR(40) NOT NULL,
    PRIMARY KEY (worker_id, skill_code),
    FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

-- Weekly availability per worker
CREATE TABLE worker_availability (
    worker_id INTEGER NOT NULL,
    day_of_week VARCHAR(10) NOT NULL,
    is_available BOOLEAN NOT NULL,
    shift_slots TEXT,
    PRIMARY KEY (worker_id, day_of_week),
    FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

-- Emergency contacts
CREATE TABLE worker_emergency_contacts (
    worker_id INTEGER PRIMARY KEY,
    contact_name VARCHAR(100) NOT NULL,
    contact_phone VARCHAR(30) NOT NULL,
    relationship VARCHAR(40) NOT NULL,
    FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

-- Vehicles used in operations
CREATE TABLE vehicles (
    id INTEGER PRIMARY KEY,
    organization_id TEXT NOT NULL DEFAULT 'default-tenant',
    plate VARCHAR(20) NOT NULL,
    type VARCHAR(100) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'available',
    brand VARCHAR(80),
    model VARCHAR(120),
    category VARCHAR(120),
    production_year VARCHAR(10),
    usage_location VARCHAR(150),
    fuel_type VARCHAR(40),
    last_task VARCHAR(150),
    last_known_latitude DECIMAL(9,6),
    last_known_longitude DECIMAL(9,6),
    notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_vehicles_organization_id ON vehicles(organization_id);

CREATE TABLE vehicle_issues (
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

CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    username VARCHAR(60) NOT NULL UNIQUE,
    password_hash VARCHAR(200) NOT NULL,
    role VARCHAR(30) NOT NULL,
    department_key TEXT,
    full_name VARCHAR(150),
    email VARCHAR(150),
    phone VARCHAR(30),
    avatar_url TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_login_at DATETIME,
    token_version INTEGER NOT NULL DEFAULT 0,
    password_changed_at DATETIME
);

CREATE TABLE user_login_events (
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

CREATE INDEX idx_user_login_events_user_id ON user_login_events(user_id, event_at DESC);

CREATE TABLE password_reset_tokens (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL,
    token_hash VARCHAR(200) NOT NULL UNIQUE,
    expires_at DATETIME NOT NULL,
    used_at DATETIME,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_password_reset_tokens_expires ON password_reset_tokens(token_hash, expires_at);

CREATE TABLE region_shifts (
    id INTEGER PRIMARY KEY,
    organization_id TEXT NOT NULL DEFAULT 'default-tenant',
    region_id INTEGER NOT NULL,
    shift_id INTEGER NOT NULL,
    required_team_size INTEGER NOT NULL DEFAULT 4,
    priority INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (region_id) REFERENCES regions(id) ON DELETE CASCADE,
    FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE,
    UNIQUE (region_id, shift_id)
);
CREATE INDEX IF NOT EXISTS idx_region_shifts_organization_id ON region_shifts(organization_id);

CREATE TABLE shift_requirements (
    id INTEGER PRIMARY KEY,
    region_shift_id INTEGER NOT NULL,
    role VARCHAR(40) NOT NULL,
    required_count INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    FOREIGN KEY (region_shift_id) REFERENCES region_shifts(id) ON DELETE CASCADE
);

CREATE TABLE ai_shift_plans (
    id INTEGER PRIMARY KEY,
    organization_id TEXT NOT NULL DEFAULT 'default-tenant',
    plan_date DATE NOT NULL UNIQUE,
    generated_at DATETIME NOT NULL,
    options_json TEXT,
    summary_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_ai_shift_plans_org_date ON ai_shift_plans(organization_id, plan_date);

CREATE TABLE ai_shift_plan_entries (
    id INTEGER PRIMARY KEY,
    plan_id INTEGER NOT NULL,
    shift_id INTEGER NOT NULL,
    region_id INTEGER,
    region_shift_id INTEGER,
    coverage_status VARCHAR(20),
    confidence INTEGER,
    notes TEXT,
    summary_text TEXT,
    policy_meta TEXT,
    requirements_json TEXT,
    alternates_json TEXT,
    FOREIGN KEY (plan_id) REFERENCES ai_shift_plans(id) ON DELETE CASCADE,
    FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE,
    FOREIGN KEY (region_id) REFERENCES regions(id) ON DELETE SET NULL,
    FOREIGN KEY (region_shift_id) REFERENCES region_shifts(id) ON DELETE SET NULL
);

CREATE TABLE ai_shift_plan_assignments (
    id INTEGER PRIMARY KEY,
    plan_entry_id INTEGER NOT NULL,
    worker_id INTEGER NOT NULL,
    role VARCHAR(50),
    score INTEGER,
    confidence INTEGER,
    flags_json TEXT,
    reasons_json TEXT,
    remaining_hours INTEGER,
    max_hours INTEGER,
    FOREIGN KEY (plan_entry_id) REFERENCES ai_shift_plan_entries(id) ON DELETE CASCADE,
    FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE shift_region_history (
    id INTEGER PRIMARY KEY,
    shift_id INTEGER NOT NULL,
    region_id INTEGER NOT NULL,
    assignment_date DATE NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (shift_id, assignment_date),
    FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE,
    FOREIGN KEY (region_id) REFERENCES regions(id) ON DELETE CASCADE
);

CREATE TABLE worker_region_preferences (
    worker_id INTEGER NOT NULL,
    region_id INTEGER NOT NULL,
    preference_level INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (worker_id, region_id),
    FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE,
    FOREIGN KEY (region_id) REFERENCES regions(id) ON DELETE CASCADE
);

-- Daily shift schedule derived from templates
CREATE TABLE shift_instances (
    id INTEGER PRIMARY KEY,
    organization_id TEXT NOT NULL DEFAULT 'default-tenant',
    shift_id INTEGER NOT NULL,
    shift_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'planned',
    is_active BOOLEAN NOT NULL DEFAULT 0,
    notes TEXT,
    UNIQUE (shift_id, shift_date),
    FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_shift_instances_organization_id ON shift_instances(organization_id);

-- Workers assigned to a specific shift instance
CREATE TABLE shift_worker_assignments (
    id INTEGER PRIMARY KEY,
    shift_instance_id INTEGER NOT NULL,
    worker_id INTEGER NOT NULL,
    role VARCHAR(50),
    assigned_hours INTEGER DEFAULT 4,
    FOREIGN KEY (shift_instance_id) REFERENCES shift_instances(id) ON DELETE CASCADE,
    FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE,
    UNIQUE (shift_instance_id, worker_id)
);

-- Vehicles assigned to a specific shift instance
CREATE TABLE shift_vehicle_assignments (
    id INTEGER PRIMARY KEY,
    shift_instance_id INTEGER NOT NULL,
    vehicle_id INTEGER NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'scheduled',
    FOREIGN KEY (shift_instance_id) REFERENCES shift_instances(id) ON DELETE CASCADE,
    FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE,
    UNIQUE (shift_instance_id, vehicle_id)
);

-- SaaS onboarding tables ----------------------------------------------------

CREATE TABLE pending_signups (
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

CREATE UNIQUE INDEX idx_pending_signups_email_status
ON pending_signups(admin_email, status);

CREATE TABLE organizations (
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

CREATE UNIQUE INDEX idx_organizations_billing_customer
ON organizations(billing_customer_id);

CREATE TABLE organization_users (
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

CREATE INDEX idx_organization_users_user_id ON organization_users(user_id);

CREATE TABLE invitations (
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

CREATE UNIQUE INDEX idx_invitations_unique_email
ON invitations(organization_id, email);

CREATE TABLE tenant_settings (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
    UNIQUE (organization_id, key)
);

CREATE TABLE provisioning_jobs (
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

CREATE INDEX idx_provisioning_jobs_org_status
ON provisioning_jobs(organization_id, status);

-- Seed data ---------------------------------------------------------------

INSERT INTO shifts (id, name, start_time, end_time, description) VALUES
    (1, 'Gündüz Vardiyası', '08:00', '16:00', 'Dört bölgenin tamamını kapsayan tam kadro temizlik'),
    (2, 'Ara Vardiyası', '16:00', '00:00', 'Tek bölge odaklı yoğunluk sonrası temizlik'),
    (3, 'Gece Vardiyası', '00:00', '08:00', 'Tek bölge derin temizlik ve hazırlık');

-- Worker seed data is now populated dynamically from database/personnel_data.json
-- during API startup. See scripts/convert_personnel_excel_to_json.py for details.

-- Vehicle seed data is populated dynamically from database/vehicle_data.json
-- during API startup. See scripts/convert_vehicle_excel_to_json.py for details.

INSERT INTO vehicle_issues (id, vehicle_id, title, description, status, severity, reported_at, reported_by, resolution_notes, resolved_at) VALUES
    (1, 3, 'Hidrolik basınç düşüklüğü', 'Şasi altındaki hidrolik hatlarda basınç kaybı gözlendi. Araç temizlik görevini tamamlayamadı.', 'in_progress', 'high', '2024-01-14T06:30:00', 'Nöbetçi Amir', 'Servis ekibi hidrolik testi yapıyor.', NULL),
    (2, 5, 'Vakum hattı tıkanıklığı', 'Araç vakum hattından ses geliyor, performans %40’a düştü.', 'open', 'medium', '2024-01-13T18:10:00', 'Hasan Çelik', NULL, NULL),
    (3, 2, 'Sensör kalibrasyon uyarısı', 'Ön lidar sensörü kalibrasyon hatası veriyor, kılavuz modu devre dışı.', 'resolved', 'low', '2024-01-10T09:20:00', 'Fatma Aksoy', 'Sensör üretici talimatına göre kalibre edildi.', '2024-01-11T11:45:00');

INSERT INTO shift_instances (id, shift_id, shift_date, status, is_active, notes) VALUES
    (1, 1, '2024-01-15', 'completed', 0, 'Gündüz vardiyası tamamlandı'),
    (2, 2, '2024-01-15', 'in_progress', 1, 'Ara vardiya Merkez bölgede devam ediyor'),
    (3, 3, '2024-01-15', 'planned', 0, 'Gece vardiyası hazırlık aşamasında');

INSERT INTO shift_vehicle_assignments (id, shift_instance_id, vehicle_id, status) VALUES
    (1, 1, 1, 'completed'),
    (2, 1, 2, 'completed'),
    (3, 1, 4, 'completed'),
    (4, 2, 5, 'active'),
    (5, 3, 6, 'scheduled');

-- Region seed data
INSERT INTO regions (id, name, description) VALUES
    (1, 'Merkez', 'Merkez ilçe ana arterleri'),
    (2, 'Yakutiye', 'Yakutiye ilçe ve bağlı mahalleler'),
    (3, 'Aziziye', 'Aziziye ilçesi ana güzergâhları'),
    (4, 'Palandöken', 'Palandöken ilçe ve yüksek kot bölgeleri');

INSERT INTO region_shifts (id, region_id, shift_id, required_team_size, priority) VALUES
    -- Gündüz: dört bölge tamamı aktif
    (1, 1, 1, 10, 5),
    (2, 2, 1, 10, 5),
    (3, 3, 1, 9, 5),
    (4, 4, 1, 8, 5),
    -- Ara: tek bölge aktif, öncelik rotasyon için sıralı
    (5, 1, 2, 5, 4),
    (6, 2, 2, 5, 3),
    (7, 3, 2, 5, 2),
    (8, 4, 2, 5, 1),
    -- Gece: tek bölge aktif, farklı rotasyon
    (9, 1, 3, 4, 1),
    (10, 2, 3, 4, 2),
    (11, 3, 3, 4, 3),
    (12, 4, 3, 4, 4);

INSERT INTO shift_requirements (region_shift_id, role, required_count, notes) VALUES
    -- Gündüz bölgeleri için
    (1, 'supervisor', 1, 'Bölge amiri zorunlu'),
    (1, 'driver', 3, 'Süpürge ve tanker araçları'),
    (1, 'equipment_operator', 2, 'Araç destek ekibi'),
    (2, 'supervisor', 1, 'Bölge amiri zorunlu'),
    (2, 'driver', 3, NULL),
    (2, 'equipment_operator', 2, NULL),
    (3, 'supervisor', 1, 'Bölge amiri zorunlu'),
    (3, 'driver', 2, NULL),
    (3, 'maintenance', 1, 'Ekipman kontrolü'),
    (4, 'supervisor', 1, 'Bölge amiri zorunlu'),
    (4, 'driver', 2, NULL),
    (4, 'equipment_operator', 1, NULL),
    -- Ara vardiya seçilecek bölge için
    (5, 'supervisor', 1, 'Ara vardiya amiri'),
    (5, 'driver', 2, NULL),
    (6, 'supervisor', 1, 'Ara vardiya amiri'),
    (6, 'driver', 2, NULL),
    (7, 'supervisor', 1, 'Ara vardiya amiri'),
    (7, 'driver', 2, NULL),
    (8, 'supervisor', 1, 'Ara vardiya amiri'),
    (8, 'driver', 2, NULL),
    -- Gece vardiyası için
    (9, 'supervisor', 1, 'Gece vardiyası amiri'),
    (9, 'driver', 2, NULL),
    (10, 'supervisor', 1, 'Gece vardiyası amiri'),
    (10, 'driver', 2, NULL),
    (11, 'supervisor', 1, 'Gece vardiyası amiri'),
    (11, 'driver', 2, NULL),
    (12, 'supervisor', 1, 'Gece vardiyası amiri'),
    (12, 'driver', 2, NULL);

INSERT INTO shift_region_history (shift_id, region_id, assignment_date) VALUES
    (2, 4, '2024-01-14'),
    (2, 3, '2024-01-13'),
    (2, 2, '2024-01-12'),
    (3, 1, '2024-01-14'),
    (3, 2, '2024-01-13'),
    (3, 3, '2024-01-12');

COMMIT;
