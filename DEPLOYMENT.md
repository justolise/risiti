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

## Day 4 — Supplier Portal, OTP Acceptance, eTIMS & Audit Log

- **New required env vars (`apps/api`)**:
  - `PORTAL_BASE_URL`: Public frontend base URL (e.g. `https://app.risiti.example`) used to construct `/portal/:token` links returned by `POST /api/v1/suppliers/:id/invite`.
  - `KRA_ADAPTER`: `mock` (deterministic simulator) or `live` (`LiveKraAdapterStub` until live GavaConnect integration).
  - `SMS_DRIVER`: `console` (dev/test logger; redacts message bodies when `NODE_ENV=production` and never exposes `devOtp` in API responses outside non-production console mode).
- **Database migration**:
  - Run `pnpm --filter risiti-api migrate:deploy` to apply `20261203180000_day4_portal_etims` (`SupplierInvite`, `VoucherOtp`, `AuditLog`, `Supplier.consentAt`, `Voucher.acceptedIp`, and unique index on `(orgId, supplierId, etimsInvoiceNo)`).
- **Manual e2e verification checklist (when PostgreSQL is available)**:
  1. Generate a supplier portal link on `/suppliers/:id`, open `/portal/:token` in a clean browser session, confirm `openedAt` timestamps cleanly on first load, and confirm details + consent + `PIN_CERT`/`SUPPLIER_ID` upload.
  2. Issue a voucher for an expense with that supplier, request the 6-digit OTP on `/portal/:token`, verify failed attempts lock at 5 tries, accept with valid OTP, and check the regenerated voucher PDF includes `"Accepted by <name> on <date>"`.
  3. Verify an eTIMS invoice ending in `0` (`422` Not found), `9` (`422` Amount mismatch), and a normal invoice (`200` `COMPLIANT`, upgrading the supplier to `etimsReady=true, status=COMPLIANT`), then confirm OWNER can unlink it (`DELETE /api/v1/expenses/:id/etims`) and inspect all events under Settings -> Activity log.
