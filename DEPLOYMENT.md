# Deployment Guide

Target architecture: **Supabase** (PostgreSQL + Private S3-compatible Storage) + **Render** (Docker/Node NestJS API) + **Vercel or Cloudflare Pages** (React/Vite static SPA).

> Always wake your Render API and Supabase project **at least 5 minutes before the demo** so cold starts or paused free-tier instances do not delay the first request.

---

## Part 1 — What You Must Provision Manually (Supabase, Render, Vercel/Cloudflare)

### Step 1: Supabase (Database + Private Storage)

1. Create a new Supabase project and choose a strong Postgres password.
2. Copy **two** database URLs from **Project Settings -> Database -> Connection string**:
   - `DATABASE_URL` (Transaction pooler, port `6543`, append `?pgbouncer=true&connection_limit=1`).
   - `DIRECT_URL` (Direct/Session connection, port `5432`, required by `prisma migrate deploy`).
3. Create a **private** Storage bucket named `risiti-attachments` (keep **Public bucket = OFF**).
4. Under **Project Settings -> Storage -> S3 Access Keys**, generate an Access Key ID and Secret Access Key, and note your S3 Endpoint URL (`https://<project-ref>.storage.supabase.co/storage/v1/s3`) and Region (usually `us-east-1` or your project region).

### Step 2: Generate Production Secrets Locally

Run these commands in your terminal and save the outputs for Render:

```bash
# JWT_SECRET (min 16 chars)
openssl rand -hex 32

# FIELD_ENCRYPTION_KEY (exact 32 bytes base64 for AES-256-GCM)
openssl rand -base64 32
```

### Step 3: Deploy the API (`apps/api`) on Render

1. Push your repository to GitHub (`main` branch).
2. In Render, click **New + -> Blueprint** (uses root [`render.yaml`](./render.yaml)) OR create a **Web Service** manually using:
   - **Root Directory**: `.` (monorepo root, or Docker context `.` with Dockerfile path `apps/api/Dockerfile`)
   - **Build Command**: `corepack enable && pnpm install --frozen-lockfile && pnpm --filter @risiti/shared build && pnpm --filter risiti-api exec prisma generate && pnpm --filter risiti-api build`
   - **Pre-Deploy Command**: `pnpm --filter risiti-api migrate:deploy`
   - **Start Command**: `node apps/api/dist/main.js`
   - **Health Check Path**: `/api/v1/health`
3. Paste all production environment variables (checklist below), temporarily leaving `WEB_ORIGIN` and `PORTAL_BASE_URL` ready to update once Vercel/Cloudflare gives your frontend domain.
4. _(Demo deployment only)_ To load demo data once against your Supabase DB from your machine with `DIRECT_URL` set in `apps/api/.env`:

   ```bash
   pnpm --filter risiti-api migrate:deploy
   pnpm --filter risiti-api seed:demo
   ```

### Step 4: Deploy the Frontend (`apps/web`) on Vercel or Cloudflare Pages

1. Create a new project pointing to the same GitHub repository:
   - **Root Directory**: `apps/web` _(or build from repo root with `pnpm --filter @risiti/shared build && pnpm --filter risiti-client build` and output directory `apps/web/dist`)_
   - **Vercel**: [`apps/web/vercel.json`](./apps/web/vercel.json) handles SPA route rewrites (`/(.*) -> /index.html`).
   - **Cloudflare Pages**: [`apps/web/public/_redirects`](./apps/web/public/_redirects) (`/* /index.html 200`) handles SPA route rewrites cleanly.
2. Add build-time environment variable:
   - `VITE_API_URL=https://<your-render-service>.onrender.com/api/v1` (must end in `/api/v1`, **no trailing slash**).
3. Redeploy if `VITE_API_URL` changed (Vite bakes `VITE_*` variables at build time).
4. Copy the live frontend URL (`https://<your-app>.vercel.app`, **no trailing slash**) into Render's `WEB_ORIGIN` and `PORTAL_BASE_URL`, then restart/redeploy the Render service.

### Step 5: Verify Live Stack with Smoke Script

```bash
API_URL=https://<your-api>.onrender.com/api/v1 WEB_URL=https://<your-web>.vercel.app ./scripts/smoke.sh
```

---

## Part 2 — Production Environment Checklist

| Target | Variable                             | Example / Action                                                        | Secret? |
| ------ | ------------------------------------ | ----------------------------------------------------------------------- | ------- |
| API    | `NODE_ENV`                           | `production`                                                            | No      |
| API    | `HOST`                               | `0.0.0.0`                                                               | No      |
| API    | `PORT`                               | `3000` (or platform `$PORT`)                                            | No      |
| API    | `API_PREFIX`                         | `api/v1`                                                                | No      |
| API    | `WEB_ORIGIN`                         | `https://risiti-eight.vercel.app` (exact origin, **no trailing slash**) | No      |
| API    | `PORTAL_BASE_URL`                    | `https://risiti-eight.vercel.app` (**no trailing slash**)               | No      |
| API    | `DATABASE_URL`                       | Supabase transaction pooler URL (`?pgbouncer=true&connection_limit=1`)  | **Yes** |
| API    | `DIRECT_URL`                         | Supabase direct/session URL (used by Prisma migrations)                 | **Yes** |
| API    | `JWT_SECRET`                         | Output of `openssl rand -hex 32`                                        | **Yes** |
| API    | `JWT_EXPIRES_IN`                     | `7d`                                                                    | No      |
| API    | `FIELD_ENCRYPTION_KEY`               | Output of `openssl rand -base64 32`                                     | **Yes** |
| API    | `STORAGE_DRIVER`                     | `s3`                                                                    | No      |
| API    | `STORAGE_BUCKET`                     | `risiti-attachments`                                                    | No      |
| API    | `STORAGE_REGION` / `S3_REGION`       | `us-east-1` (match Supabase project region)                             | No      |
| API    | `S3_FORCE_PATH_STYLE`                | `true`                                                                  | No      |
| API    | `STORAGE_ENDPOINT`                   | `https://<ref>.storage.supabase.co/storage/v1/s3`                       | No      |
| API    | `STORAGE_ACCESS_KEY_ID`              | Supabase S3 Access Key ID                                               | **Yes** |
| API    | `STORAGE_SECRET_ACCESS_KEY`          | Supabase S3 Secret Access Key                                           | **Yes** |
| API    | `STORAGE_SIGNED_URL_EXPIRES_SECONDS` | `300`                                                                   | No      |
| API    | `KRA_ADAPTER`                        | `mock`                                                                  | No      |
| API    | `SMS_DRIVER`                         | `console`                                                               | No      |
| API    | `REMINDERS_ENABLED`                  | `true`                                                                  | No      |
| API    | `DEMO_JOBS_ENABLED`                  | `false` (`true` for demo only)                                          | No      |
| API    | `DEMO_MODE`                          | `false` (**MUST be `false` for any real production deployment**)        | No      |
| Client | `VITE_API_URL`                       | `https://risiti-api.onrender.com/api/v1` (ends in `/api/v1`)            | No      |

---

## Free-Tier Realities & Cron Notes

- **Render Free Tier Cold Starts**: Free Render instances spin down after ~15 minutes of inactivity, causing 30–50 s cold starts on the first request.
- **In-Process Cron Jobs**: Daily (`08:00` Nairobi) and monthly reminder crons run inside the NestJS process via `@nestjs/schedule`. When a free-tier container sleeps, scheduled crons **will not execute**. Options: (1) upgrade to an always-on instance, (2) configure an external uptime keep-alive ping every 10 minutes hitting `/api/v1/health`, or (3) trigger scheduled tasks externally via cron/GitHub Actions against a protected endpoint.
- **Supabase Free Tier**: Free Supabase projects pause after 7 days of zero DB activity; wake the project 5 minutes before demos.

---

## Problems and Fixes

| Symptom                                                                  | Root Cause                                                                        | Fix                                                                                                                                                 |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nest cannot resolve dependency on startup                                | Provider not imported or exported from module                                     | Export service from owning module or mark helper module `@Global()`, and import module in `AppModule`.                                              |
| Browser blocks requests with CORS error                                  | `WEB_ORIGIN` has a trailing slash or wrong scheme/host                            | Set `WEB_ORIGIN` to the exact origin with no trailing `/` (e.g. `https://app.example.com`).                                                         |
| Crash on start (`Cannot find module '@prisma/client'` or outdated types) | `prisma generate` skipped during build                                            | Include `pnpm --filter risiti-api exec prisma generate` before `nest build` (done in `Dockerfile` and `render.yaml`).                               |
| `404` when refreshing `/dashboard` or opening `/portal/:token` directly  | Static host looks for literal file path instead of SPA `index.html`               | Keep [`apps/web/vercel.json`](./apps/web/vercel.json) (Vercel) and [`apps/web/public/_redirects`](./apps/web/public/_redirects) (Cloudflare Pages). |
| Auth requests fail with `"invalid signature"`                            | `JWT_SECRET` rotated or mismatched across environments/restarts                   | Set a stable `JWT_SECRET` in Render env vars and clear `localStorage['risiti.token']` if switching environments.                                    |
| `prisma migrate deploy` hangs or fails through pooler                    | Transaction pooler (`pgbouncer`) does not support Prisma migration advisory locks | Keep pooled URL in `DATABASE_URL` and direct session URL (port `5432`) in `DIRECT_URL` in `schema.prisma`.                                          |
| File uploads or signed URL downloads return 403 / signature errors       | Missing S3 keys, public bucket misconfiguration, or virtual-host DNS routing      | Keep bucket private, set `STORAGE_ACCESS_KEY_ID` + `STORAGE_SECRET_ACCESS_KEY`, and keep `S3_FORCE_PATH_STYLE=true`.                                |
| Slow first login / API timeout after idle period                         | Render free container or paused Supabase DB waking up                             | Visit `/api/v1/health` 5 minutes before demo or add a keep-alive ping.                                                                              |

## Live Deployment Summary & Issues Resolved

- **Web App (`apps/web` on Vercel)**: <https://risiti-eight.vercel.app>
- **API (`apps/api` on Render)**: <https://risiti-api.onrender.com/api/v1>
- **Health Check**: <https://risiti-api.onrender.com/api/v1/health>

### Deployment Steps Taken

1. **Supabase (Database + Private Storage)**: Provisioned PostgreSQL (`DATABASE_URL` on pooler `:6543` with `?pgbouncer=true&connection_limit=1`, and `DIRECT_URL` on `:5432`), ran `pnpm --filter risiti-api migrate:deploy` and `pnpm --filter risiti-api seed:demo`, created private bucket `risiti-attachments`, and generated S3 access keys.
2. **Render (`apps/api`)**: Deployed from `main` using the monorepo root [`apps/api/Dockerfile`](./apps/api/Dockerfile) with Node 24, `pnpm install --frozen-lockfile`, `@risiti/shared` build, `prisma generate`, and `nest build`, configured `/api/v1/health` as the health check path, and populated all API secrets/env vars.
3. **Vercel (`apps/web`)**: Deployed `apps/web` with [`apps/web/vercel.json`](./apps/web/vercel.json) SPA rewrites and `VITE_API_URL=https://risiti-api.onrender.com/api/v1`, then updated `WEB_ORIGIN` and `PORTAL_BASE_URL` on Render to `https://risiti-eight.vercel.app`.

### Hiccups Encountered & How They Were Resolved

- **Supabase Storage S3 setup**:
  - Supabase Storage requires dedicated **S3 Access Keys** (under _Project Settings -> Storage -> S3 Access Keys_), not the Supabase `anon` or `service_role` JWT keys.
  - Because Supabase S3 uses path-style endpoints (`https://<project-ref>.storage.supabase.co/storage/v1/s3`), leaving `S3_FORCE_PATH_STYLE` unset caused virtual-host DNS/signature errors on uploads and signed download URLs. Setting `S3_FORCE_PATH_STYLE=true`, matching `STORAGE_REGION` to the project region, and keeping the `risiti-attachments` bucket private resolved upload and signed-URL downloads.
- **Render deployment**:
  - **Monorepo build order**: Building `apps/api` directly without building `@risiti/shared` and running `prisma generate` first failed module resolution; building from the monorepo root in [`apps/api/Dockerfile`](./apps/api/Dockerfile) (`@risiti/shared build` -> `prisma generate` -> `nest build`) fixed it.
  - **Node.js 20 vs ESM `fontkit` in `pdfmake`**: `pdfmake`/`pdfkit` loads `fontkit@3.0.0` (an ESM-only package) via `require()`, which failed on Node 20; upgrading the Docker base image and CI workflow to **Node 24** resolved voucher PDF generation and tests.
  - **Prisma migrations through Supabase pooler**: Running `prisma migrate deploy` against the `:6543` transaction pooler hung on advisory locks; keeping `:6543` in `DATABASE_URL` and `:5432` in `DIRECT_URL` resolved migrations cleanly.
  - **CORS & trailing slash**: `WEB_ORIGIN` and `PORTAL_BASE_URL` on Render had to match `https://risiti-eight.vercel.app` with **no trailing slash**, and Render needed a redeploy after Vercel generated the final frontend URL.
