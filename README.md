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
- `SEED_ORG_ID`, `SEED_ORG_NAME`, `SEED_ORG_KRA_PIN`, `SEED_OWNER_EMAIL`, `SEED_OWNER_NAME`, `SEED_STAFF_EMAIL`, `SEED_STAFF_NAME`, `SEED_DEFAULT_PASSWORD`: Used by `prisma/seed.ts`.
- `VITE_API_URL`, `VITE_PORT` (`apps/web/.env`): Frontend API base URL and dev server port.
