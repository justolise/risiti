import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import type {
  PaginatedResult,
  VoucherListItem,
  VoucherPreview,
  VoucherStatus,
} from '../doc-status';
import { expenseKeys } from './useExpenses';
import { supplierKeys } from './useSuppliers';

export interface VouchersQueryParams {
  status?: VoucherStatus | '';
  supplierId?: string;
  expenseId?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export const voucherKeys = {
  all: ['vouchers'] as const,
  list: (params: VouchersQueryParams) => [...voucherKeys.all, 'list', params] as const,
  preview: (expenseId: string) => [...voucherKeys.all, 'preview', expenseId] as const,
};

function buildQuery(params: VouchersQueryParams): string {
  const qs = new URLSearchParams();
  if (params.status) qs.set('status', params.status);
  if (params.supplierId) qs.set('supplierId', params.supplierId);
  if (params.expenseId) qs.set('expenseId', params.expenseId);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export function useVouchers(params: VouchersQueryParams = {}, enabled = true) {
  return useQuery({
    queryKey: voucherKeys.list(params),
    queryFn: () => api<PaginatedResult<VoucherListItem>>(`/vouchers${buildQuery(params)}`),
    enabled,
  });
}

export function useVoucherPreview(expenseId: string | undefined) {
  return useQuery({
    queryKey: voucherKeys.preview(expenseId ?? ''),
    queryFn: () => api<VoucherPreview>(`/expenses/${expenseId}/voucher-preview`),
    enabled: Boolean(expenseId),
  });
}

export function useIssueVoucher(expenseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api<VoucherListItem>(`/expenses/${expenseId}/voucher`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: voucherKeys.all });
      void qc.invalidateQueries({ queryKey: expenseKeys.all });
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}

export function useRegenerateVoucherPdf() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (voucherId: string) =>
      api<VoucherListItem>(`/vouchers/${voucherId}/regenerate-pdf`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: voucherKeys.all });
    },
  });
}

export function useVoidVoucher() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ voucherId, reason }: { voucherId: string; reason: string }) =>
      api<VoucherListItem>(`/vouchers/${voucherId}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: voucherKeys.all });
      void qc.invalidateQueries({ queryKey: expenseKeys.all });
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}
