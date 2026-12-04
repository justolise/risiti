# Contributions

Project author: **Onunga Elly** (solo full-stack engineer).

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

- **Single source of truth for compliance status (`computeDocStatus`)**: Keeping expense status derivation (`COMPLIANT`, `SUPPORTED`, `AT_RISK`) in one pure helper shared by the API and `prisma/seed.ts` prevented drift between seeded demo data, live mutations, and dashboard exposure calculations.
- **Database migrations and pooling in real environments**: Separating pooled `DATABASE_URL` from `DIRECT_URL` for Prisma migrations, and running Supertest e2e suites directly against PostgreSQL, caught schema-sync issues (like missing tables before running `prisma migrate deploy`) that mocked unit tests would never surface.
- **Accessibility and visual polish**: Running `@axe-core/playwright` across desktop and mobile viewports caught subtle WCAG 2 AA color-contrast failures (`#64748B` muted text on `#F1F5F9` and translucent white text on `#0F766E`) that looked fine at a glance but failed automated contrast ratios.
