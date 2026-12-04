# Risiti Manual Regression Checklist

Use this checklist before tagging a release or presenting the live demo.

## 1. Auth & Session

1. [ ] Register a new business (`POST /auth/register`) -> creates `Organization`, default `WhtRate` rows, and logs user in as `OWNER` on `/dashboard`.
2. [ ] Log out from the top bar -> clears JWT and redirects to `/login`.
3. [ ] Log in as `owner@demo.risiti.local` / `Demo#12345` -> loads dashboard metrics cleanly.
4. [ ] Corrupt/expire the token in `localStorage` (`risiti.token`) and trigger any API action -> clears token, shows toast `"Your session has ended. Log in again."`, and redirects to `/login`.

## 2. Suppliers

1. [ ] Add supplier with Kenyan local phone `0712345678` -> normalised to `+254712345678` on detail page; phone and National ID are masked in `/suppliers` table.
2. [ ] Attempt to add a second supplier in the same org with `+254712345678` -> blocked with `409` error message.
3. [ ] Edit supplier to add a valid KRA PIN -> expenses belonging to that supplier automatically recalculate `docStatus`.
4. [ ] Delete supplier as `OWNER` -> soft-deleted and removed from active list; `STAFF` does not see Delete button (`403` on API).

## 3. Expenses & Attachments

1. [ ] Create an expense with future date -> blocked by validation; valid today/past date saves as `AT_RISK` (or `SUPPORTED` / `COMPLIANT`).
2. [ ] Upload valid PDF/JPG/PNG (`<= 5 MB`) attachment and download/view via signed URL or authenticated stream; uploading oversized or disguised binary file fails cleanly (`400`).
3. [ ] Edit expense amount/category and delete an attachment -> `docStatus` updates live on the right-hand checklist.
4. [ ] Soft-delete expense as `OWNER` -> removed from list and dashboard totals update.

## 4. Payments

1. [ ] Record an `MPESA_MANUAL` payment with unique 10-character code (e.g. `QK12AB34CD`) -> remaining balance decreases and status checklist updates Payment proof.
2. [ ] Attempt an over-payment exceeding remaining balance -> blocked (`400`).
3. [ ] Attempt to reuse the same M-Pesa code on another expense -> blocked (`409`).
4. [ ] Void payment as `OWNER` -> balance restores and `docStatus` recalculates; `STAFF` gets `403`.

## 5. Vouchers & WHT Rates

1. [ ] Issue voucher on an expense with WHT category (`Professional fees` 5% or `Rent` 10%) -> generates unique `PV-YYYY-NNNNN` number, snapshots WHT/net payable, stores server-side PDF, and moves eligible expense to `SUPPORTED`.
2. [ ] Open voucher PDF -> displays org, supplier, invoice/payment summary, WHT breakdown, and `"Not yet accepted"`.
3. [ ] Void voucher as `OWNER` with reason -> status becomes `VOIDED` and expense recalculates (`AT_RISK` if no other active voucher); reissue generates next sequential number.
4. [ ] Change WHT rate in `/settings` as `OWNER` -> existing issued vouchers keep their original snapshot amounts; newly issued vouchers use the updated rate.

## 6. Supplier Invites & Public Portal (Mobile 390px Viewport)

1. [ ] Create invite on `/suppliers/:id` -> one-time link shown with Copy button, invite badge `ACTIVE`, supplier status moves `INFORMAL -> PENDING`.
2. [ ] Revoke invite -> opening old link returns generic `"This link is not valid or has expired."` (`404`). Same identical 404 for tampered or expired links.
3. [ ] Open active `/portal/:token` on a 390px phone viewport -> `Demo mode` banner visible when `DEMO_MODE=true`; Step 1 consent stamps `consentAt`; Step 2 saves profile/KRA PIN; Step 3 uploads ID/PIN certificate.
4. [ ] Step 4 OTP test: enter wrong 6-digit OTP -> increments attempts and blocks at 5 failed attempts; request new OTP (or enter expired check) and submit valid `devOtp` + full name -> voucher marks `ACCEPTED` and regenerated PDF shows `"Accepted by <name> on <date>"`.

## 7. eTIMS Verification

1. [ ] Verify invoice ending in `0` (e.g. `INV-2026-010`) -> returns `422` "not found" without saving.
2. [ ] Verify invoice ending in `9` (e.g. `INV-2026-019`) -> returns `422` "amount mismatch" without saving.
3. [ ] Attempt to link the same verified invoice number to a second expense of the same supplier -> returns `409` duplicate error.
4. [ ] Verify valid invoice ending in `5` (e.g. `INV-2026-015`) -> expense turns `COMPLIANT`, supplier upgrades to `COMPLIANT` / `etimsReady=true`, audit log records `etims.verified`. Unlinking as `OWNER` reverts status cleanly.

## 8. Dashboard, CSV Report, Notifications & Reminders

1. [ ] Switch dashboard date presets (`This month`, `Last month`, `Last 3 months`, `Custom`) -> URL updates, KPIs/donut/top-risk suppliers match expense list totals; `"View as table"` toggles accessible tables for both charts.
2. [ ] Download CSV on `/reports` -> file `risiti-exposure-{from}-{to}.csv` opens cleanly in Excel with Kenyan headers, totals row at bottom, and leading `=`/`+`/`-`/`@` descriptions prefixed with `'`.
3. [ ] Trigger `POST /api/v1/jobs/run-reminders` twice (when `DEMO_MODE=true` or `DEMO_JOBS_ENABLED=true`) -> creates notifications once only (`dedupeKey`), bell badge updates, clicking a notification marks read and navigates to target page.

## 9. Role Checks & Tenant Isolation

1. [ ] Log in as `staff@demo.risiti.local` -> verify `403` on delete supplier/expense, void payment/voucher, WHT/org settings edits, eTIMS unlink, `/audit-logs`, and `/jobs/run-reminders`.
2. [ ] Register a second organisation Org B -> verify `404` when requesting/updating/deleting any Org A supplier, expense, payment, voucher, attachment, or notification, and empty Org B list results.

## 10. Accessibility, Automated Suites & Live Deployment

1. [x] Run `pnpm typecheck`, `pnpm --filter risiti-api test` (35 suites / 137 tests), and `pnpm --filter risiti-api test:e2e` (4 suites against PostgreSQL 18) -> all pass in CI (`main`).
2. [x] Run `pnpm --filter risiti-client test:a11y` against running local stack -> 0 Axe serious/critical violations across desktop (`1280x800`) and mobile (`390x844`) viewports, and screenshots saved under `docs/screenshots/`.
3. [ ] Verify live production deployment (`https://risiti-eight.vercel.app` and `https://risiti-api.onrender.com/api/v1`):
   - `API_URL=https://risiti-api.onrender.com/api/v1 WEB_URL=https://risiti-eight.vercel.app ./scripts/smoke.sh` returns `200` on `/api/v1/health` and web SPA routes.
   - Upload and download an expense attachment or voucher PDF in production -> Supabase private bucket `risiti-attachments` (`S3_FORCE_PATH_STYLE=true`) returns a working signed URL.
