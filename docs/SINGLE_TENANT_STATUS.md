# Single-Tenant Status Snapshot

_Last updated: 2025-10-09_

## Current Position
- **Architecture:** API and SPA now operate as a single tenant. Auth payloads contain only `{ id, username, role }`, and the middleware/header plumbing for `X-Organization-Id` has been removed.
- **UI:** Login leads straight into the dashboard. Onboarding and user management screens are slimmed down; SaaS signup, verification, and invitation acceptance routes no longer exist.
- **Docs:** Architecture and status documents have been refreshed; all SaaS roadmap/onboarding specs are archived for historical context.

## Outstanding Work
- Extract the remaining legacy route/DAL logic from `api/server.js` and add formal migration tooling for the simplified schema.
- Decide how to retire or repurpose legacy SaaS tables (`pending_signups`, `invitations`, trial metadata) while preserving any needed history.
- Replace placeholder analytics/neighbourhood ratings/map data with real integrations, then add automated tests to protect the core flows.

## Next Check-In
Review the above action items after completing the DAL extraction/migration tooling to confirm there are no lingering multi-tenant dependencies.
