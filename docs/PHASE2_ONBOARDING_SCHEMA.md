# Phase 2 – Tenant Onboarding Schema Plan

> **Status:** Archived. The single-tenant direction means these schema additions are no longer planned; documentation is kept for reference.

This document describes the database structures we need to introduce for self-service tenant onboarding. The schema will be implemented via Postgres migrations (once the ORM/tooling decision is finalised), but we document it here so we can begin modelling API contracts and seed scripts.

## Tables & Columns

### `pending_signups`
Stores signup submissions before email verification.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key generated on insert. |
| `organization_name` | `varchar(120)` | Raw name provided during signup. |
| `admin_email` | `varchar(150)` | Future tenant admin email (unique while pending). |
| `admin_name` | `varchar(120)` | Display name for the admin. |
| `admin_phone` | `varchar(40)` | Optional phone number. |
| `plan_slug` | `varchar(40)` | Trial plan selected (maps to pricing config). |
| `usage_notes` | `jsonb` | Structured intent data (fleet size, worker count, etc.). |
| `verification_token_hash` | `text` | Hashed token for email verification. |
| `token_expires_at` | `timestamptz` | Expiration for verification. |
| `status` | `varchar(20)` | `pending`, `verified`, `expired`, `cancelled`. |
| `created_at` | `timestamptz` | Defaults to now. |
| `updated_at` | `timestamptz` | Updated on state transitions. |

### `organizations`
Canonical tenant table (will eventually drive multi-tenant scoping).

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key. |
| `slug` | `varchar(80)` | Unique slug for URLs/subdomains. |
| `name` | `varchar(120)` | Display name. |
| `status` | `varchar(20)` | `trialing`, `active`, `suspended`, `cancelled`. |
| `plan_slug` | `varchar(40)` | Current plan. |
| `trial_ends_at` | `timestamptz` | Null when not trialing. |
| `billing_customer_id` | `varchar(120)` | Stripe (or other provider) customer reference. |
| `billing_subscription_id` | `varchar(120)` | Active subscription reference. |
| `created_at` | `timestamptz` | Defaults to now. |
| `updated_at` | `timestamptz` | Defaults to now. |

### `organization_users`
Join table between users and organizations (supporting multi-org per user later).

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key. |
| `organization_id` | `uuid` | FK → `organizations.id` `ON DELETE CASCADE`. |
| `user_id` | `integer` | FK → existing `users.id` (to be migrated to UUID later). |
| `role` | `varchar(40)` | `owner`, `admin`, `supervisor`, etc. |
| `invited_by` | `uuid` | `organization_users.id` for audit. |
| `created_at` | `timestamptz` | Defaults to now. |
| `updated_at` | `timestamptz` | Defaults to now. |
| **Constraint** | Unique (`organization_id`, `user_id`). |

### `invitations`
Tracks pending invitations per tenant.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key. |
| `organization_id` | `uuid` | FK → `organizations.id`. |
| `email` | `varchar(150)` | Email being invited (unique within tenant while pending). |
| `role` | `varchar(40)` | Role to assign on acceptance. |
| `token_hash` | `text` | Hashed invitation token. |
| `expires_at` | `timestamptz` | Invitation expiry. |
| `accepted_at` | `timestamptz` | Null until redeemed. |
| `created_by` | `uuid` | FK → `organization_users.id`. |
| `created_at` | `timestamptz` | Defaults to now. |

### `tenant_settings`
Holds default configuration copied during provisioning.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key. |
| `organization_id` | `uuid` | FK → `organizations.id` `ON DELETE CASCADE`. |
| `key` | `varchar(80)` | Setting namespace (e.g., `regions`, `ai_policies`). Unique per org. |
| `value` | `jsonb` | Serialized configuration blob. |
| `created_at` | `timestamptz` | Defaults to now. |
| `updated_at` | `timestamptz` | Defaults to now. |

### `provisioning_jobs`
Tracks asynchronous provisioning tasks and retries.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key. |
| `organization_id` | `uuid` | FK → `organizations.id`. |
| `pending_signup_id` | `uuid` | Nullable FK → `pending_signups.id`. |
| `status` | `varchar(20)` | `queued`, `processing`, `completed`, `failed`. |
| `attempts` | `integer` | Retry counter. |
| `last_error` | `jsonb` | Last failure payload. |
| `created_at` | `timestamptz` | Defaults to now. |
| `updated_at` | `timestamptz` | Defaults to now. |

## Indexing Strategy

- `pending_signups`: unique index on (`admin_email`, `status`) where status = 'pending'.
- `organizations`: unique indexes on `slug` and `billing_customer_id` (when not null).
- `organization_users`: index on (`user_id`), unique (`organization_id`, `user_id`).
- `invitations`: unique index on (`organization_id`, `email`) where `accepted_at` is null.
- `tenant_settings`: unique (`organization_id`, `key`).
- `provisioning_jobs`: index on (`organization_id`, `status`).

## Migration Considerations

- Existing `users` table remains integer-keyed; long term, we may switch to UUIDs for consistency. For now, `organization_users.user_id` references the existing IDs.
- Provisioning will populate `organization_users` with the admin created from `pending_signups` and migrate their login credentials to tenant-aware contexts.
- We must ensure backward compatibility while `api/server.js` still assumes single-tenant data. Until Phase 1 refactors complete, multi-tenant rows should include `organization_id` but API routes will continue to scope by the default tenant.

## Next Steps

- Formalise migrations in the chosen tool (Prisma/Knex/Drizzle) once selected.
- Expand `ensureDatabase` onboarding helpers into full migration scripts when Postgres is introduced (SQLite tables now created at runtime for development).
- Update ERD documentation with new tables and relationships.
- Define seed templates to populate `tenant_settings` with default regions/shifts at provisioning time.
