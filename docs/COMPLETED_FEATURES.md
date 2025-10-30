# Project Status — Completed Functionality

## Monorepo Overview
- Node.js workspace (`package.json` workspaces) hosting the operations API (`api`), telemetry backend (`backend`), and Vite-based dashboard (`web`).
- Shared developer tooling wired up at root (ESLint, Prettier, Husky, lint-staged) plus TypeScript config inheritance via `tsconfig.base.json`.
- Operational assets kept under version control: SQLite schema and JSON datasets in `database/`, scheduled report artifacts in `reports/`, and extensive reference docs in `docs/`.

## Core API (Operations Service)
- **Database bootstrap & seeding**: `api/server.js` initialises SQLite from `database/workers.sql`, applies additive column migrations, seeds personnel/vehicle inventories (`database/personnel_data.json`, `database/vehicle_data.json`), and ensures auxiliary tables (users, report runs, onboarding tables).
- **Single-tenant operation**: the API/UI now assume a single organisation. Legacy `organization_id` columns remain in SQLite for compatibility, but tenant middleware, headers, invitations, and trial management endpoints were retired.
- **Authentication & user lifecycle**: JWT issuance/verification (`api/src/auth/tokens.ts`), login rate limiting (`api/src/middleware/loginRateLimit.ts`), and full admin CRUD on accounts plus login history (`api/src/routes/auth.ts`). Login/logout activity is persisted for auditing.
- **Legacy onboarding remnants**: historical signup/invitation tables persist in the database, though their dedicated APIs were removed when reverting to single-tenant mode.
- **Personnel & shift management**: legacy routes (registered via `registerLegacyRoutes` in `api/server.js`) expose CRUD endpoints for workers, shift templates, shift instances, and assignment operations (workers/vehicles, activation, status updates) used by the dashboard.
- **AI shift planner**: DAL helpers produce daily AI rostering plans, optionally persist them, and expose structured/json + text report endpoints (`/ai/shift-plan`, `/ai/shift-plan/report`).
- **Fleet & issue tracking**: vehicle inventory CRUD, enriched metadata columns, and vehicle issue logging with status/severity transitions (`api/server.js`, `api/src/config.ts`).
- **Regions & shift policies**: endpoints cover region CRUD, region shift requirement management, and policy enforcement primitives (see `SHIFT_POLICIES` in `api/src/config.ts`).
- **Route optimisation**: `/routes/optimized` and `/routes/assignments` wrap `api/routeOptimization.js`, producing balanced cleaning routes, respecting manual overrides, and keeping assignments consistent across refreshes.
- **Operations reporting**: scheduled analytics service (`api/reporting.js`) builds CSV/PDF summaries (staffing, overtime, completion), stores them on disk, emails via SMTP when configured, and exposes listing/download APIs consumed by the UI.

## Telemetry & Mapping Backend
- Express service at `backend/src/server.ts` with REST + WebSocket transport for real-time street cleaning telemetry.
- `/ingest` endpoint (`backend/src/routes/ingest.ts`) accepts vehicle tracks, snaps GPS to roads (`backend/src/roadsClient.ts` with Google Roads fallback), persists clean-event geometry to PostGIS when available, or updates bundled sample data.
- `/segments` endpoint (`backend/src/routes/segments.ts`) returns viewport-filtered street segments, automatically falling back to `backend/src/sampleSegments.ts` when database access fails.
- WebSocket broadcaster (`backend/src/ws.ts`) pushes segment status changes to connected clients.

## Web Dashboard (React/Vite)
- Authentication context (`web/src/hooks/useAuth.jsx`) persists JWT sessions, validates `/auth/me`, and surfaces login/logout helpers used by `web/src/pages/Login.jsx`.
- Central data controller (`web/src/hooks/useDashboardData.jsx`) orchestrates API calls, memoises derived fleet/overview metrics, manages notifications, route optimisation interactions, shift activation, region CRUD, worker creation, vehicle issue lifecycle, and report fetching.
- Dashboard shell (`web/src/App.jsx`) layers the realtime overview (header, stats, shift timeline/grid, vehicle modals, notification hub) with navigable modules triggered by quick actions.
- Feature pages include:
  - **SmartShiftPlanner** (`web/src/pages/SmartShiftPlanner.jsx`): surfaces AI plans, scenario options, and persistence controls.
  - **FleetOverview** (`web/src/pages/FleetOverview.jsx`): displays AI fleet insights, optimisation controls, interactive route map, and vehicle mosaic.
  - **AddWorker** (`web/src/pages/AddWorker.jsx`): comprehensive personnel intake form covering availability, skills, preferences, and emergency contacts.
  - **VehicleIssues** / **ReportVehicleIssue** (`web/src/pages/VehicleIssues.jsx`, `ReportVehicleIssue.jsx`): list, filter, create, and update maintenance incidents with severity/status workflows.
  - **RegionShiftConfig** (`web/src/pages/RegionShiftConfig.jsx`): manage region catalogue and staffing requirements aligned with policy caps.
  - **ManageUsers** (`web/src/pages/ManageUsers.jsx`): admin-only user CRUD, role management, password resets, and login history inspector (invitation/trial panels removed for single-tenant use).
  - **Personnel** (`web/src/pages/Personnel.jsx`): roster browser with filtering/search, leveraging enriched worker data.
  - **NeighborhoodRatings**, **OperationsReports**: visualise feedback trends and analytics outputs, including manual report triggers (`web/src/pages/OperationsReports.jsx`).
- Shared components (e.g., `NotificationHub`, `ShiftAssignmentModal`, `VehicleDetailModal`, `OptimizedRoutesMap`) provide the interactive UX the dashboard relies on.

## Data Pipelines & Tooling
- Excel-to-JSON conversion scripts in `scripts/` keep SQLite seeds aligned with official municipal rosters (`PERSONEL BİLGİLERİ .xlsx`, `TEM.- ARAÇ LİSTESİ.xlsx`).
- `scripts/trigger_operations_report.js` enables CLI-triggered analytics generation using the same service the API exposes.
- Database backups/versioned snapshots (`database/workers.db*`) and generated reports (`reports/operations-report_*.csv|pdf`) live in-repo for easy inspection.
- Documentation set (`docs/ARCHITECTURE.md`, onboarding guides, SaaS roadmap) captures architecture, environment setup, and phased delivery context.

## Observed Next Steps (High-Level)
- Remaining work documented in `docs/PROGRESS_SUMMARY.md` includes modularising the legacy route layer, finalising Postgres migrations, and cleaning up legacy SaaS onboarding remnants.
- Telemetry backend still runs in fallback mode without PostGIS; hooking it to live infrastructure will complete the real-time map story.
