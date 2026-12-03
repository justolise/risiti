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
  attachments: AttachmentItem[];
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
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseDetail extends ExpenseListItem {
  attachments: AttachmentItem[];
}

export interface PaginatedResult<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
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
