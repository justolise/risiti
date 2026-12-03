# Risiti

Helps Kenyan businesses document expenses paid to suppliers who do not issue eTIMS invoices: supplier onboarding, vouchers with withholding tax, payment proof, and an estimated tax-exposure dashboard.

> Risiti vouchers and payment proofs strengthen audit defensibility. They do not replace an eTIMS invoice. Tax rates are configurable data, not legal advice.

## Tech stack

pnpm monorepo: NestJS 11 + Prisma 6 + PostgreSQL (`apps/api/`), React 19 + Vite 8 + Tailwind CSS v4 (`apps/web/`), shared types and validation (`packages/shared/`), TypeScript throughout.

## Features implemented

- **Day 1 — Auth & foundation**: Organization + User (`OWNER` / `STAFF`), JWT auth, role guard, design tokens, light/dark themes, AppShell, protected routes.
- **Day 2 — Suppliers, Expenses & Documents**:
  - Suppliers CRUD with Kenyan phone normalisation (`+254...`), encrypted National IDs (`AES-256-GCM`), masked list fields, spend summary, and supplier attachments.
  - Expenses CRUD with exact decimal money handling (`decimal.js`), date/category filters, attachment uploads (5 MB max, PDF/JPG/PNG/WEBP magic-byte verification, `local` or `s3` storage), and live documentation status engine (`COMPLIANT`, `SUPPORTED`, `AT_RISK`).
- **Day 3 — Payments, Vouchers & Tax Settings**:
  - Manual payments (`MPESA_MANUAL`, `BANK`, `CASH`) with remaining-balance cap, unique M-Pesa receipt enforcement, and OWNER voiding.
  - Configurable organisation WHT rates & corporate tax settings (`OWNER`-only edits, default illustrative rates seeded on signup and seed).
  - Payment vouchers with transactional per-year sequential numbering (`PV-YYYY-00001`), server-side `pdfmake` A4 PDF generation, voiding with reason, and `/vouchers` + `/settings` UI.
- **Day 4 — Supplier Portal, OTP Acceptance, eTIMS & Audit Log**:
  - Supplier portal invites (`POST /suppliers/:id/invite`, revoke, metadata) using 256-bit SHA-256 hashed tokens shown once on creation and optional SMS delivery via `ConsoleSmsProvider`.
  - Mobile-first public supplier portal (`/portal/:token`, throttled 30 req/min/IP) where suppliers give consent, update details/identity docs (`PIN_CERT`, `SUPPLIER_ID`), accept vouchers via 6-digit SMS OTP (`3 req/10 min`, 5 attempts max) with PDF re-generation, and submit eTIMS invoices.
  - Deterministic `MockKraAdapter` (`NOT_FOUND` on invoice ending `0`, `AMOUNT_MISMATCH` on `9`, `PIN_MISMATCH` on invalid PIN, otherwise `VERIFIED`) + OWNER-only eTIMS unlinking.
  - `AuditLog` tracking staff and supplier portal actions (`GET /audit-logs`, OWNER-only Settings tab).
- **Day 5 — Risk Dashboard, Exposure CSV, Notifications & Automated Reminders**:
  - Tax exposure dashboard (`GET /dashboard/summary`, `trend`, `top-risk-suppliers`, `action-queue`) with Africa/Nairobi (UTC+3) date presets, Recharts area and donut charts with data-table toggles, and action-queue deep links.
  - Exposure report (`GET /reports/exposure?from&to&format=csv|json`) with UTF-8 BOM Excel CSV output, formula-injection protection, totals row, 366-day / 10,000-row cap, and `REPORT_EXPORTED` auditing.
  - In-app notifications (`GET /notifications`, unread count badge polled every 60 s and on focus, mark read / mark all read) and automated daily/monthly reminder jobs (`RemindersService`).

## Reminders

- **Schedule (`Africa/Nairobi`, UTC+3, controlled by `REMINDERS_ENABLED=true|false`)**:
  - `08:00` daily — **Stale at-risk check**: groups `AT_RISK` expenses older than 7 days into one daily OWNER notification per org (`stale:{orgId}:{yyyy-MM-dd}`).
  - `08:00` daily — **Unopened portal invite reminders**: sends an SMS reminder when an active invite is unopened 3+ days after creation or the previous reminder (up to 3 reminders). After the 3rd reminder with no open, marks the supplier `UNRESPONSIVE` and notifies OWNERs (`invite:{supplierId}:{n}`).
  - `08:00` on the 1st of each month — **Monthly summary**: creates a `MONTHLY_SUMMARY` OWNER notification summarising the previous Nairobi month (`summary:{orgId}:{yyyy-MM}`).
- **Deduplication**: every generated notification enforces a unique `dedupeKey`, catching Prisma unique-constraint violations so repeated or concurrent runs never duplicate notifications.
- **Demo trigger (`DEMO_JOBS_ENABLED=true`)**: mounts `POST /api/v1/jobs/run-reminders` (`OWNER`-only, scoped to the caller's organisation) to run the daily stale-expense and invite-reminder checks on demand. Returns `404` when `DEMO_JOBS_ENABLED=false`.

## Testing

- **Unit & service tests** (`pnpm test`): runs Jest unit tests across shared logic (`exposure`, `dates`, `csv`, `reminders`, `money`, `wht`, `doc-status`, `token`, `otp`) and mocked service tests.
- **End-to-end tests** (`pnpm --filter risiti-api test:e2e`):
  1. Start the isolated Postgres test database: `docker compose up -d postgres-test` (listens on `localhost:5433`, uses `tmpfs`).
  2. Ensure `DATABASE_URL_TEST=postgresql://risiti:risiti@localhost:5433/risiti_test` is set in `apps/api/.env` (or passed via environment).
  3. Run `pnpm --filter risiti-api test:e2e` — applies Prisma migrations via `prisma migrate deploy`, truncates tables cleanly between suites, and runs `tenant-isolation`, `roles`, `portal`, and `dashboard` supertest suites against real PostgreSQL.

## Run locally

```bash
docker compose up -d
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
pnpm install
pnpm build
pnpm db:migrate -- --name init && pnpm db:seed
pnpm dev
```

Demo login after seeding: `owner@demo.risiti.local` / `Demo#12345`

## Environment variables (`apps/api/.env` and `apps/web/.env`)

- `NODE_ENV`, `HOST`, `PORT`, `API_PREFIX`, `WEB_ORIGIN`: API runtime host/port/prefix and allowed CORS origin.
- `DATABASE_URL`, `DIRECT_URL`: PostgreSQL connection strings.
- `JWT_SECRET`, `JWT_EXPIRES_IN`: JWT signing secret (min 16 chars) and expiry.
- `FIELD_ENCRYPTION_KEY`: Base64-encoded 32-byte key for encrypting supplier National IDs (`openssl rand -base64 32`).
- `STORAGE_DRIVER`: `local` (stores under `STORAGE_LOCAL_DIR`) or `s3` (S3-compatible private bucket such as Supabase Storage).
- `STORAGE_LOCAL_DIR`: Directory for local file storage (required when `STORAGE_DRIVER=local`).
- `STORAGE_SIGNED_URL_EXPIRES_SECONDS`: Signed URL lifetime in seconds.
- `STORAGE_BUCKET`, `STORAGE_REGION`, `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`: Required when `STORAGE_DRIVER=s3`.
- `PORTAL_BASE_URL`, `KRA_ADAPTER`, `SMS_DRIVER`: Supplier portal base origin (`http://localhost:5173` locally), KRA verification adapter (`mock` | `live`), and SMS driver (`console`).
- `REMINDERS_ENABLED`, `DEMO_JOBS_ENABLED`: Enable/disable scheduled reminder crons (`true`/`false`) and whether `POST /api/v1/jobs/run-reminders` is mounted (`false` in production).
- `DATABASE_URL_TEST`: PostgreSQL connection string used by `pnpm --filter risiti-api test:e2e` (`postgres-test` on port `5433`).
- `SEED_ORG_ID`, `SEED_ORG_NAME`, `SEED_ORG_KRA_PIN`, `SEED_OWNER_EMAIL`, `SEED_OWNER_NAME`, `SEED_STAFF_EMAIL`, `SEED_STAFF_NAME`, `SEED_DEFAULT_PASSWORD`: Used by `prisma/seed.ts`.
- `VITE_API_URL`, `VITE_PORT` (`apps/web/.env`): Frontend API base URL and dev server port.
