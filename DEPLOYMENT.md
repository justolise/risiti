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
