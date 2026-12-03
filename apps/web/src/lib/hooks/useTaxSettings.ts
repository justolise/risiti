import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import type { OrgSettings, WhtRateItem } from '../doc-status';

export const taxSettingsKeys = {
  whtRates: ['wht-rates'] as const,
  orgSettings: ['org-settings'] as const,
};

export function useWhtRates() {
  return useQuery({
    queryKey: taxSettingsKeys.whtRates,
    queryFn: () => api<WhtRateItem[]>('/wht-rates'),
  });
}

export function useCreateWhtRate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      category: string;
      rate: string;
      thresholdKes: string;
      note?: string;
    }) =>
      api<WhtRateItem>('/wht-rates', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: taxSettingsKeys.whtRates });
      void qc.invalidateQueries({ queryKey: ['vouchers'] });
    },
  });
}

export function useUpdateWhtRate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: string;
      category?: string;
      rate?: string;
      thresholdKes?: string;
      note?: string | null;
    }) =>
      api<WhtRateItem>(`/wht-rates/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: taxSettingsKeys.whtRates });
      void qc.invalidateQueries({ queryKey: ['vouchers'] });
    },
  });
}

export function useDeleteWhtRate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ deleted: true }>(`/wht-rates/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: taxSettingsKeys.whtRates });
      void qc.invalidateQueries({ queryKey: ['vouchers'] });
    },
  });
}

export function useOrgSettings() {
  return useQuery({
    queryKey: taxSettingsKeys.orgSettings,
    queryFn: () => api<OrgSettings>('/org/settings'),
  });
}

export function useUpdateOrgSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      name?: string;
      kraPin?: string | null;
      corporateTaxRate?: string;
    }) =>
      api<OrgSettings>('/org/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: taxSettingsKeys.orgSettings });
    },
  });
}
