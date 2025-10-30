# Phase 2 – Tenant Onboarding API Contracts

> **Status:** Archived for historical context. The application now runs in single-tenant mode and the endpoints described here have been removed.

This document outlines the initial REST endpoints required for Phase 2 onboarding work. Routes are namespaced under `/public` when anonymously accessible and will evolve as we add authentication layers.

## 1. Signup Submission

### `POST /public/signup`
Creates a pending signup entry and triggers verification email.

**Request (JSON)**
```json
{
  "organizationName": "Erzurum Clean Co",
  "admin": {
    "email": "admin@example.com",
    "name": "Ayşe Demir",
    "phone": "+90-555-0101"
  },
  "plan": "trial",
  "usage": {
    "fleetSize": 18,
    "workerCount": 120,
    "notes": "Municipal pilot"
  }
}
```

**Responses**
- `202 Accepted`
  ```json
  {
    "signupId": "uuid",
    "status": "pending",
    "verificationEmailSent": true
  }
  ```
- `409 Conflict` when email already pending/verified.
- `400 Bad Request` for invalid payload.

## 2. Email Verification

### `POST /public/signup/verify`
Confirms the email token and schedules provisioning.

**Request**
```json
{
  "signupId": "uuid",
  "token": "signed-token"
}
```

**Responses**
- `201 Created`
```json
{
  "organization": {
    "id": "uuid",
    "slug": "erzurum-clean-co",
    "name": "Erzurum Clean Co",
    "planSlug": "trial",
    "status": "trialing",
    "trialEndsAt": "2025-02-01T00:00:00Z"
  },
  "provisioningJob": {
    "id": "uuid",
    "status": "queued"
  },
  "signup": {
    "id": "uuid",
    "status": "verified"
  },
  "initialUser": {
    "id": 42,
    "username": "admin@example.com",
    "role": "admin",
    "wasCreated": true,
    "temporaryPassword": "generated-temp-pass"
  }
}
```

`temporaryPassword` is `null` when the user already exists and only the tenant linkage/role update runs.
- `410 Gone` if token expired.
- `404 Not Found` if signup/token invalid.

## 3. Provisioning Job Status

### `GET /public/signup/:signupId/status`
Allows frontend to poll while provisioning completes.

**Response**
```json
{
  "signup": {
    "id": "uuid",
    "status": "verified"
  },
  "provisioningJob": {
    "id": "uuid",
    "status": "queued"
  },
  "organization": {
    "id": "uuid",
    "slug": "erzurum-clean-co"
  }
}
```
- When provisioning completes, `provisioningJob.status` becomes `completed` and the organization object contains full details.

## 4. Invitation Management

Authenticated routes (tenant admin).

### `POST /tenants/:orgId/invitations`
Creates an invitation.

**Request**
```json
{
  "email": "supervisor@example.com",
  "role": "supervisor"
}
```

**Response** `201 Created`
```json
{
  "invitationId": "uuid",
  "expiresAt": "2025-01-15T12:00:00Z"
}
```

### `GET /tenants/:orgId/invitations`
Lists pending invitations. Returns array with `email`, `role`, `expiresAt`, `createdBy`.

### `DELETE /tenants/:orgId/invitations/:invitationId`
Revokes a pending invitation.

## 5. Invitation Acceptance

### `POST /public/invitations/accept`
Allows invitee to set password and join organization.

**Request**
```json
{
  "token": "signed-token",
  "password": "S3curePass!"
}
```

**Response** `201 Created`
```json
{
  "user": {
    "id": 42,
    "username": "supervisor",
    "role": "supervisor"
  },
  "organization": {
    "id": "uuid",
    "name": "Erzurum Clean Co"
  },
  "token": "jwt"
}
```

## 6. Trial Status & Upgrade CTA

### `GET /tenants/:orgId/trial`
Returns trial metadata to power dashboard prompts.

**Response**
```json
{
  "trial": {
    "status": "active",
    "trialEndsAt": "2025-02-01T00:00:00Z",
    "daysRemaining": 12,
    "planSlug": "trial"
  }
}
```

### `POST /tenants/:orgId/trial/extend`
(Admin-only) Allows support to extend trial by N days. Body `{ "days": 7 }`.

**Response**
```json
{
  "trial": {
    "status": "active",
    "trialEndsAt": "2025-02-08T00:00:00Z",
    "daysRemaining": 19,
    "planSlug": "trial"
  },
  "extendedByDays": 7
}
```

**Notes**
- `days` is clamped to 1–30.
- When the existing trial end has passed, the extension restarts from "today".
- Errors:
  - `404` when organization not found.
  - `409` if the stored trial end value is invalid.

## 7. Webhook Endpoint (Future)

### `POST /public/webhooks/billing`
Placeholder for billing provider integrations (Stripe). Validates signature, updates organization plan/trial state.

---

**Common Considerations**
- All tokens must be short-lived and hashed before storage.
- Authenticated routes require `req.user` context with tenant scoping middleware once Phase 1 refactor completes.
- Rate limiting is stricter on `/public/signup` and `/public/signup/verify` (e.g., 5 requests/hour per IP).
- Admin APIs accept an optional `X-Organization-Id` header. When omitted, the default legacy tenant (`default-tenant`) is used; future UI flows will populate this automatically.

This contract will evolve as we wire up actual controllers. Keep the spec aligned with implementation changes.
