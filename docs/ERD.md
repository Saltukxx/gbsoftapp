# SQLite Schema Reference

This document mirrors the current single-tenant SQLite schema so we can plan the Postgres migration and multi-tenant redesign. It highlights the major entities, their key columns, and relationships.

## Auth & Identity

- `users`
  - Core operator accounts (admin, supervisor).
  - Important fields: `username`, `password_hash`, `role`, `token_version`, audit timestamps.
- `user_login_events`
  - Append-only audit trail of auth events; links to `users(id)` with cascade delete.
  - Stores IP, user-agent, outcome, and optional message for rate-limit or failure analysis.

## Workforce Management

- `workers`
  - Master record for personnel. Includes status, contact info, shift preferences, region assignments, and extended metadata columns added by runtime migrations.
  - References: `shift_id → shifts(id)`, `home_region_id → regions(id)`.
- `worker_performance`
  - One-to-one metrics per worker (`efficiency`, `reliability`, `rating`).
- `worker_preferences`
  - One-to-one limits and notes (e.g., `max_hours_per_week`).
- `worker_shift_preferences`
  - Join table capturing per-shift preference weights (`worker_id`, `shift_id`).
- `worker_skills`
  - Join table of labeled skills per worker.
- `worker_availability`
  - Weekly availability matrix keyed by `worker_id` + `day_of_week`.
- `worker_emergency_contacts`
  - Single contact row per worker.
- `worker_region_preferences`
  - Many-to-many between workers and regions recording preference score.

## Regions & Shift Templates

- `shifts`
  - Canonical shift templates (day/swing/night) with `start_time` + `end_time`.
- `regions`
  - Geography/operations zones.
- `region_shifts`
  - Mapping of `region` + `shift` with required team size and priority.
- `shift_requirements`
  - Role requirements attached to a `region_shift` (e.g., supervisor, driver counts).
- `shift_region_history`
  - Historical rotation log linking a `shift` to the region it covered on a given date.

## Scheduling Runtime Data

- `shift_instances`
  - Daily instantiations of shift templates (`shift_id`, `shift_date`, status flags).
- `shift_worker_assignments`
  - Workers assigned to a specific instance, including role and hours.
- `shift_vehicle_assignments`
  - Vehicles scheduled for an instance with status tracking.

## Fleet & Maintenance

- `vehicles`
  - Fleet inventory with operational metadata (last location, notes, brand/model, etc.).
- `vehicle_issues`
  - Issue tracker tied to `vehicles(id)`; captures severity, reporter, resolution metadata.

## AI Planner Outputs

- `ai_shift_plans`
  - Header row per generated plan (`plan_date`, options/summary payloads as JSON text).
- `ai_shift_plan_entries`
  - Per-shift/region coverage rows nested under `ai_shift_plans`.
- `ai_shift_plan_assignments`
  - Worker-level assignments the planner proposed for an entry, including scores, confidence, and diagnostic JSON blobs.

## Relationship Summary

- **users → user_login_events** — 1:N cascade delete.
- **workers** participates in several 1:1 tables (`worker_performance`, `worker_preferences`, `worker_emergency_contacts`) and multiple join tables (`worker_shift_preferences`, `worker_skills`, `worker_availability`, `worker_region_preferences`).
- **shifts ↔ regions** are connected through `region_shifts`, with downstream tables `shift_requirements`, `shift_region_history`, and runtime `shift_instances`.
- **shift_instances** is the hub for daily operations, linking to `shift_worker_assignments` and `shift_vehicle_assignments` (both enforce uniqueness per instance + foreign entity).
- **vehicles → vehicle_issues** — 1:N cascade delete.
- **ai_shift_plans → ai_shift_plan_entries → ai_shift_plan_assignments** form a three-tier hierarchy used by the AI scheduler; entries optionally reference `regions` and `region_shifts`.

## Notes for Migration Planning

- The schema already models many-to-many relationships explicitly; Postgres migrations can translate each table to dedicated migration scripts without structural changes.
- Several columns store JSON or comma-separated data (`preferred_roles`, `requirements_json`, etc.); consider normalising or using Postgres JSONB features during migration.
- Runtime “migrations” in `api/server.js` add columns like `national_id` and `education` if missing. Moving these into formal migration files will eliminate startup-time schema drift.
- Tenancy will require introducing tenant identifiers (e.g., `organization_id`) across worker, vehicle, shift, and auth tables. This document serves as the baseline before multi-tenant keys are added.
