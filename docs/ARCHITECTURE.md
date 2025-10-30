# Project Architecture Overview

## Repository Layout

- `api/` – Node.js Express service (CommonJS) backed by SQLite. Handles auth, personnel, shifts, vehicles, region configs, scheduling, vehicle issues, PDF/CSV report generation, cron triggered reports, and AI-style helper logic for insights and route optimisation.
- `web/` – Vite + React single-page application that consumes the `api` service. Provides dashboards, planning tools, vehicle issue workflows, reports UI, and authentication state.
- `frontend/` – Legacy vanilla JS/HTML map client that visualises cleaning segments over Google Maps and consumes `/segments` + WebSocket endpoints (paired with `backend/`).
- `backend/` – TypeScript helpers intended for a PostGIS/pg powered ingest + segment query API (Express routes + WebSocket broadcaster). Appears partially integrated with `frontend/` map client, separate from `api/` stack.
  - In local development, the service now falls back to in-memory sample segment data when Postgres is unavailable, allowing the map to function without spatial infrastructure.
- `database/` – SQLite database files (`workers.db` variants), SQL schema, and JSON/Excel seed data for personnel & vehicles.
- `scripts/` – Data ingestion helpers (JS + Python). Converts Excel → JSON and seeds DB. Includes cron trigger for reports.
- `reports/` – Generated CSV/PDF operation reports.

## Runtime Services

### `api` service

- **Framework:** Express 4.x, sqlite3, bcrypt, JWT auth, pdfkit, nodemailer, cron.
- **Entry point:** `api/server.js` (~4k LOC) bootstrapping DB schema, data access layer, auth, route handlers, reporting scheduler.
- **Tenant model:** Core tables (`workers`, `vehicles`, `regions`) still contain an `organization_id` column for legacy reasons, but the runtime now operates as a single-tenant system that always targets the default organization.
- **Storage:** SQLite database (`database/workers.db`). Schema expanded at runtime (migration-like logic embedded in server).
- **Auth:** JWT bearer tokens stored client-side; routes protected via middleware with role checks (`admin` vs `supervisor`).
- **Features:**
  - User management (seed admin/supervisor).
  - Worker CRUD with performance metrics, availability, preferences, AI insight generation.
  - Shift templates/instances, assignment operations, AI smart shift planner outputs.
  - Vehicle CRUD + readiness insights, vehicle issues tracking.
  - Regions + shift requirement configs.
  - Route optimisation pseudo-AI with override map.
  - Reporting (CSV/PDF generation + optional email via SMTP env vars) with cron scheduling.
  - Notification/assignment helper logic shared with SPA consumers.

### `web` SPA

- **Framework:** React 18, Vite, Tailwind, Axios, Framer Motion, Recharts, date-fns.
- **State:** Custom `useAuth` & `useDashboardData` hooks orchestrate API calls, local caching, derived analytics, and in-app notifications.
- **Features:** Dashboard, shift planner, fleet view, worker management, vehicle issues, reports, region configuration, neighbourhood ratings (placeholder), authentication.
- **Config:** API base via `VITE_API_BASE_URL`. Expects `http://localhost:3002` by default.

### `backend` + `frontend` pair

- **Purpose:** Real-time road segment ingestion and visualisation. `backend/src/routes` expose `/ingest` & `/segments` for PostGIS `segments` table, `ws.ts` pushes updates to WebSocket clients. `frontend/src/map.js` fetches and renders polylines on Google Maps.
- **Status:** `backend` lacks package manifest/build setup; appears to be a prototype requiring additional bootstrapping (e.g., tsconfig, Express server composition). Uses `pg` + PostGIS functions; not integrated with main `api` service.

## Data Flow

- Primary SPA (`web`) authenticates against `api` → consumes JWT → issues REST requests to `/workers`, `/shifts`, `/vehicles`, `/routes/*`, `/reports/*`, etc.
- `api` executes SQLite queries (via ad-hoc DAL inside `server.js`), optionally performing in-memory analytics before responding.
- Reporting pipeline writes CSV/PDF files to `reports/` and optionally emails them (if SMTP env configured).
- Legacy map flow: IoT/vehicle telemetry POSTs to `backend` `/ingest` (requires Postgres). Web clients subscribe via WebSocket to update segment cleanliness states.
- Scripts (`scripts/`) are run manually to seed or convert datasets; they interact with SQLite or file system, not wired into build.

## Environment & Deployment

- No root-level package manager workspace; `api` and `web` maintain separate `node_modules`. `backend`/`frontend` prototypes lack install scripts.
- No Docker/containerisation. Environment configuration is via `.env` expectations (implied but not committed). Many runtime behaviours controlled via process env (JWT secret, SMTP creds, Google Maps API key, etc.).
- Current stack is effectively single-tenant (one SQLite DB shared by all users) with synchronous file-based reporting.

## Key Observations & Gaps

- Monolithic `server.js` mixes schema management, DAL, business logic, and HTTP routes; lacks modular structure suitable for scaling or multi-tenancy.
- SQLite storage limits concurrency, tenant isolation, migrations, and cloud deployment (no migrations infra).
- Legacy tenant-oriented columns remain in SQLite even though the runtime is now fixed to a single tenant; follow-up work is required to remove or ignore that metadata consistently.
- `backend`/`frontend` map system is isolated and requires Postgres/PostGIS; integration path with main API unclear.
- No automated testing (backend or front-end) beyond placeholder Vitest config; no CI/CD pipeline.
- No infrastructure-as-code or deployment scripts.

This snapshot should guide the SaaS transition planning in the next steps.
