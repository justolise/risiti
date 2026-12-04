import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { publicApi, publicApiUpload } from '../api';
import type {
  AttachmentItem,
  EtimsLinkResult,
  PortalAcceptVoucherResponse,
  PortalOtpResponse,
  PortalPayload,
} from '../doc-status';

export const portalKeys = {
  detail: (token: string) => ['portal', token] as const,
};

export function usePortal(token: string | undefined) {
  return useQuery({
    queryKey: portalKeys.detail(token ?? ''),
    queryFn: () => publicApi<PortalPayload>(`/portal/${token}`),
    enabled: Boolean(token),
    retry: false,
  });
}

export interface UpdatePortalProfilePayload {
  name?: string;
  email?: string | null;
  kraPin?: string | null;
  nationalId?: string | null;
  etimsReady?: boolean;
  consent?: boolean;
}

export function useUpdatePortalProfile(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdatePortalProfilePayload) =>
      publicApi<PortalPayload>(`/portal/${token}/profile`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: (data) => {
      qc.setQueryData(portalKeys.detail(token), data);
    },
  });
}

export function useUploadPortalDocument(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      file,
      kind,
      onProgress,
    }: {
      file: File;
      kind: 'PIN_CERT' | 'SUPPLIER_ID';
      onProgress?: (percent: number) => void;
    }) => {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('kind', kind);
      return publicApiUpload<AttachmentItem>(`/portal/${token}/documents`, formData, onProgress);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: portalKeys.detail(token) });
    },
  });
}

export function useRequestPortalOtp(token: string) {
  return useMutation({
    mutationFn: (voucherId: string) =>
      publicApi<PortalOtpResponse>(`/portal/${token}/vouchers/${voucherId}/otp`, {
        method: 'POST',
      }),
  });
}

export function useAcceptPortalVoucher(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      voucherId,
      code,
      acceptedByName,
    }: {
      voucherId: string;
      code: string;
      acceptedByName: string;
    }) =>
      publicApi<PortalAcceptVoucherResponse>(`/portal/${token}/vouchers/${voucherId}/accept`, {
        method: 'POST',
        body: JSON.stringify({ code, acceptedByName }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: portalKeys.detail(token) });
    },
  });
}

export function useSubmitPortalEtims(token: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { expenseId: string; invoiceNo: string }) =>
      publicApi<EtimsLinkResult>(`/portal/${token}/etims`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: portalKeys.detail(token) });
    },
  });
}
