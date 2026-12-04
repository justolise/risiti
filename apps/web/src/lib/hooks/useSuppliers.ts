import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiUpload } from '../api';
import type {
  AttachmentItem,
  CreateInviteResponse,
  PaginatedResult,
  SupplierAttachmentKind,
  SupplierDetail,
  SupplierInviteInfo,
  SupplierListItem,
  SupplierStatus,
  SupplierSummary,
} from '../doc-status';

export interface SuppliersQueryParams {
  q?: string;
  status?: SupplierStatus | '';
  page?: number;
  pageSize?: number;
}

export interface SupplierPayload {
  name: string;
  phone: string;
  email?: string | null;
  kraPin?: string | null;
  nationalId?: string | null;
  category?: string | null;
  status?: SupplierStatus;
  notes?: string | null;
  etimsReady?: boolean;
}

export const supplierKeys = {
  all: ['suppliers'] as const,
  list: (params: SuppliersQueryParams) => [...supplierKeys.all, 'list', params] as const,
  detail: (id: string) => [...supplierKeys.all, 'detail', id] as const,
  summary: (id: string) => [...supplierKeys.all, 'summary', id] as const,
  invite: (id: string) => [...supplierKeys.all, 'invite', id] as const,
};

function buildQuery(params: SuppliersQueryParams): string {
  const qs = new URLSearchParams();
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.status) qs.set('status', params.status);
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export function useSuppliers(params: SuppliersQueryParams = {}) {
  return useQuery({
    queryKey: supplierKeys.list(params),
    queryFn: () => api<PaginatedResult<SupplierListItem>>(`/suppliers${buildQuery(params)}`),
  });
}

export function useSupplier(id: string | undefined) {
  return useQuery({
    queryKey: supplierKeys.detail(id ?? ''),
    queryFn: () => api<SupplierDetail>(`/suppliers/${id}`),
    enabled: Boolean(id),
  });
}

export function useSupplierSummary(id: string | undefined) {
  return useQuery({
    queryKey: supplierKeys.summary(id ?? ''),
    queryFn: () => api<SupplierSummary>(`/suppliers/${id}/summary`),
    enabled: Boolean(id),
  });
}

export function useCreateSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: SupplierPayload) =>
      api<SupplierDetail>('/suppliers', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}

export function useUpdateSupplier(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Partial<SupplierPayload>) =>
      api<SupplierDetail>(`/suppliers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
      void qc.invalidateQueries({ queryKey: ['expenses'] });
    },
  });
}

export function useDeleteSupplier() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ deleted: true }>(`/suppliers/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}

export function useUploadSupplierAttachment(supplierId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      file,
      kind,
      onProgress,
    }: {
      file: File;
      kind: SupplierAttachmentKind;
      onProgress?: (percent: number) => void;
    }) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('kind', kind);
      return apiUpload<AttachmentItem>(`/suppliers/${supplierId}/attachments`, formData, onProgress);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: supplierKeys.detail(supplierId) });
    },
  });
}

export function useSupplierInvite(supplierId: string | undefined) {
  return useQuery({
    queryKey: supplierKeys.invite(supplierId ?? ''),
    queryFn: () => api<SupplierInviteInfo>(`/suppliers/${supplierId}/invite`),
    enabled: Boolean(supplierId),
  });
}

export function useCreateSupplierInvite(supplierId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (options?: { sendSms?: boolean }) =>
      api<CreateInviteResponse>(`/suppliers/${supplierId}/invite`, {
        method: 'POST',
        body: JSON.stringify({ sendSms: Boolean(options?.sendSms) }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}

export function useRevokeSupplierInvite(supplierId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api<SupplierInviteInfo>(`/suppliers/${supplierId}/invite/revoke`, {
        method: 'POST',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: supplierKeys.all });
    },
  });
}
