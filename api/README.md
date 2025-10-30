# Worker & Shift API

REST API for Erzurum Temizlik worker, shift, and vehicle management. The server auto-initialises a SQLite database using `../database/workers.sql` if it does not exist.

## Prerequisites

- Node.js 18+
- npm (or any compatible package manager)
- SQLite (optional) if you want to inspect the database manually

## Installation

```bash
cd api
npm install
```

> **Note:** In restricted environments the install step requires offline access to `express` and `sqlite3` packages.

## Running the Server

```bash
cd api
npm start
```

Set the following environment variables before starting the server:

- `JWT_SECRET` – required, minimum 16 characters.
- `CORS_ALLOWED_ORIGINS` – optional, comma-separated list of allowed origins (defaults to `http://localhost:5173`).
- `INITIAL_ADMIN_PASSWORD` / `INITIAL_SUPERVISOR_PASSWORD` – optional, 12+ characters. If omitted, secure random passwords are generated and printed to the console once.
- **Analytics reports**
  - `REPORT_DEFAULT_DAYS` – optional, number of days per report window (defaults to `7`).
  - `REPORT_SCHEDULE_CRON` – optional cron expression for automatic generation (defaults to `0 6 * * *`).
  - `REPORT_TIMEZONE` – optional, timezone id used by the scheduler (defaults to `Europe/Istanbul`).
  - `REPORT_RECIPIENTS` – optional, comma-separated email list for scheduled delivery.
  - `REPORT_OUTPUT_DIR` – optional, absolute or relative path where CSV/PDF files are stored (defaults to `api/../reports`).
  - `REPORT_SMTP_HOST`, `REPORT_SMTP_PORT`, `REPORT_SMTP_SECURE`, `REPORT_SMTP_USER`, `REPORT_SMTP_PASS`, `REPORT_EMAIL_FROM` – optional mailer configuration. When omitted the report files are kept on disk but not emailed.
  - `REPORT_SCHEDULE_DISABLED` – set to `true` to turn off background scheduling (manual API/script triggers still work).

The server listens on port `3002` by default (override with `PORT`). On first run it executes the SQL in `../database/workers.sql`, which now seeds:

- Worker master data and related performance/preferences/availability tables
- Shift templates, daily shift instances, and assignment tables
- Vehicle master data tied to shift instances

### Personnel Dataset

- The latest worker roster lives in `../database/personnel_data.json`. It is generated from the official Excel file `PERSONEL BİLGİLERİ .xlsx` using:

  ```bash
  python3 scripts/convert_personnel_excel_to_json.py "PERSONEL BİLGİLERİ .xlsx" database/personnel_data.json
  ```

- When the API boots it checks if the `workers` table is empty or still contains the legacy mock entries, and if so imports the JSON data and replaces the old rows automatically.
- Update the Excel file, re-run the conversion script, and restart the API to refresh production data.

### Vehicle Dataset

- Real fleet information lives in `../database/vehicle_data.json`, derived from `TEM.- ARAÇ LİSTESİ.xlsx` with:

  ```bash
  python3 scripts/convert_vehicle_excel_to_json.py "TEM.- ARAÇ LİSTESİ.xlsx" database/vehicle_data.json
  ```

- During startup the API ensures the `vehicles` table has the latest schema, wipes any mock entries, and loads the JSON so all dashboards use the official fleet roster.
- Regenerate the JSON and restart the API whenever the Excel list changes.

## API Overview

### Health

| Method | Path      | Description |
| ------ | --------- | ----------- |
| GET    | `/health` | Basic health check |

### Workers

| Method | Path              | Description |
| ------ | ----------------- | ----------- |
| GET    | `/workers`        | List workers with nested performance, skills, availability, preferences, emergency contact |
| GET    | `/workers/:id`    | Retrieve a single worker |
| POST   | `/workers`        | Create a worker (payload mirrors the GET response) |
| PUT    | `/workers/:id`    | Update an existing worker |
| DELETE | `/workers/:id`    | Remove a worker and related records |

### Shift Templates

| Method | Path           | Description |
| ------ | -------------- | ----------- |
| GET    | `/shifts`      | List shift templates; include `?date=YYYY-MM-DD` to embed that day’s instance data |
| GET    | `/shifts/:id`  | Retrieve a single template (optional `?date=...`) |
| POST   | `/shifts`      | Create a new shift template |
| PUT    | `/shifts/:id`  | Update an existing shift template |
| DELETE | `/shifts/:id`  | Delete a shift template (cascade removes related instances) |

### Shift Instances & Assignments

| Method | Path                                   | Description |
| ------ | -------------------------------------- | ----------- |
| GET    | `/shift-instances`                     | List instances (optionally filter by `?date=`) |
| GET    | `/shift-instances/:id`                 | Retrieve one instance with assigned workers/vehicles |
| POST   | `/shift-instances`                     | Create a shift instance for a template/date |
| PATCH  | `/shift-instances/:id`                 | Update date/status/notes or active flag |
| POST   | `/shift-instances/:id/activate`        | Mark the instance as active for its date (deactivates others) |
| POST   | `/shift-instances/:id/workers`         | Replace worker assignments (expects `assignments: [{ workerId, role, assignedHours }]`) |
| POST   | `/shift-instances/:id/vehicles`        | Replace vehicle assignments (expects `assignments: [{ vehicleId, status }]`) |

### Vehicles

| Method | Path           | Description |
| ------ | -------------- | ----------- |
| GET    | `/vehicles`    | List vehicles |
| GET    | `/vehicles/:id`| Retrieve a single vehicle |
| POST   | `/vehicles`    | Create a vehicle |
| PUT    | `/vehicles/:id`| Update a vehicle |
| DELETE | `/vehicles/:id`| Remove a vehicle (and related assignments) |

### Analytics Reports

| Method | Path                     | Description |
| ------ | ------------------------ | ----------- |
| GET    | `/reports/runs/latest`   | Fetch metadata for the most recent analytics report |
| GET    | `/reports/runs`          | Paginated list of generated reports (admin only) |
| GET    | `/reports/runs/:id/download?type=pdf\|csv` | Download a specific report artifact |
| POST   | `/reports/runs`          | Trigger on-demand report generation (admin only) |

Reports summarise staffing utilisation, overtime exposure, and route completion rates for the configured time window. Files are written to `api/../reports/` and, when SMTP credentials are present, emailed to the configured recipients.

#### Manual CLI trigger

1. Ensure the API is running and obtain an admin JWT (see `/auth/login`).
2. Export the token and call the helper script:

   ```bash
   export REPORT_API_TOKEN="<jwt-token>"
   export REPORT_API_URL="http://localhost:3002"
   node scripts/trigger_operations_report.js
   ```

   Optional overrides:

   - `REPORT_START_DATE` / `REPORT_END_DATE` – ISO dates (`YYYY-MM-DD`).
   - `REPORT_OVERRIDE_RECIPIENTS` – temporary comma-separated recipient list.

The command returns the run identifier and paths for the generated CSV/PDF files.

## Payload Examples

### Worker

```json
{
  "name": "...",
  "position": "...",
  "email": "...",
  "phone": "...",
  "startDate": "2020-03-15",
  "status": "available",
  "shiftId": null,
  "hoursWorkedThisWeek": 32,
  "overtimeHours": 4,
  "lastWorkDate": "2024-01-14",
  "notes": "Optional notes",
  "performance": {
    "efficiency": 95,
    "reliability": 98,
    "rating": 4.8
  },
  "preferences": {
    "preferredShifts": [2, 3],
    "maxHoursPerWeek": 40,
    "notes": "Prefers morning shifts"
  },
  "skills": ["driver", "equipment_operator"],
  "availability": {
    "monday": { "available": true, "shifts": [1, 2, 3] },
    "saturday": { "available": false, "shifts": [] }
  },
  "emergencyContact": {
    "name": "Fatma Yılmaz",
    "phone": "+90 442 987 6543",
    "relation": "Eş"
  }
}
```

### Shift Instance (create/update)

```json
{
  "shiftId": 3,
  "shiftDate": "2024-09-20",
  "status": "planned",
  "isActive": true,
  "notes": "Sabah vardiyası için hazır"
}
```

### Assign Workers to an Instance

```json
{
  "assignments": [
    { "workerId": 2, "role": "Supervisor", "assignedHours": 4 },
    { "workerId": 8, "role": "Driver", "assignedHours": 4 }
  ]
}
```

### Assign Vehicles to an Instance

```json
{
  "assignments": [
    { "vehicleId": 1, "status": "active" },
    { "vehicleId": 2, "status": "active" }
  ]
}
```

## Front-end Integration Notes

- `shared/api.js` provides a lightweight fetch wrapper; `shifts.js` now relies on it to keep the UI in sync with the new endpoints.
- `ShiftsManager` falls back to the static demo data if the API is unreachable, but will prefer live data whenever available.
- When extending other pages (vehicles, workers) prefer using `ApiClient` instead of mutating the in-memory `AppData` directly.
