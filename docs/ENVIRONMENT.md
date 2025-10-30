# Environment Configuration Guide

Use this guide to configure local development and future deployment environments for the SaaS platform.

## Workspace-Level

- Duplicate `api/.env.example` to `api/.env` and populate secrets.
- Duplicate `web/.env.example` to `web/.env` for the SPA build.
- (Optional) If you run the real-time `backend` service, create `backend/.env` based on the variables listed below.

When running `npm install`, environment files are not required, but the runtime scripts will expect them.

## API Service (`api/`)

| Variable | Description |
| --- | --- |
| `PORT` | HTTP port for the Express server (default `3002`). |
| `NODE_ENV` | Environment label (`development`, `production`, etc.). |
| `JWT_SECRET` | Required; minimum 16 characters. Used for signing access tokens. |
| `INITIAL_ADMIN_USERNAME` / `INITIAL_ADMIN_PASSWORD` | Seed credentials for the first tenant admin. Password may be left blank to auto-generate. |
| `INITIAL_SUPERVISOR_USERNAME` / `INITIAL_SUPERVISOR_PASSWORD` | Seed credentials for the supervisor role. |
| `CORS_ALLOWED_ORIGINS` | Comma-separated list of origins allowed to access the API. |
| `LOGIN_RATE_LIMIT_WINDOW_MS` | Rate limit window in milliseconds (defaults to 15 minutes). |
| `LOGIN_RATE_LIMIT_MAX` | Maximum login attempts within the window. |
| `REPORT_CRON` | Cron expression for scheduled report generation. |
| `REPORT_RECIPIENTS` | Comma-separated email addresses for automated report delivery. |
| `REPORT_SMTP_HOST` / `REPORT_SMTP_PORT` / `REPORT_SMTP_SECURE` / `REPORT_SMTP_USER` / `REPORT_SMTP_PASS` | SMTP configuration for sending reports. Leave blank to disable email delivery. |
| `GOOGLE_MAPS_API_KEY` | Optional; used when calling Google Roads API for telemetry snapping. |
| `GOOGLE_AI_API_KEY` | Optional; Google AI (Gemini) API key for AI-powered features like shift planning insights and analysis. |
| `GOOGLE_AI_MODEL` | Optional; Gemini model to use (defaults to `gemini-1.5-flash`). Other options: `gemini-1.5-pro`, `gemini-pro`. |
| `DATABASE_URL` | Optional override for SQLite/Postgres connection string. Leave empty to use bundled SQLite DB. |
| `SERVER_API_KEY` | API key expected by ingest endpoints or internal services (used by the telemetry backend). |

## Web SPA (`web/`)

| Variable | Description |
| --- | --- |
| `VITE_API_BASE_URL` | Base URL for API calls (e.g., `http://localhost:3002`). |
| `VITE_GOOGLE_MAPS_API_KEY` | Required for Google Maps features within the dashboard. |
| `VITE_SHOW_DEMO_CREDENTIALS` | When `true`, surfaces demo credential hints on the login page. |
| `VITE_DEMO_CREDENTIALS_HINT` | Optional text displayed alongside the login form when demo mode is enabled. |

## Telemetry Backend (`backend/`)

The PostGIS-backed service expects the following variables (to be added in `backend/.env` when the service is activated):

| Variable | Description |
| --- | --- |
| `PORT` | Port for the Express server (planned default `3003`). |
| `DATABASE_URL` | Postgres connection string with PostGIS enabled. Leave empty to use the built-in sample dataset (read-only, for demos). |
| `SERVER_API_KEY` | Shared secret that matches the API gateway expectation. |
| `GOOGLE_MAPS_API_KEY` | Required for Google Roads API integration when snapping telemetries. |

When `DATABASE_URL` is omitted the service keeps everything in memory: `/segments` serves predefined sample polylines and `/ingest` updates their status while still broadcasting WebSocket events. This is ideal for local demos without PostGIS.

## Secret Management

- For development, store secrets in local `.env` files that are **never** committed.
- For production, use a secrets manager (AWS Secrets Manager, HashiCorp Vault, etc.) and inject values via environment variables.
- Rotate high-sensitivity values (`JWT_SECRET`, SMTP credentials) on a regular schedule and after personnel changes.

## Validation Checklist

1. Copy `.env.example` files and fill in required values.
2. Ensure ports `3002` (API) and `5173` (SPA) are available.
3. If using telemetry backend, provision Postgres/PostGIS and update `backend/.env`.
4. Run `npm run dev:api` and `npm run dev:web` from the repository root to verify configuration.
