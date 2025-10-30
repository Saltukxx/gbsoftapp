# Phase 0 Action Items

Concrete tasks to kick off the SaaS transition. Use this as the working backlog for the first sprint.

## 1. Repository & Tooling
- [x] Create root `package.json` with npm workspaces for `api`, `web`, `backend`.
- [x] Add shared devDependencies (`eslint`, `prettier`, `typescript`, `ts-node`, etc.).
- [x] Define root npm scripts: `dev`, `dev:api`, `dev:web`, `lint`, `test`.
- [x] Configure GitHub Actions stub (`.github/workflows/ci.yml`) running lint + tests.
- [x] Introduce Git hooks (Husky + lint-staged) for lint enforcement.
  - Run `npm install` followed by `npm run prepare` once to finish Husky setup locally.

## 2. Environment Management
- [x] Produce `.env.example` for `api` (JWT secret placeholder, DB URL, SMTP, etc.).
- [x] Produce `.env.example` for `web` (API base URL, map keys).
- [x] Document secrets management strategy (local vs production) in `docs/ENVIRONMENT.md`.

## 3. API Modularisation Prep
- [x] Extract configuration/constants from `api/server.js` into `api/src/config.ts`.
- [x] Stand up `api/src/index.ts` entry point using modular routers (no behavioural changes yet).
- [x] Introduce ESLint/Prettier configs to keep future refactors consistent.

## 4. Database Migration Readiness
- [x] Mirror existing SQLite schema in ER diagram (`docs/ERD.md`) to support Postgres migration.
- [ ] Evaluate ORM/migration tool (Prisma vs Knex vs Drizzle) and document choice with pros/cons.
- [ ] Draft migration plan for seeding default tenants and users.

## 5. Frontend Readiness
- [ ] Audit API client usage in `web/src/hooks/useDashboardData.jsx` to identify tenant-dependent endpoints.
- [ ] Plan UI changes for tenant selector + billing surfaces (document wireframe sketches/notes).

## 6. Legacy Services Decision
- [ ] Decide whether to merge `backend` (PostGIS) into main API or keep as separate service; document integration approach.
- [x] If keeping, add package manifest + build instructions for `backend` TypeScript service.

Track progress in this checklist; elevate items into issues/tasks as we begin execution.
