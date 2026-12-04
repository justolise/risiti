# Risiti API Reference

Base URL prefix: `/api/v1` (configured via `API_PREFIX`).

## Authentication & Error Format

- **Staff endpoints** require `Authorization: Bearer <jwt>`. The JWT identifies the user; `orgId` and `role` (`OWNER` | `STAFF`) are always re-read from the database on every request.
- **Public portal endpoints** (`/portal/:token/*`) require a valid, unexpired, unrevoked opaque invite token hashed via SHA-256 (`PortalTokenGuard`).
- **Tenant isolation**: accessing any record belonging to another organisation returns `404` (`Not Found`).
- **Uniform error response**:

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Enter a valid Kenyan phone number (e.g. 0712345678 or +254712345678)",
  "requestId": "9c6f89f8-6e1c-43b5-b371-3cb41d0f9b2a"
}
```

Every response includes an `X-Request-Id` header.

---

## Health

| Method | Path | Auth | Role | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Public (`@SkipThrottle`) | Any | Verify API process & PostgreSQL connectivity (`SELECT 1`) |

## Auth

| Method | Path | Auth | Role | Purpose |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register` | Public (5/min) | Any | Create organisation, default WHT rates, and `OWNER` account |
| `POST` | `/api/v1/auth/login` | Public (5/min) | Any | Authenticate with email + password and issue JWT Bearer token |
| `GET` | `/api/v1/auth/me` | Bearer | Any | Return authenticated user profile and organisation summary |

## Suppliers & Invites

| Method | Path | Auth | Role | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/suppliers` | Bearer | Any | Paginated supplier list (`q`, `status`); masks phone and National ID |
| `POST` | `/api/v1/suppliers` | Bearer | Any | Create supplier with normalised `+254` phone and AES-256-GCM encrypted National ID |
| `GET` | `/api/v1/suppliers/:id` | Bearer | Any | Supplier detail including decrypted National ID, consent date, and attachments |
| `PATCH` | `/api/v1/suppliers/:id` | Bearer | Any | Update supplier profile; recomputes expense statuses if PIN or National ID changed |
| `DELETE` | `/api/v1/suppliers/:id` | Bearer | `OWNER` | Soft-delete supplier |
| `GET` | `/api/v1/suppliers/:id/summary` | Bearer | Any | Total spend, at-risk spend, and expense count for supplier |
| `POST` | `/api/v1/suppliers/:id/attachments` | Bearer | Any | Upload supplier document (`SUPPLIER_ID`, `PIN_CERT`, `CONTRACT`, `OTHER`) |
| `POST` | `/api/v1/suppliers/:id/invite` | Bearer | Any | Revoke active invites, generate 14-day portal URL (shown once), optional SMS |
| `POST` | `/api/v1/suppliers/:id/invite/revoke` | Bearer | Any | Revoke active portal invite(s) for supplier |
| `GET` | `/api/v1/suppliers/:id/invite` | Bearer | Any | Return current invite metadata (`state`, `expiresAt`, `openedAt`, `remindersSent`) |

## Expenses, Attachments & eTIMS

| Method | Path | Auth | Role | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/expenses` | Bearer | Any | Paginated expenses list with filters (`q`, `status`, `supplierId`, `category`, `from`, `to`) |
| `POST` | `/api/v1/expenses` | Bearer | Any | Create expense with decimal amount (`string`) and compute `docStatus` |
| `GET` | `/api/v1/expenses/:id` | Bearer | Any | Expense detail with supplier status, attachment counts, and files |
| `PATCH` | `/api/v1/expenses/:id` | Bearer | Any | Update expense and recompute `docStatus` |
| `DELETE` | `/api/v1/expenses/:id` | Bearer | `OWNER` | Soft-delete expense |
| `POST` | `/api/v1/expenses/:id/attachments` | Bearer | Any | Upload expense attachment (`RECEIPT`, `PAYMENT_PROOF`, `OTHER`, max 5 MB) |
| `POST` | `/api/v1/expenses/:id/etims` | Bearer | Any | Verify invoice against KRA adapter, mark `COMPLIANT`, upgrade supplier, and audit |
| `DELETE` | `/api/v1/expenses/:id/etims` | Bearer | `OWNER` | Unlink eTIMS verification, recompute `docStatus`, and audit |
| `GET` | `/api/v1/attachments/:id/url` | Bearer | Any | Stream local attachment or return short-lived signed S3 URL |
| `DELETE` | `/api/v1/attachments/:id` | Bearer | Any | Delete attachment from storage + DB and recompute expense status |

## Payments

| Method | Path | Auth | Role | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/expenses/:id/payments` | Bearer | Any | List payments, recorded total, and remaining balance |
| `POST` | `/api/v1/expenses/:id/payments` | Bearer | Any | Record manual payment (`MPESA_MANUAL`, `BANK`, `CASH`) capped to balance |
| `DELETE` | `/api/v1/payments/:id` | Bearer | `OWNER` | Void payment (`status=VOIDED`) and recompute expense status |

## Vouchers

| Method | Path | Auth | Role | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/expenses/:id/voucher-preview` | Bearer | Any | Preview WHT calculation and warnings before issuing a voucher |
| `POST` | `/api/v1/expenses/:id/voucher` | Bearer | Any | Issue sequential `PV-YYYY-NNNNN` voucher, generate PDF, recompute status |
| `GET` | `/api/v1/vouchers` | Bearer | Any | Paginated vouchers (`status`, `supplierId`, `expenseId`, `from`, `to`) |
| `GET` | `/api/v1/vouchers/:id` | Bearer | Any | Single voucher detail |
| `POST` | `/api/v1/vouchers/:id/regenerate-pdf` | Bearer | Any | Regenerate and store voucher PDF |
| `GET` | `/api/v1/vouchers/:id/pdf` | Bearer | Any | Stream local PDF or return short-lived signed S3 URL |
| `POST` | `/api/v1/vouchers/:id/void` | Bearer | `OWNER` | Void voucher with reason and recompute expense status |

## Tax Settings & Audit Log

| Method | Path | Auth | Role | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/wht-rates` | Bearer | Any | List organisation WHT rates |
| `POST` | `/api/v1/wht-rates` | Bearer | `OWNER` | Add WHT rule for category |
| `PATCH` | `/api/v1/wht-rates/:id` | Bearer | `OWNER` | Update WHT rate/threshold/note (new vouchers only) |
| `DELETE` | `/api/v1/wht-rates/:id` | Bearer | `OWNER` | Delete WHT rule |
| `GET` | `/api/v1/org/settings` | Bearer | Any | Get organisation profile and corporate tax rate |
| `PATCH` | `/api/v1/org/settings` | Bearer | `OWNER` | Update organisation name, KRA PIN, or corporate tax rate |
| `GET` | `/api/v1/audit-logs` | Bearer | `OWNER` | Paginated audit trail (`entity`, `entityId`, `action`) |

## Dashboard & Exposure Reports

| Method | Path | Auth | Role | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/dashboard/summary` | Bearer | Any | Current vs previous period totals, exposure breakdown, deltas, onboarding count |
| `GET` | `/api/v1/dashboard/trend` | Bearer | Any | Monthly trend (`months` 1–12) of estimated at-risk/defensible exposure & spend |
| `GET` | `/api/v1/dashboard/top-risk-suppliers` | Bearer | Any | Top suppliers sorted by at-risk KES amount with `compliantShare` |
| `GET` | `/api/v1/dashboard/action-queue` | Bearer | Any | Oldest `AT_RISK` expenses with computed `nextAction` |
| `GET` | `/api/v1/reports/exposure` | Bearer | Any | Export exposure schedule (`format=json` or UTF-8 BOM `csv` with totals row) |

## Notifications & Scheduled Jobs

| Method | Path | Auth | Role | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/notifications` | Bearer | Any | Paginated notifications scoped to caller (`OWNER` sees org-wide + own; `STAFF` own only) |
| `GET` | `/api/v1/notifications/unread-count` | Bearer | Any | Return `{ count }` of unread notifications for caller |
| `PATCH` | `/api/v1/notifications/:id/read` | Bearer | Any | Mark one notification read (`404` across orgs) |
| `POST` | `/api/v1/notifications/read-all` | Bearer | Any | Mark all visible unread notifications read |
| `POST` | `/api/v1/jobs/run-reminders` | Bearer | `OWNER` | Run stale at-risk & invite reminders for caller's org; `404` unless `DEMO_JOBS_ENABLED=true` or `DEMO_MODE=true` |

## Public Supplier Portal (Throttled 30/min/IP)

| Method | Path | Auth | Role | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/portal/:token` | `PortalTokenGuard` | Supplier | Fetch org name, masked supplier profile, docs, `ISSUED`/`ACCEPTED` vouchers, expenses, `demoMode` |
| `PATCH` | `/api/v1/portal/:token/profile` | `PortalTokenGuard` | Supplier | Confirm/update details, KRA PIN, National ID, eTIMS readiness, consent timestamp |
| `POST` | `/api/v1/portal/:token/documents` | `PortalTokenGuard` | Supplier | Upload `PIN_CERT` or `SUPPLIER_ID` document |
| `POST` | `/api/v1/portal/:token/vouchers/:id/otp` | `PortalTokenGuard` (3/10min) | Supplier | Send 6-digit OTP via SMS (`devOtp` returned only in dev/test console mode or `DEMO_MODE=true`) |
| `POST` | `/api/v1/portal/:token/vouchers/:id/accept` | `PortalTokenGuard` | Supplier | Verify OTP (max 5 attempts), mark voucher `ACCEPTED`, regenerate PDF, recompute expense status |
| `POST` | `/api/v1/portal/:token/etims` | `PortalTokenGuard` | Supplier | Verify & link supplier's eTIMS invoice for one of their expenses |
