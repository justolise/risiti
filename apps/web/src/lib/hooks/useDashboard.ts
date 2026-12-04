import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import type {
  ActionQueueItem,
  DashboardSummaryResponse,
  DashboardTrendPoint,
  TopRiskSupplierItem,
} from '../doc-status';

export const dashboardKeys = {
  all: ['dashboard'] as const,
  summary: (from: string, to: string) => [...dashboardKeys.all, 'summary', from, to] as const,
  trend: (months: number) => [...dashboardKeys.all, 'trend', months] as const,
  topRisk: (from: string, to: string, limit: number) =>
    [...dashboardKeys.all, 'top-risk', from, to, limit] as const,
  actionQueue: (limit: number) => [...dashboardKeys.all, 'action-queue', limit] as const,
};

function rangeQuery(from: string, to: string, extra?: Record<string, string | number>): string {
  const qs = new URLSearchParams();
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      qs.set(k, String(v));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export function useDashboardSummary(from: string, to: string) {
  return useQuery({
    queryKey: dashboardKeys.summary(from, to),
    queryFn: () => api<DashboardSummaryResponse>(`/dashboard/summary${rangeQuery(from, to)}`),
  });
}

export function useDashboardTrend(months = 6) {
  return useQuery({
    queryKey: dashboardKeys.trend(months),
    queryFn: () => api<DashboardTrendPoint[]>(`/dashboard/trend?months=${months}`),
  });
}

export function useTopRiskSuppliers(from: string, to: string, limit = 5) {
  return useQuery({
    queryKey: dashboardKeys.topRisk(from, to, limit),
    queryFn: () =>
      api<TopRiskSupplierItem[]>(
        `/dashboard/top-risk-suppliers${rangeQuery(from, to, { limit })}`,
      ),
  });
}

export function useActionQueue(limit = 10) {
  return useQuery({
    queryKey: dashboardKeys.actionQueue(limit),
    queryFn: () => api<ActionQueueItem[]>(`/dashboard/action-queue?limit=${limit}`),
  });
}
