import { useQuery } from '@tanstack/react-query';
import { api, ApiError, handleUnauthorizedStatus, tokenStore } from '../api';
import type { ExposureReportResponse } from '../doc-status';

const API_BASE = import.meta.env.VITE_API_URL;
if (!API_BASE) {
  throw new Error('VITE_API_URL must be configured in .env');
}

export function useExposureReportPreview(from: string, to: string) {
  return useQuery({
    queryKey: ['reports', 'exposure', from, to],
    queryFn: () => api<ExposureReportResponse>(`/reports/exposure?from=${from}&to=${to}&format=json`),
    enabled: Boolean(from && to),
  });
}

export async function downloadExposureCsv(from: string, to: string): Promise<void> {
  const headers = new Headers();
  const token = tokenStore.get();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/reports/exposure?from=${from}&to=${to}&format=csv`, {
      headers,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }

  if (!res.ok) {
    handleUnauthorizedStatus(res.status, '/reports/exposure', true);
    let msg = 'Could not download the exposure report.';
    try {
      const data = (await res.json()) as { message?: string | string[] };
      if (data?.message) {
        msg = Array.isArray(data.message) ? data.message.join('. ') : data.message;
      }
    } catch {
      // ignore non-json body
    }
    throw new ApiError(res.status, msg);
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `risiti-exposure-${from}-${to}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
}
