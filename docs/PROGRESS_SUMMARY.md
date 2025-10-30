# Project Progress Summary (Updated)

## Phase 0 / Foundations
- ✅ Monorepo tooling: linting, formatting, CI workflow, Husky pre-commit.
- ✅ Documentation & env scaffolding: architecture snapshot, environment guide, ERD and onboarding docs.

## Phase 1 / Backend Re-architecture (In Progress)
- ✅ Modular Express entry (`api/src/index.ts`) with auth/router extraction.
- ✅ Login rate limiter shared via `api/src/middleware/loginRateLimit.ts` and reused by legacy server.
- ✅ Pivot to single-tenant runtime: API auth/session responses trimmed to `{id, username, role}`, tenant middleware removed, and SPA requests operate without organization headers.
- ✅ Started breaking out the legacy SQLite DAL; TypeScript bootstrap now owns auth, health, and report scheduling wiring.
- 🔄 Remaining: modular refactor of legacy routes, Postgres migration scripts, async job runner for reporting.

## Phase 2 / SaaS Features (De-scoped)
- ❌ Public signup, invitation, and trial management flows were removed during the single-tenant pivot.
- 📌 Legacy tables (`invitations`, `pending_signups`, trial metadata) still exist in SQLite for historical data but are no longer surfaced by the API/UI.
- ✅ Telemetry backend fallback dataset for map demos without PostGIS remains available.

## Map / Telemetry
- ✅ Segment API fallback using sample data when PostGIS unavailable.
- ✅ Ingest endpoint updates sample data, broadcasts WebSocket events for the legacy map client.

## Next Focus
1. Finish extracting DAL modules from `api/server.js` and introduce migration tooling to manage the single-tenant schema.
2. Clean up or archive legacy SaaS tables/data and remove remaining invitation/provisioning helpers once data retention requirements are confirmed.
3. Replace mock analytics/neighbourhood ratings/map data with live integrations.
4. Add automated tests (backend integration + frontend smoke) to protect core flows during ongoing refactors.
