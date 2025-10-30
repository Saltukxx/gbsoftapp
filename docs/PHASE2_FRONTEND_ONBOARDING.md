# Phase 2 – Frontend Work Items for Tenant Onboarding

> **Status:** Archived. SaaS onboarding flows were removed with the single-tenant pivot; this checklist remains for historical reference only.

This checklist captures the UI/UX tasks required on the `web` SPA to support the new onboarding flows.

## Signup Funnel

- Implement `/signup` route with multi-step wizard (Org details → Admin info → Plan selection → Review).
- Integrate form validation + captcha widget (configurable via env).
- Show confirmation screen with resend verification option (`POST /public/signup`).
- Poll `/public/signup/{id}/status` after verification to transition into welcome state.

## Email Verification UX

- Create `/verify` page to handle token callback (query params `signupId`, `token`).
- Display loading/progress states while calling `POST /public/signup/verify`.
- Handle failure cases: expired token (prompt to resend), already verified, unknown signup.

## Trial Onboarding Dashboard

- After provisioning completes, redirect admin to `/onboarding` checklist highlighting:
  - Invite teammates
  - Import workers/vehicles
  - Configure regions/shifts
  - Connect billing
- Display trial banner using data from `GET /tenants/:orgId/trial`.
- Add trial extension modal for support/admin roles calling `POST /tenants/:orgId/trial/extend` (backend clamps to 1–30 days).

## Invitation Flow

- Add modal or dedicated page to send invitations via `POST /tenants/:orgId/invitations`.
- List pending invites with revoke option (hooked into new endpoints).
- Provide `/invite/:token` acceptance page for invitees to set password and create account.
- Reuse existing auth context to store returned JWT on acceptance.

## Notifications & Copy

- Work with product to define email copy (welcome/invitation) and in-app messaging for trial countdown.
- Ensure localisation strategy is preserved (existing i18n utilities in SPA).

## Analytics & Tracking

- Add funnel events (signup started/completed, invitations sent) into analytics layer.
- Track trial banner interactions (upgrade click, extend request).

Keep this list updated as backend contracts evolve.
