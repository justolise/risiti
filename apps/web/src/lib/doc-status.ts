export {
  ATTACHMENT_KINDS,
  computeDocStatus,
  DEFAULT_WHT_NOTE,
  DOC_STATUSES,
  EXPENSE_ATTACHMENT_KINDS,
  EXPENSE_CATEGORIES,
  hasActiveVoucherStatus,
  hasRecordedPaymentProof,
  KRA_PIN_ERROR_MESSAGE,
  KRA_PIN_REGEX as PIN_RE,
  MPESA_CODE_REGEX,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  SUPPLIER_ATTACHMENT_KINDS,
  SUPPLIER_STATUSES,
  VOUCHER_STATUSES,
  type ActionQueueItem,
  type ActionQueueNextAction,
  type AttachmentCounts,
  type AttachmentItem,
  type AttachmentKind,
  type AuditActorType,
  type AuditLogItem,
  type CreateInviteResponse,
  type DashboardExposureMetrics,
  type DashboardSummaryDeltas,
  type DashboardSummaryResponse,
  type DashboardTrendPoint,
  type DocStatus,
  type DocStatusInput,
  type EtimsLinkResult,
  type ExpenseAttachmentKind,
  type ExpenseCategory,
  type ExpenseDetail,
  type ExpenseListItem,
  type ExpensePaymentsResponse,
  type ExposureReportResponse,
  type ExposureReportRow,
  type InviteState,
  type KraVerifyResult,
  type KraVerifyStatus,
  type NotificationItem,
  type NotificationType,
  type OrgSettings,
  type PaginatedResult,
  type PaymentItem,
  type PaymentMethod,
  type PaymentStatus,
  type PortalAcceptVoucherResponse,
  type PortalExpenseOption,
  type PortalOtpResponse,
  type PortalPayload,
  type PortalVoucherItem,
  type RunRemindersResult,
  type SupplierAttachmentKind,
  type SupplierDetail,
  type SupplierInviteInfo,
  type SupplierListItem,
  type SupplierStatus,
  type SupplierSummary,
  type TopRiskSupplierItem,
  type VoucherItem,
  type VoucherListItem,
  type VoucherPreview,
  type VoucherStatus,
  type WhtRateItem,
} from '@risiti/shared';

import type {
  AttachmentKind,
  DocStatus,
  PaymentMethod,
  SupplierStatus,
  VoucherStatus,
} from '@risiti/shared';

export const SUPPLIER_STATUS_LABELS: Record<SupplierStatus, string> = {
  INFORMAL: 'Informal',
  PENDING: 'Pending eTIMS',
  COMPLIANT: 'eTIMS ready',
  UNRESPONSIVE: 'Unresponsive',
};

export const DOC_STATUS_LABELS: Record<DocStatus, string> = {
  COMPLIANT: 'eTIMS verified',
  SUPPORTED: 'Supported, no eTIMS',
  AT_RISK: 'Needs documents',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  MPESA_MANUAL: 'M-Pesa',
  BANK: 'Bank transfer',
  CASH: 'Cash',
};

export const VOUCHER_STATUS_LABELS: Record<VoucherStatus, string> = {
  ISSUED: 'Issued',
  ACCEPTED: 'Accepted',
  VOIDED: 'Voided',
};

export const ATTACHMENT_KIND_LABELS: Record<AttachmentKind, string> = {
  PAYMENT_PROOF: 'Payment proof',
  RECEIPT: 'Receipt / invoice',
  SUPPLIER_ID: 'National ID',
  PIN_CERT: 'KRA PIN certificate',
  CONTRACT: 'Contract',
  OTHER: 'Other document',
};

export function todayDateInput(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' }).format(new Date());
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
