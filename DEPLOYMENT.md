# Deployment

_Record each step you took for apps/api/ and apps/web/, and every issue you resolved._

## Day 2 — Suppliers, Expenses & Attachments

- **New required env vars (`apps/api`)**:
  - `FIELD_ENCRYPTION_KEY`: 32-byte key encoded as base64 (`openssl rand -base64 32`) used for AES-256-GCM encryption of supplier National IDs.
  - `STORAGE_DRIVER`: `local` or `s3`.
  - For `local`: set `STORAGE_LOCAL_DIR` (defaults to `./uploads`; served only through authenticated `GET /api/v1/attachments/:id/url`).
  - For `s3` (e.g. Supabase Storage S3 compatibility): keep the bucket private and set `STORAGE_BUCKET`, `STORAGE_REGION`, `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, and optionally `STORAGE_SIGNED_URL_EXPIRES_SECONDS` (default `300`).
- **Database migration**:
  - Run `pnpm --filter risiti-api migrate:deploy` (executes `prisma migrate deploy`) before starting `apps/api`.

## Day 3 — Payments, Vouchers & Tax Settings

- **Database migration**:
  - Run `pnpm --filter risiti-api migrate:deploy` to apply `20261203120000_day3_payments_vouchers` (`Payment`, `WhtRate`, `Voucher`).
- **PDF generation**:
  - Voucher PDFs are generated server-side with `pdfmake` using its bundled standard fonts (`Helvetica` and `Courier`). No Chromium/headless browser or extra OS packages are required.
- **No new environment variables**:
  - Reuses the existing `STORAGE_DRIVER` (`local` or `s3`) to store generated PDFs at `org/{orgId}/vouchers/{voucherId}.pdf`.
- **Manual concurrency check (when PostgreSQL is available)**:
  - Issue 20 vouchers concurrently against one organisation (`Promise.all` calling `POST /api/v1/expenses/:id/voucher` across 20 expenses) and confirm 20 unique sequential numbers `PV-YYYY-00001` through `PV-YYYY-00020` with no collisions.
