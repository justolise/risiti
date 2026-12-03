# Contributions

Project author: **Onunga** (solo full-stack engineer).

## Areas Designed & Implemented

- **Product research & compliance model**: Defined Kenya-focused informal supplier documentation workflow, three-tier status rules (`COMPLIANT`, `SUPPORTED`, `AT_RISK`), estimated corporate tax exposure formula, and mandatory audit/legal disclaimer UX.
- **Database design (Prisma + PostgreSQL)**: Designed multi-tenant relational schema (`Organization`, `User`, `Supplier`, `Expense`, `Attachment`, `Payment`, `WhtRate`, `Voucher`, `SupplierInvite`, `VoucherOtp`, `AuditLog`, `Notification`) and sequential incremental migrations.
- **Backend API & Domain Logic (`apps/api`)**: Built NestJS authentication (`OWNER`/`STAFF` RBAC, `JwtStrategy` DB re-validation), suppliers with AES-256-GCM National ID encryption, expenses & magic-byte validated storage (`local` & S3), payments & sequential PDF vouchers (`pdfmake`), passwordless supplier portal with SHA-256 links & scrypt OTPs, `MockKraAdapter` eTIMS verification, `AuditService`, dashboard & UTF-8 BOM CSV exports, and deduplicated reminder cron jobs.
- **Frontend UI (`apps/web`)**: Built responsive light/dark React 19 UI with Tailwind v4 design tokens, accessible forms (`react-hook-form` + `zod`), Recharts dashboard with table fallbacks, notification bell sheet/popover, 6-step mobile supplier portal, session-expiry handling, and ErrorBoundary.
- **Testing & Release Automation**: Created Jest pure/service unit test suites, four supertest e2e suites against PostgreSQL 18, Playwright + `@axe-core/playwright` audit spec, `scripts/smoke.sh`, multi-stage `Dockerfile`, `render.yaml`, and GitHub Actions CI.
- **Documentation**: Authored `README.md`, `DEPLOYMENT.md`, `docs/API.md`, `docs/postman_collection.json`, `docs/REGRESSION.md`, and `docs/DEMO_SCRIPT.md`.

## Tools Used

- Node.js, pnpm workspaces, TypeScript, NestJS 11, Prisma 6, PostgreSQL 18, React 19, Vite 8, Tailwind CSS v4, Recharts, Jest 30, Supertest, Playwright, `@axe-core/playwright`.
- **AI coding assistant disclosure**: An AI coding assistant helped generate boilerplate, tests, and documentation drafts under my direction; I reviewed, verified, tested, and adapted all code and configurations.

## What I Learned

- TODO: Add 2–3 personal reflections from building, debugging, and deploying Risiti (e.g., handling `Africa/Nairobi` calendar boundaries, Prisma connection pooling vs `DIRECT_URL`, or testing tenant isolation end-to-end).
