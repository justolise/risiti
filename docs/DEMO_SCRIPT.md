# Risiti Live Demo Script (6–7 Minutes)

> Remember: open and wake the deployed API + web URL **5 minutes before the demo** (or ensure local Docker + `pnpm dev` are warm), with `DEMO_MODE=true` enabled **only** for the live demo deployment.

## Run-of-Show

- **0:00 — The Problem & Core Compliance Rule (30 s)**
  - Explain Kenyan KRA eTIMS expense disallowance: businesses lose 30% corporate tax deductions on cash/M-Pesa spend paid to informal tradespeople who cannot issue eTIMS tax invoices.
  - Explain Risiti's 3-tier rule: `COMPLIANT` (verified eTIMS), `SUPPORTED` (no eTIMS yet, but payment proof + payment voucher + supplier identity), or `AT_RISK` (missing records).

- **0:30 — Tax Exposure Dashboard (45 s)**
  - Show `/dashboard` with seeded `Demo Events Ltd` data: four KPI cards (note `"estimated"` labels on exposure), 6-month trend area chart + status donut, toggle `"View as table"`, and bottom `DisclaimerBanner`.
  - Switch date preset (`Last 3 months` vs `This month`) and click an item in the **Action queue**.

- **1:15 — Add an Informal Expense & Checklist (60 s)**
  - Create a new expense for an informal supplier without KRA PIN (`Mwangi Boda Deliveries`), attach or skip receipt, save, and highlight the live right-hand checklist showing `AT_RISK`.

- **2:15 — Mobile Supplier Portal & OTP Voucher Acceptance (90 s)**
  - Open an eligible supplier's detail page (`/suppliers/:id`), generate a **Supplier portal** link, copy it, and open `/portal/:token` in a 390px mobile DevTools viewport.
  - Point out the `"Demo mode: no real SMS or KRA calls are made"` banner, complete Step 1 consent + Step 2 details + Step 3 ID upload, then open Step 4 vouchers, request the 6-digit SMS code (read `devOtp` from the demo banner), and accept the voucher.

- **3:45 — Record Payment, Issue Voucher & PDF (60 s)**
  - Back on the expense detail page, record a manual M-Pesa payment (`MPESA_MANUAL` with 10-char code), switch to **Voucher**, preview configurable WHT deduction (`5%` Professional fees or `10%` Rent), issue sequential voucher (`PV-YYYY-NNNNN`), open the generated PDF, and highlight that `docStatus` moved from `AT_RISK` to `SUPPORTED`.

- **4:45 — Link eTIMS Invoice & Watch Status Turn Compliant (45 s)**
  - Verify an eTIMS invoice ending in `0` (`NOT_FOUND` -> plain 422 message), then verify an invoice ending in `5` (`INV-2026-015`).
  - Expense turns `COMPLIANT`, supplier upgrades to `COMPLIANT`, and returning to `/dashboard` shows estimated exposure drop cleanly.

- **5:30 — Automated Notifications & Excel-Safe CSV Export (30 s)**
  - Open the **Notifications bell** (`Mark all read` or click an unread item deep-linking to `/expenses?status=AT_RISK`).
  - Visit `/reports`, download the UTF-8 BOM CSV exposure report, and show the totals row and clean formatting.

- **6:00 — Architecture, Security & Automated Tests (45 s)**
  - Summarise multi-tenant `orgId` enforcement (`req.user.orgId`, foreign IDs return `404`), encrypted National IDs, SHA-256 portal tokens, decimal-exact arithmetic (`decimal.js`), and the 35 unit/service test suites + 4 real PostgreSQL supertest e2e suites.

- **6:45 — Limitations & Next Steps (15 s)**
  - Close with current boundaries (mock KRA/SMS adapters, manual payments, estimates not legal advice) and roadmap toward live KRA GavaConnect & automated M-Pesa B2C reconciliation.

---

## Q&A Cheat Sheet

1. **Why didn't you integrate live KRA eTIMS yet?**
   Live GavaConnect / VSCU taxpayer credentials require business registration and sandbox certification. Risiti isolates KRA behind the `KraAdapter` interface so switching from `MockKraAdapter` to a live implementation requires zero controller or frontend changes.
2. **How is tenant isolation enforced so one business cannot see another's records?**
   `orgId` comes strictly from the verified JWT user (`JwtStrategy` re-reads `User` from PostgreSQL on every request), never from request params or bodies. Every Prisma query scopes by `orgId` and foreign records return `404` instead of `403` to avoid existence leaks. Verified by `tenant-isolation.e2e-spec.ts`.
3. **Why are WHT rates configurable instead of hardcoded?**
   Kenyan withholding tax rates, thresholds, and exemptions change with Finance Acts and supplier categories. Storing `WhtRate` rows per organisation lets owners update rates without code deployments while already-issued vouchers preserve immutable decimal snapshots.
4. **How do you prevent floating-point rounding bugs on money and tax calculations?**
   All currency math uses `decimal.js` on the backend (`ROUND_HALF_UP` to 2 decimal places), PostgreSQL `Decimal(14,2)` / `Decimal(5,4)` columns, and JSON strings over HTTP.
5. **What happens if a voucher is voided after issue?**
   Only an `OWNER` can void a voucher (with a mandatory reason), preserving the audit record and sequential number. `recomputeExpenseStatus` immediately recalculates the expense (often reverting `SUPPORTED` back to `AT_RISK`), and staff can issue a replacement voucher with the next number.
6. **How are passwordless supplier portal links secured?**
   Each link uses 256 bits of CSPRNG entropy (`node:crypto`), is stored only as a SHA-256 hash (`tokenHash`), expires in 14 days, can be revoked immediately, is throttled at `30 req/min/IP`, and returns identical generic `404` responses when invalid, expired, or revoked.
7. **Why require a 6-digit OTP when accepting a voucher?**
   Possession of a forwarded link alone should not let someone sign an official payment voucher. Re-verifying a short-lived 6-digit OTP sent to the supplier's phone (capped at 5 wrong attempts and 3 requests per 10 minutes) confirms payee control before stamping `ACCEPTED`, IP, and regenerating the PDF.
8. **How would this scale beyond a single NestJS instance?**
   Stateless JWT auth, S3-compatible object storage, PostgreSQL transactions for voucher counters, and `dedupeKey` unique indexes for reminders are already multi-instance safe. To scale cron jobs without duplicate execution, you would move scheduled triggers to a single worker or distributed lock (`pg_advisory_lock` / external cron).
9. **What would you build next?**
   A live KRA eTIMS / TIMS adapter, M-Pesa Daraja webhook reconciliation, batch voucher approval, and accountant multi-org read-only access.
10. **What would you do differently next time?**
    Move Playwright browser setup + live Postgres seeding earlier into CI from Day 1 so visual regression screenshots run continuously alongside backend e2e suites.

---

## Network / Live Host Fallback Plan

1. **Before the session**: Record a continuous 6-minute 1080p backup video walking through the local stack (`docker compose up -d` + `pnpm dev` with `DEMO_MODE=true` and `pnpm seed:demo`).
2. **If deployed Render/Vercel host lags or fails**: Switch immediately to the pre-started local `http://localhost:5173` stack running in another tab.
3. **If local runtime fails**: Play the recorded MP4 walkthrough and walk live through the test suites (`pnpm test` / `pnpm --filter risiti-api test:e2e`) and code architecture.
