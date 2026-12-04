# Risiti

[![CI](https://github.com/justolise/risiti/actions/workflows/ci.yml/badge.svg)](https://github.com/justolise/risiti/actions/workflows/ci.yml)

Risiti helps Kenyan SMEs document purchases made from informal suppliers who do not issue KRA eTIMS tax invoices—turning missing paperwork into clear audit dossiers, signed payment vouchers, withholding-tax records, and estimated tax-exposure tracking before filing season.

## The Problem & Who It Is For

Under Kenya's eTIMS tax-invoicing rules, business expenses lacking valid eTIMS tax invoices risk disallowance during KRA audits (typically adding 30% corporate tax exposure on undocumented spend). Event organisers, construction contractors, logistics firms, hospitality operators, and growing SMEs regularly pay casual tradespeople and informal vendors via M-Pesa, bank transfer, or cash who are not eTIMS-registered. Risiti separates every expense into **COMPLIANT** (verified eTIMS invoice), **SUPPORTED** (payment proof + sequential payment voucher + supplier KRA PIN or National ID), or **AT_RISK**, so finance teams know what is exposed and what step resolves it next.

> **Disclaimer**: Vouchers and payment proofs strengthen your records for an audit. They do **not** replace an eTIMS invoice. Tax rates and estimated exposure figures are configurable data for planning, not legal or tax advice.

---

## Features by Module

- **Auth & RBAC**: Business signup (`Organization` + `OWNER`), `OWNER` / `STAFF` role enforcement, JWT Bearer auth (`JwtStrategy` re-validates user + role against Postgres on every request), strict multi-tenant `orgId` isolation (cross-tenant IDs return `404`).
- **Suppliers & Invites**: Kenyan `+254` phone normalisation, AES-256-GCM encrypted National IDs at rest (masked in list views), spend summaries, ID/PIN attachments, compliance progress checklist, and 14-day one-time SHA-256 portal invites with optional SMS.
- **Expenses & Attachments**: Decimal-exact (`decimal.js`) KES amounts, magic-byte + MIME file validation (5 MB max; PDF/JPG/PNG/WEBP) stored on local disk or private S3/Supabase Storage with short-lived signed URLs, and automated `docStatus` recomputation.
- **Payments, WHT & Vouchers**: Manual payment recording (`MPESA_MANUAL`, `BANK`, `CASH`) capped to remaining balance, duplicate M-Pesa receipt blocking, configurable org WHT rules & corporate tax rate (`OWNER`-only), transactional `PV-YYYY-NNNNN` sequential numbering, server-side `pdfmake` PDF generation, and `OWNER` voiding.
- **Public Supplier Portal & eTIMS**: Throttled mobile-first `/portal/:token` workflow (consent + details, `PIN_CERT`/`SUPPLIER_ID` uploads, 6-digit scrypt OTP voucher acceptance capped at 5 wrong attempts + PDF stamp, optional eTIMS invoice linking) backed by deterministic `MockKraAdapter` and `ConsoleSmsProvider`, plus `AuditLog` (`OWNER`-only Settings tab).
- **Dashboard, CSV Report, Notifications & Reminders**: `Africa/Nairobi` (UTC+3) KPI cards with previous-period deltas, 6-month trend area chart & spend-by-status donut (Recharts with `"View as table"` toggles), oldest-first action queue, UTF-8 BOM CSV exposure export with Excel formula-injection protection and totals row, in-app notification bell (60 s poll + focus refetch), and daily/monthly deduplicated cron jobs (`RemindersService`).

---

## Tech Stack

- **Backend (`apps/api`)**: NestJS 11, Prisma 6, PostgreSQL 18, `decimal.js`, `pdfmake` 0.3, `@nestjs/schedule`, `@nestjs/throttler`, `helmet`, `@aws-sdk/client-s3`, Jest 30 + Supertest.
- **Frontend (`apps/web`)**: React 19, Vite 8, Tailwind CSS v4, TanStack Query 5, `react-hook-form` + `zod`, `recharts` 3, Playwright + `@axe-core/playwright`.
- **Shared (`packages/shared`)**: Dual ESM/CJS TypeScript package for domain types, status computation rules, and regex/validation helpers.

---

## Architecture

```text
+-----------------------+        HTTPS (JWT / Portal Token)        +------------------------------+
|  React 19 Web Client  | ---------------------------------------> |  NestJS 11 API (/api/v1)     |
|  (Vercel / CF Pages)  |                                          |  (Render / Docker Node 24)   |
+-----------------------+                                          +--------------+---------------+
                                                                                  |
                             +--------------------------+-------------------------+--------------------+
                             |                          |                         |                    |
                             v                          v                         v                    v
                    +-----------------+       +------------------+      +------------------+   +---------------+
                    | PostgreSQL 18   |       | S3 / Supabase    |      | KraAdapter       |   | SmsProvider   |
                    | (Prisma Pool +  |       | Private Bucket   |      | (MockKraAdapter  |   | (ConsoleSms   |
                    |  DIRECT_URL)    |       | Signed URLs      |      |  or Live Stub)   |   |  Driver)      |
                    +-----------------+       +------------------+      +------------------+   +---------------+
```

### Folder Structure

```text
risiti/
├── apps/
│   ├── api/                 # NestJS API, Prisma schema & migrations, unit + e2e specs, Dockerfile
│   └── web/                 # React + Vite frontend, Playwright a11y spec, vercel.json
├── packages/
│   └── shared/              # Shared TypeScript types, docStatus helpers, Kenyan PIN/M-Pesa validators
├── docs/
│   ├── API.md               # Endpoint table & error shape contract
│   ├── DEMO_SCRIPT.md       # 6-7 min walkthrough, Q&A cheat sheet, fallback plan
│   ├── REGRESSION.md        # Manual release regression checklist
│   ├── postman_collection.json
│   └── screenshots/         # Playwright/manual screenshots
├── scripts/
│   └── smoke.sh             # Live API + Web curl verification script
├── render.yaml              # Render deployment blueprint for API
└── docker-compose.yml       # Local Postgres + isolated Postgres test DB (port 5433)
```

---

## Local Setup

1. Start PostgreSQL (`postgres` on `5432`, optional `postgres-test` on `5433`):

   ```bash
   docker compose up -d
   ```

2. Copy environment templates and configure local values (generate a real 32-byte key for `FIELD_ENCRYPTION_KEY` via `openssl rand -base64 32`):

   ```bash
   cp apps/api/.env.example apps/api/.env
   cp apps/web/.env.example apps/web/.env
   ```

3. Install dependencies and build all workspace packages (`@risiti/shared`, API, Web):

   ```bash
   pnpm install
   pnpm build
   ```

4. Apply database migrations and seed the demo organisation (`Demo Events Ltd`):

   ```bash
   pnpm --filter risiti-api migrate:deploy
   pnpm seed:demo
   ```

   To wipe only the demo organisation's data and re-seed from scratch:

   ```bash
   pnpm --filter risiti-api seed:demo -- --reset
   ```

5. Start both API (`http://localhost:3000/api/v1`) and Web (`http://localhost:5173`):

   ```bash
   pnpm dev
   ```

### Demo Accounts

| Role    | Email                     | Password     | Organisation    |
| ------- | ------------------------- | ------------ | --------------- |
| `OWNER` | `owner@demo.risiti.local` | `Demo#12345` | Demo Events Ltd |
| `STAFF` | `staff@demo.risiti.local` | `Demo#12345` | Demo Events Ltd |

---

## Environment Variables

### API (`apps/api/.env`)

| Variable                             | Example                                                 | Secret | Notes                                                                                                                                                |
| ------------------------------------ | ------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                           | `development`                                           | No     | Set `production` on Render/live host                                                                                                                 |
| `HOST`                               | `0.0.0.0`                                               | No     | Bind host                                                                                                                                            |
| `PORT`                               | `3000`                                                  | No     | Listening port                                                                                                                                       |
| `API_PREFIX`                         | `api/v1`                                                | No     | Global route prefix                                                                                                                                  |
| `WEB_ORIGIN`                         | `http://localhost:5173`                                 | No     | Comma-separated exact allowed frontend URLs (no trailing slash)                                                                                      |
| `PORTAL_BASE_URL`                    | `http://localhost:5173`                                 | No     | Frontend origin for generated `/portal/:token` links                                                                                                 |
| `DATABASE_URL`                       | `postgresql://risiti:risiti@localhost:5432/risiti`      | Yes    | Runtime connection string (pooled for Supabase)                                                                                                      |
| `DIRECT_URL`                         | `postgresql://risiti:risiti@localhost:5432/risiti`      | Yes    | Direct Postgres URL used by Prisma migrations                                                                                                        |
| `DATABASE_URL_TEST`                  | `postgresql://risiti:risiti@localhost:5433/risiti_test` | Yes    | Test DB used by `pnpm --filter risiti-api test:e2e`                                                                                                  |
| `JWT_SECRET`                         | `openssl rand -hex 32`                                  | Yes    | Min 16 chars                                                                                                                                         |
| `JWT_EXPIRES_IN`                     | `7d`                                                    | No     | JWT lifetime                                                                                                                                         |
| `FIELD_ENCRYPTION_KEY`               | `openssl rand -base64 32`                               | Yes    | Base64-encoded 32-byte key for National ID AES-256-GCM encryption                                                                                    |
| `STORAGE_DRIVER`                     | `local`                                                 | No     | `local` or `s3`                                                                                                                                      |
| `STORAGE_LOCAL_DIR`                  | `./uploads`                                             | No     | Required when `STORAGE_DRIVER=local`                                                                                                                 |
| `STORAGE_SIGNED_URL_EXPIRES_SECONDS` | `300`                                                   | No     | Signed S3 URL TTL in seconds                                                                                                                         |
| `STORAGE_BUCKET`                     | `risiti-attachments`                                    | No     | Required when `STORAGE_DRIVER=s3`                                                                                                                    |
| `STORAGE_REGION` / `S3_REGION`       | `us-east-1`                                             | No     | S3 region (`S3_REGION` overrides `STORAGE_REGION` if both set)                                                                                       |
| `S3_FORCE_PATH_STYLE`                | `true`                                                  | No     | Must be `true` for Supabase Storage S3 compatibility                                                                                                 |
| `STORAGE_ENDPOINT`                   | `https://<ref>.supabase.co/storage/v1/s3`               | No     | Custom S3 endpoint                                                                                                                                   |
| `STORAGE_ACCESS_KEY_ID`              | `...`                                                   | Yes    | S3 access key                                                                                                                                        |
| `STORAGE_SECRET_ACCESS_KEY`          | `...`                                                   | Yes    | S3 secret key                                                                                                                                        |
| `KRA_ADAPTER`                        | `mock`                                                  | No     | `mock` or `live`                                                                                                                                     |
| `SMS_DRIVER`                         | `console`                                               | No     | `console`                                                                                                                                            |
| `REMINDERS_ENABLED`                  | `true`                                                  | No     | Enables `@nestjs/schedule` crons (`Africa/Nairobi`)                                                                                                  |
| `DEMO_JOBS_ENABLED`                  | `false`                                                 | No     | Enables `POST /api/v1/jobs/run-reminders` (`OWNER`-only)                                                                                             |
| `DEMO_MODE`                          | `false`                                                 | No     | **Must be `false` for any real production use.** When `true`, portal shows a demo banner, returns `devOtp` in prod, and mounts `/jobs/run-reminders` |
| `SEED_*`                             | See `.env.example`                                      | Dev    | Demo org & user seed defaults                                                                                                                        |

### Web (`apps/web/.env`)

| Variable       | Example                        | Notes                                                        |
| -------------- | ------------------------------ | ------------------------------------------------------------ |
| `VITE_API_URL` | `http://localhost:3000/api/v1` | Embedded at build time (`vite build`); must end in `/api/v1` |
| `VITE_PORT`    | `5173`                         | Local Vite dev server port                                   |

---

## Testing

- **Unit & mocked service tests**:

  ```bash
  pnpm test
  pnpm --filter risiti-api test --coverage
  ```

- **End-to-end tests against real PostgreSQL (`test/tenant-isolation.e2e-spec.ts`, `roles`, `portal`, `dashboard`)**:

  ```bash
  docker compose up -d postgres-test
  pnpm --filter risiti-api test:e2e
  ```

- **Accessibility & full-page screenshots (`@axe-core/playwright`)**:
  Install Playwright Chromium once (`pnpm --filter risiti-client exec playwright install chromium`), start the local API & Web stack (`pnpm dev`) with `pnpm seed:demo`, then run:

  ```bash
  pnpm --filter risiti-client test:a11y
  ```

- **Live curl smoke verification**:

  ```bash
  API_URL=http://localhost:3000/api/v1 WEB_URL=http://localhost:5173 ./scripts/smoke.sh
  ```

---

## Reminders

- **Schedule (`Africa/Nairobi`, UTC+3)**: `08:00` daily for stale `AT_RISK` summaries (>7 days) and unopened supplier invite SMS reminders (every 3+ days up to 3 attempts, after which the supplier becomes `UNRESPONSIVE`); `08:00` on the 1st of each month for previous-month summaries.
- **Deduplication**: Every notification inserts with a deterministic unique `dedupeKey` and skips Prisma `P2002` duplicates cleanly.
- **Demo trigger**: With `DEMO_MODE=true` or `DEMO_JOBS_ENABLED=true`, `OWNER`s can trigger `POST /api/v1/jobs/run-reminders` for their own organisation; otherwise the route returns `404`.

---

## Screenshots

Captured with `pnpm --filter risiti-client test:a11y` at desktop (`1280×800`) and mobile (`390×844`) viewports:

### Dashboard (Light, Dark & Mobile)

![Dashboard (Light)](docs/screenshots/dashboard-desktop.png)

![Dashboard (Dark)](docs/screenshots/dashboard-dark-desktop.png)

![Dashboard (Mobile)](docs/screenshots/dashboard-mobile.png)

### Core Workflows

![Expenses](docs/screenshots/expenses-desktop.png)

![Suppliers](docs/screenshots/suppliers-desktop.png)

![Vouchers](docs/screenshots/vouchers-desktop.png)

![Reports](docs/screenshots/reports-desktop.png)

![Settings](docs/screenshots/settings-desktop.png)

![Supplier Portal (Mobile)](docs/screenshots/portal-invalid-mobile.png)

---

## Live URLs

- **Web App (Vercel)**: <https://risiti-eight.vercel.app>
- **API Base (Render)**: <https://risiti-api.onrender.com/api/v1>
- **API Health Check**: <https://risiti-api.onrender.com/api/v1/health>

> Note: Render free-tier instances sleep after ~15 minutes of inactivity; allow 30–50 s on the first request to wake up.

## Known Limitations & Future Work

- **Limitations**: Mock KRA (`MockKraAdapter`) and console SMS (`ConsoleSmsProvider`) are simulated adapters; payments are recorded manually (no live M-Pesa Daraja B2C/STK initiation); tax exposure and WHT defaults are estimates rather than certified tax advice.
- **Future Work**: Live KRA GavaConnect / VSCU eTIMS verification, Daraja M-Pesa B2C disbursements & automatic webhook matching, multi-user team invites inside the UI, and bulk CSV expense import.
