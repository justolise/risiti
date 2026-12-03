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

## Environment variables (`apps/api/.env`)

- `DATABASE_URL`, `DIRECT_URL`: PostgreSQL connection strings.
- `JWT_SECRET`, `JWT_EXPIRES_IN`: JWT signing secret (min 16 chars) and expiry.
- `FIELD_ENCRYPTION_KEY`: Base64-encoded 32-byte key for encrypting supplier National IDs (`openssl rand -base64 32`).
- `STORAGE_DRIVER`: `local` (default, stores under `STORAGE_LOCAL_DIR`) or `s3` (S3-compatible private bucket such as Supabase Storage).
- `STORAGE_LOCAL_DIR`: Directory for local file storage (default `./uploads`).
- `STORAGE_SIGNED_URL_EXPIRES_SECONDS`: Signed URL lifetime in seconds (default `300`).
- `STORAGE_BUCKET`, `STORAGE_REGION`, `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`: Required when `STORAGE_DRIVER=s3`.
