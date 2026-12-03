export {
  ATTACHMENT_KINDS,
  computeDocStatus,
  DOC_STATUSES,
  EXPENSE_ATTACHMENT_KINDS,
  EXPENSE_CATEGORIES,
  KRA_PIN_ERROR_MESSAGE,
  KRA_PIN_REGEX as PIN_RE,
  SUPPLIER_ATTACHMENT_KINDS,
  SUPPLIER_STATUSES,
  type AttachmentCounts,
  type AttachmentItem,
  type AttachmentKind,
  type DocStatus,
  type DocStatusInput,
  type ExpenseAttachmentKind,
  type ExpenseCategory,
  type ExpenseDetail,
  type ExpenseListItem,
  type PaginatedResult,
  type SupplierAttachmentKind,
  type SupplierDetail,
  type SupplierListItem,
  type SupplierStatus,
  type SupplierSummary,
} from '@risiti/shared';

import type { AttachmentKind, DocStatus, SupplierStatus } from '@risiti/shared';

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
