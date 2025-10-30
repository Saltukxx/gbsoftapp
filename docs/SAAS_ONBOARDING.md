# Tenant Onboarding Blueprint

> **Status:** Archived. Self-service onboarding was shelved when the product returned to a single-tenant model; use this blueprint only for historical reference.

This document captures the initial architecture for self-service tenant onboarding so we can iterate through Phase 2 deliverables methodically. It focuses on the experience, backend workflow, and data hand-offs we need to support trials, invitations, and automated tenant provisioning.

## Experience Overview

1. **Marketing → Signup CTA**
   - Prospective customer lands on marketing site and is directed to `/signup` hosted by the SPA.
   - Anonymous session is created to track funnel steps.
2. **Signup Wizard**
   - Collect organisation name, admin user (name, email, phone), usage intent (fleet size, worker count), and plan selection.
   - Gate final submission behind email verification + optional captcha.
3. **Provisioning + Trial**
   - Upon verification, backend provisions tenant resources, seeds default regions/shifts, and issues trial subscription.
   - Admin receives welcome email with magic-link + ability to invite team members.
4. **Post-Onboarding Dashboard**
   - Tenant admin sees guided checklist (invite users, import workers, configure shifts, connect billing).
   - Trial countdown and upgrade prompts are surfaced in top-level navigation.

## Service Responsibilities

| Component | Responsibilities |
| --- | --- |
| `web` SPA | Signup wizard, invitation acceptance, admin onboarding checklist, billing surfaces. |
| `api` service | Tenant provisioning workflow, org/user CRUD, trial lifecycle, invitation tokens, billing provider webhook handling. |
| Future billing worker | Queue consumer (Stripe webhooks) to sync subscription status and plan limits. |

## Backend Provisioning Flow

1. **Signup submission** → `api` receives payload and persists pending record (`pending_signups`).
2. **Email verification** → Send verification email with signed token (expiring link).
3. **Verification callback** → Confirm token, move data into `organizations` + `organization_users`, promote/create the admin user with a temporary password, queue provisioning job.
4. **Provisioning job**:
   - Create tenant-scoped schemas/rows (depends on chosen multi-tenancy strategy).
   - Seed default regions, shifts, shift requirements, and AI planner defaults.
   - Generate service accounts/API keys if required.
   - (Implemented MVP) Immediate job runner seeds defaults in `tenant_settings` and marks provisioning complete, ready to evolve into async worker.
5. **Trial activation** → Create trial subscription entry (local table) and trigger billing provider free trial.
6. **Notifications** → Send welcome email and optional Slack/Teams webhook if configured.

### Provisioning Automation Requirements

- **Scripted seed packs**
  - Convert existing SQLite seeds (`database/workers.sql`, JSON fixtures) into reusable provisioning templates.
  - Maintain seed definitions per plan tier (e.g., trial vs enterprise) to vary default shifts/regions.
- **Idempotent migrations**
  - Every provisioning step must tolerate retries; use transactions and `ON CONFLICT DO NOTHING` guards.
  - Track provisioning progress in `provisioning_jobs` table with status + failure metadata.
- **Service orchestration**
  - Introduce a queue worker (BullMQ/pg-boss) so heavy provisioning runs off the request thread.
  - Expose admin API to re-run provisioning or roll back partially created tenants.
- **Configuration templating**
  - Store default policies (shift policies, AI planner options, notification preferences) in versioned JSON templates.
  - Allow per-tenant overrides by copying template rows into tenant-scoped tables during provisioning.
- **External integrations**
  - Billing: placeholder for Stripe customer + subscription creation (trial plan); capture IDs for later sync.
  - Email: ensure transactional provider (Resend/SendGrid) configured; templates for verification, welcome, invitation.

### Required Data Structures

- `pending_signups` — stores raw signup data and verification state.
- `organizations` — canonical tenant table with status, plan tier, trial dates, billing references.
- `organization_users` — join table between users and organizations with role metadata.
- `invitations` — per-tenant invitation tokens with expiry/user role.
- `tenant_settings` — JSONB configuration for defaults (regions, shift policies, locale, timezone).

## Trial Management & Limits

- Default trial: 14 days, limited to 50 workers, 10 vehicles, read-only reporting export.
- Plan enforcement handled via middleware checking request context (`tenant.features`).
- Daily job sends trial-expiry reminders at 7, 3, and 1 day remaining.

## Invitations & Team Expansion

1. Admin triggers invitation from dashboard.
2. API creates invitation token, sends email.
3. Invitee accepts via `/invite/:token`, sets password, is added to `organization_users` with assigned role.
4. Audit log records invitation + acceptance for compliance.

## Security Controls

- Signed tokens for email verification & invitations (HMAC + short TTL).
- Rate limiting on signup endpoints and verification attempts.
- ReCAPTCHA or hCaptcha support for signup wizard.
- Audit trails for provisioning actions (`provisioning_events`).

## Open Questions / Next Iteration

- Finalise tenancy strategy (schema vs row-level) to tailor provisioning scripts.
- Decide on billing provider (Stripe strongly favoured) and model for syncing subscription state.
- Determine whether to run provisioning synchronously (blocking response) or via job queue (better resilience).

This blueprint should evolve alongside implementation; update it as we add concrete endpoints, migrations, and UI flows.
