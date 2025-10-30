# SaaS Transition Roadmap

> **Status:** Archived. The product direction reverted to a single-tenant deployment; the multi-tenant roadmap is retained here purely for historical context.

This roadmap converts the existing single-tenant stack into a maintainable, multi-tenant SaaS platform. It is organised into phases so that we can deliver value incrementally while reducing risk.

## Phase 0 – Foundations (Current Sprint)

1. **Documentation & Inventory** *(✅ complete)*
   - Architecture snapshot (`docs/ARCHITECTURE.md`).
   - Capture environment variables, data sources, and third-party dependencies.
2. **Monorepo Hygiene** *(✅ complete)*
   - Introduce root `package.json` + workspaces to manage `api`, `web`, and emerging services.
   - Add linting/formatting baseline (ESLint + Prettier) and configure per package.
3. **DX Tooling** *(🚧 in progress)*
   - Add `Makefile`/npm scripts for dev (`npm run dev:api`, `dev:web`, etc.). *(✅ root scripts added; remaining items pending)*
   - Introduce Git hooks (lint-staged). *(✅ config committed; run `npm install && npm run prepare` to activate locally)*
   - Stand up CI placeholder (GitHub Actions template). *(✅ `.github/workflows/ci.yml` landed)*
4. **Environment Templates** *(✅ complete)*
   - Create `.env.example` for each service with secure defaults + documentation.

## Phase 1 – Backend Re-architecture

1. **Modularise API Service** *(🚧 in progress)*
   - [ ] Break `api/server.js` into modules: config, DB client, repositories, services, routes, middleware.
   - [ ] Convert entire API surface to TypeScript for type safety and shared DTOs.
   - [x] Added `api/src/index.ts` that composes Express with modular routers while delegating to legacy routes.
   - [x] Auth middleware, token helpers, and `/auth` routes extracted into TypeScript modules and mounted via `api/src/routes/auth.ts`.
   - [x] CORS middleware extracted into `api/src/middleware/cors.ts` and shared by the TypeScript bootstrap and legacy server.
   - [x] Login rate limiter extracted into `api/src/middleware/loginRateLimit.ts` and consumed by both entrypoints.
2. **Database Migration to Postgres**
   - Translate SQLite schema into migration scripts (Prisma/Knex?).
   - Containerise Postgres with Docker Compose; provide seed scripts.
   - Abstract DAL to support multi-tenancy (schema-per-tenant or row-level tenant_id).
3. **Multi-Tenant Domain Model** *(🚧 in progress)*
   - [x] Introduce `organizations` (tenant), `organization_users` mapping, and tenancy-aware tables.
   - [x] Implement tenant scoping middleware (based on user session + subdomain/header).
   - [x] Workers API now scopes to `organization_id` via tenant context middleware; core tables carry default tenant identifiers.
   - [x] Vehicles and regions (including shift configs) now respect tenant context and mutate data under `organization_id`.
   - [ ] Expand remaining legacy queries/services to respect `organization_id` automatically.
4. **Auth & Security Enhancements**
   - Replace custom JWT handling with established library (e.g., Passport or custom but modular).
   - Support password reset, email verification, role/permission matrix per tenant.

## Phase 2 – SaaS Application Features

1. **Tenant Onboarding Flow** *(🚧 in progress)*
   - [x] Document SaaS onboarding architecture and draft high-level flow in `docs/SAAS_ONBOARDING.md`.
   - [x] Define product changes: `/signup` wizard in SPA, invitation acceptance UX, new API surfaces (`POST /signup`, `POST /tenants/:id/invite`, `POST /invitations/:token/accept`).
   - [x] Added onboarding tables to schema and implemented `/public/signup` + `/public/signup/verify` endpoints with status polling and provisioning job creation.
   - [x] Tenant invitation CRUD and trial status/extension endpoints now available (`/tenants/:id/invitations`, `/public/invitations/accept`, `/tenants/:id/trial`).
   - [x] Provisioning jobs now auto-seed default tenant settings and mark completion immediately (placeholder until async worker is introduced).
   - [x] Signup verification now provisions the initial admin user and tenant membership with a temporary password.
   - [x] Shift instances, AI planner plans, and reports store `organization_id`; APIs read/write using tenant context middleware.
   - [x] Build SPA `/signup` wizard and invitation acceptance UX.
   - [x] Auth/session responses include tenant memberships; SPA persists active organization and sends `X-Organization-Id`.
   - [ ] Automate tenant provisioning with async worker, emails, and richer seed packs beyond current synchronous placeholder.
2. **Billing Integration**
   - Choose provider (Stripe) and integrate subscription plans.
   - Implement plan limits (vehicles, workers, reports, API quota).
3. **Usage Tracking & Audit**
   - Add analytics events, per-tenant usage metrics, audit logging.
4. **Notification/Email Infrastructure**
   - Externalise transactional email (e.g., Resend/SendGrid) with per-tenant branding.

## Phase 3 – Platform Hardening

1. **Testing Strategy**
   - Add backend unit/integration tests (Jest/Vitest) and e2e flows (Playwright/Cypress).
   - Seed dataset fixtures per tenant for deterministic testing.
2. **Observability & Ops**
   - Logging (structured logs), metrics (Prometheus), error tracking (Sentry).
   - Health checks, readiness probes, rate limiting, API docs (OpenAPI + Swagger UI).
3. **Deployment Pipeline**
   - Containerise services (Dockerfiles) and orchestrate via Docker Compose for dev.
   - CI/CD pipeline (GitHub Actions) deploying to staging/production (render/railway/k8s).
   - Infrastructure-as-code (Terraform/Pulumi) for provisioning managed Postgres, queues, storage.
4. **Data Governance**
   - Backups, migration strategies, data export/import per tenant, GDPR compliance features.

## Phase 4 – Extended Modules

1. **Real-Time Map Service Integration**
   - Decide whether to merge `backend` (PostGIS) into primary domain or operate as microservice.
   - Align telemetry ingest with multi-tenant context (tenant-owned vehicles/segments).
   - *(✅ progress)* Telemetry backend falls back to sample segments + ingest updates when PostGIS is unavailable, enabling local map demos.
2. **Mobile / API Access**
   - Harden REST API, add versioning, and consider public API tokens.
   - Build partner integrations (webhooks, push notifications).
3. **AI/Optimization Enhancements**
   - Modularise AI heuristics, consider external ML service, add explainability & configuration per tenant.

## Cross-Cutting Concerns

- **Security:** Secrets management, OWASP hardening, secure headers, rate limits, account lockouts.
- **Compliance:** Logging/Audit, data residency, multi-region support as needed.
- **Documentation:** Developer handbook, runbooks, onboarding playbooks.

## Immediate Next Steps

- Finalise Phase 0 items (workspace tooling, env templates, Git hooks).
- Draft tasks for Phase 1 Module split + Postgres migration.
- Prioritise decision on multi-tenancy strategy (schema vs row-level) based on expected scale.

This roadmap should be maintained as living documentation while we execute the transition.
