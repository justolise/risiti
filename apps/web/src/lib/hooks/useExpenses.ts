import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiUpload } from '../api';
import type {
  AttachmentItem,
  DocStatus,
  EtimsLinkResult,
  ExpenseAttachmentKind,
  ExpenseCategory,
  ExpenseDetail,
  ExpenseListItem,
  PaginatedResult,
} from '../doc-status';
import { supplierKeys } from './useSuppliers';

export interface ExpensesQueryParams {
  q?: string;
  status?: DocStatus | '';
  supplierId?: string;
  category?: ExpenseCategory | '';
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export interface ExpensePayload {
  supplierId: string;
  date: string;
  description: string;
  category: ExpenseCategory;
  amount: string;
  etimsInvoiceNo?: string | null;
}

export const expenseKeys = {
  all: ['expenses'] as const,
  list: (params: ExpensesQueryParams) => [...expenseKeys.all, 'list', params] as const,
  detail: (id: string) => [...expenseKeys.all, 'detail', id] as const,
};

function buildQuery(params: ExpensesQueryParams): string {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.status) qs.set('status', params.status);
  if (params.supplierId) qs.set('supplierId', params.supplierId);
  if (params.category) qs.set('category', params.category);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export function useExpenses(params: ExpensesQueryParams = {}) {
  return useQuery({
    queryKey: expenseKeys.list(params),
    queryFn: () => api<PaginatedResult<ExpenseListItem>>(`/expenses${buildQuery(params)}`),
  });
}

export function useExpense(id: string | undefined) {
  return useQuery({
    queryKey: expenseKeys.detail(id ?? ''),
    queryFn: () => api<ExpenseDetail>(`/expenses/${id}`),
    enabled: Boolean(id),
  });
}

export function useCreateExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ExpensePayload) =>
      api<ExpenseDetail>('/expenses', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: expenseKeys.all });
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}

export function useUpdateExpense(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<ExpensePayload>) =>
      api<ExpenseDetail>(`/expenses/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: expenseKeys.all });
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}

export function useDeleteExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ deleted: true }>(`/expenses/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: expenseKeys.all });
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}

export function useUploadExpenseAttachment(expenseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      file,
      kind,
      onProgress,
    }: {
      file: File;
      kind: ExpenseAttachmentKind;
      onProgress?: (percent: number) => void;
    }) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('kind', kind);
      return apiUpload<AttachmentItem>(`/expenses/${expenseId}/attachments`, formData, onProgress);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: expenseKeys.all });
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}

export function useDeleteAttachment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (attachmentId: string) =>
      api<{ deleted: true }>(`/attachments/${attachmentId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: expenseKeys.all });
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}

export function useVerifyEtims(expenseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (invoiceNo: string) =>
      api<EtimsLinkResult>(`/expenses/${expenseId}/etims`, {
        method: 'POST',
        body: JSON.stringify({ invoiceNo }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: expenseKeys.all });
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}

export function useUnlinkEtims(expenseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api<ExpenseDetail>(`/expenses/${expenseId}/etims`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: expenseKeys.all });
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}
