export const DOC_STATUSES = ['COMPLIANT', 'SUPPORTED', 'AT_RISK'] as const;
export type DocStatus = (typeof DOC_STATUSES)[number];

export const SUPPLIER_STATUSES = [
  'INFORMAL',
  'PENDING',
  'COMPLIANT',
  'UNRESPONSIVE',
] as const;
export type SupplierStatus = (typeof SUPPLIER_STATUSES)[number];

export const ATTACHMENT_KINDS = [
  'RECEIPT',
  'PAYMENT_PROOF',
  'SUPPLIER_ID',
  'PIN_CERT',
  'CONTRACT',
  'OTHER',
] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

export const SUPPLIER_ATTACHMENT_KINDS = [
  'SUPPLIER_ID',
  'PIN_CERT',
  'CONTRACT',
  'OTHER',
] as const;
export type SupplierAttachmentKind = (typeof SUPPLIER_ATTACHMENT_KINDS)[number];

export const EXPENSE_ATTACHMENT_KINDS = [
  'RECEIPT',
  'PAYMENT_PROOF',
  'OTHER',
] as const;
export type ExpenseAttachmentKind = (typeof EXPENSE_ATTACHMENT_KINDS)[number];

export const PAYMENT_METHODS = ['MPESA_MANUAL', 'BANK', 'CASH'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ['RECORDED', 'VOIDED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const VOUCHER_STATUSES = ['ISSUED', 'ACCEPTED', 'VOIDED'] as const;
export type VoucherStatus = (typeof VOUCHER_STATUSES)[number];

export const AUDIT_ACTOR_TYPES = ['USER', 'SUPPLIER', 'SYSTEM'] as const;
export type AuditActorType = (typeof AUDIT_ACTOR_TYPES)[number];

export const INVITE_STATES = ['ACTIVE', 'EXPIRED', 'REVOKED', 'NONE'] as const;
export type InviteState = (typeof INVITE_STATES)[number];

export type KraVerifyStatus =
  | 'VERIFIED'
  | 'NOT_FOUND'
  | 'AMOUNT_MISMATCH'
  | 'PIN_MISMATCH';

export const EXPENSE_CATEGORIES = [
  'Casual labour',
  'Professional fees',
  'Transport',
  'Materials',
  'Rent',
  'Utilities',
  'Other',
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const DEFAULT_WHT_NOTE = 'Illustrative. Verify with KRA before relying on it.';

export const DEFAULT_WHT_RATES: ReadonlyArray<{
  category: ExpenseCategory;
  rate: string;
  thresholdKes: string;
  note: string;
}> = [
  { category: 'Casual labour', rate: '0.0000', thresholdKes: '0.00', note: DEFAULT_WHT_NOTE },
  { category: 'Professional fees', rate: '0.0500', thresholdKes: '0.00', note: DEFAULT_WHT_NOTE },
  { category: 'Transport', rate: '0.0000', thresholdKes: '0.00', note: DEFAULT_WHT_NOTE },
  { category: 'Materials', rate: '0.0000', thresholdKes: '0.00', note: DEFAULT_WHT_NOTE },
  { category: 'Rent', rate: '0.1000', thresholdKes: '0.00', note: DEFAULT_WHT_NOTE },
  { category: 'Utilities', rate: '0.0000', thresholdKes: '0.00', note: DEFAULT_WHT_NOTE },
  { category: 'Other', rate: '0.0000', thresholdKes: '0.00', note: DEFAULT_WHT_NOTE },
];

export interface DocStatusInput {
  etimsVerifiedAt: Date | string | null | undefined;
  hasPaymentProof: boolean;
  hasVoucher: boolean;
  supplierHasIdentity: boolean;
}

export function computeDocStatus(input: DocStatusInput): DocStatus {
  if (input.etimsVerifiedAt) return 'COMPLIANT';
  if (input.hasPaymentProof && input.hasVoucher && input.supplierHasIdentity) {
    return 'SUPPORTED';
  }
  return 'AT_RISK';
}

export interface PaymentProofCheckInput {
  recordedPayments: ReadonlyArray<{ mpesaReceipt?: string | null }>;
  hasPaymentProofAttachment: boolean;
}

export function hasRecordedPaymentProof(input: PaymentProofCheckInput): boolean {
  if (input.recordedPayments.length === 0) return false;
  if (input.hasPaymentProofAttachment) return true;
  return input.recordedPayments.some((p) => Boolean(p.mpesaReceipt && p.mpesaReceipt.trim().length > 0));
}

export function hasActiveVoucherStatus(
  vouchers: ReadonlyArray<{ status: VoucherStatus }>,
): boolean {
  return vouchers.some((v) => v.status === 'ISSUED' || v.status === 'ACCEPTED');
}

export type AttachmentCounts = Record<AttachmentKind, number>;

export interface AttachmentItem {
  id: string;
  kind: AttachmentKind;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface SupplierListItem {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  kraPin: string | null;
  nationalId: string | null;
  category: string | null;
  status: SupplierStatus;
  etimsReady: boolean;
  hasIdentity: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SupplierDetail extends SupplierListItem {
  notes: string | null;
  consentAt: string | null;
  attachments: AttachmentItem[];
}

export interface SupplierInviteInfo {
  id: string | null;
  state: InviteState;
  expiresAt: string | null;
  openedAt: string | null;
  revokedAt: string | null;
  remindersSent: number;
  createdAt: string | null;
}

export interface CreateInviteResponse {
  invite: SupplierInviteInfo;
  portalUrl: string;
  expiresAt: string;
  smsSent: boolean;
}

export interface SupplierSummary {
  totalSpend: string;
  atRiskAmount: string;
  expenseCount: number;
}

export interface ExpenseSupplierRef {
  id: string;
  name: string;
  status: SupplierStatus;
  hasIdentity: boolean;
}

export interface ExpenseListItem {
  id: string;
  supplierId: string;
  date: string;
  description: string;
  category: string;
  amount: string;
  docStatus: DocStatus;
  etimsInvoiceNo: string | null;
  etimsVerifiedAt: string | null;
  supplier: ExpenseSupplierRef;
  attachmentCounts: AttachmentCounts;
  hasPaymentProof: boolean;
  hasVoucher: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseDetail extends ExpenseListItem {
  attachments: AttachmentItem[];
}

export interface PaymentItem {
  id: string;
  expenseId: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amount: string;
  mpesaReceipt: string | null;
  paidAt: string;
  note: string | null;
  createdById: string;
  createdAt: string;
}

export interface ExpensePaymentsResponse {
  data: PaymentItem[];
  recordedTotal: string;
  remainingBalance: string;
}

export interface WhtRateItem {
  id: string;
  category: string;
  rate: string;
  thresholdKes: string;
  note: string | null;
}

export interface OrgSettings {
  id: string;
  name: string;
  kraPin: string | null;
  corporateTaxRate: string;
}

export interface VoucherPreview {
  grossAmount: string;
  whtRate: string;
  whtAmount: string;
  netPayable: string;
  warnings: string[];
}

export interface VoucherItem {
  id: string;
  expenseId: string;
  number: string;
  status: VoucherStatus;
  grossAmount: string;
  whtRate: string;
  whtAmount: string;
  netPayable: string;
  hasPdf: boolean;
  issuedAt: string;
  acceptedAt: string | null;
  acceptedByName: string | null;
  voidedAt: string | null;
  voidReason: string | null;
}

export interface VoucherListItem extends VoucherItem {
  supplier: { id: string; name: string };
  expense: { id: string; description: string; date: string; category: string };
}

export interface PaginatedResult<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface KraVerifyResult {
  status: KraVerifyStatus;
  checkedAt: string;
}

export interface EtimsLinkResult {
  expense: ExpenseDetail;
  verification: KraVerifyResult;
}

export interface AuditLogItem {
  id: string;
  actorType: AuditActorType;
  actorId: string | null;
  action: string;
  entity: string;
  entityId: string;
  before: unknown;
  after: unknown;
  ip: string | null;
  createdAt: string;
}

export interface PortalVoucherItem {
  id: string;
  number: string;
  status: VoucherStatus;
  grossAmount: string;
  whtRate: string;
  whtAmount: string;
  netPayable: string;
  issuedAt: string;
  acceptedAt: string | null;
  acceptedByName: string | null;
  expenseDescription: string;
  expenseDate: string;
}

export interface PortalExpenseOption {
  id: string;
  description: string;
  date: string;
  amount: string;
  docStatus: DocStatus;
  etimsInvoiceNo: string | null;
  etimsVerifiedAt: string | null;
}

export interface PortalPayload {
  demoMode: boolean;
  organization: {
    name: string;
  };
  supplier: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    kraPin: string | null;
    nationalIdMasked: string | null;
    hasNationalId: boolean;
    etimsReady: boolean;
    consentAt: string | null;
    status: SupplierStatus;
  };
  attachments: AttachmentItem[];
  vouchers: PortalVoucherItem[];
  expenses: PortalExpenseOption[];
  invite: {
    expiresAt: string;
    openedAt: string | null;
  };
}

export interface PortalOtpResponse {
  voucherId: string;
  expiresAt: string;
  devOtp?: string;
}

export interface PortalAcceptVoucherResponse {
  voucher: PortalVoucherItem;
  otpUsedAt: string;
}

export const NOTIFICATION_TYPES = [
  'AT_RISK_STALE',
  'INVITE_UNOPENED',
  'MONTHLY_SUMMARY',
  'SYSTEM',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationItem {
  id: string;
  userId: string | null;
  type: NotificationType;
  title: string;
  body: string;
  linkPath: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface DashboardExposureMetrics {
  total: string;
  compliantValue: string;
  supportedValue: string;
  atRiskValue: string;
  compliantPct: string;
  exposureAtRisk: string;
  exposureDefensible: string;
}

export interface DashboardSummaryDeltas {
  totalPct: string | null;
  compliantPctPoints: string | null;
  exposureAtRiskPct: string | null;
  exposureDefensiblePct: string | null;
}

export interface DashboardSummaryResponse extends DashboardExposureMetrics {
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  corporateTaxRate: string;
  expenseCount: number;
  suppliersNeedingOnboarding: number;
  previous: DashboardExposureMetrics;
  deltas: DashboardSummaryDeltas;
}

export interface DashboardTrendPoint {
  month: string;
  atRiskExposure: string;
  defensibleExposure: string;
  totalSpend: string;
  compliantPct: string;
}

export interface TopRiskSupplierItem {
  supplierId: string;
  name: string;
  atRiskAmount: string;
  totalSpend: string;
  compliantShare: string;
}

export type ActionQueueNextAction =
  | 'Add supplier ID or KRA PIN'
  | 'Record payment'
  | 'Issue voucher'
  | 'Add eTIMS invoice';

export interface ActionQueueItem {
  id: string;
  date: string;
  supplierId: string;
  supplierName: string;
  description: string;
  amount: string;
  ageDays: number;
  nextAction: ActionQueueNextAction;
}

export interface ExposureReportRow {
  date: string;
  supplierName: string;
  supplierKraPin: string;
  category: string;
  description: string;
  amount: string;
  docStatus: DocStatus;
  estimatedExposure: string;
  voucherNumber: string;
  mpesaCodes: string;
  etimsInvoiceNo: string;
}

export interface ExposureReportResponse {
  from: string;
  to: string;
  corporateTaxRate: string;
  rows: ExposureReportRow[];
  totals: {
    amount: string;
    estimatedExposure: string;
    rowCount: number;
  };
}

export interface RunRemindersResult {
  staleNotificationsCreated: number;
  inviteRemindersSent: number;
  suppliersMarkedUnresponsive: number;
}

const kesFormatter = new Intl.NumberFormat('en-KE', {
  style: 'currency',
  currency: 'KES',
});

export function formatKes(value: number | string): string {
  return kesFormatter.format(Number(value));
}

export function formatDate(value: string | Date): string {
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
