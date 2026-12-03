import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import type { AuditLogItem, PaginatedResult } from '../doc-status';

export interface AuditLogsQueryParams {
  entity?: string;
  page?: number;
  pageSize?: number;
}

export const auditKeys = {
  all: ['audit-logs'] as const,
  list: (params: AuditLogsQueryParams) => [...auditKeys.all, 'list', params] as const,
};

export function useAuditLogs(params: AuditLogsQueryParams = {}, enabled = true) {
  const qs = new URLSearchParams();
  if (params.entity?.trim()) qs.set('entity', params.entity.trim());
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  const queryStr = qs.toString();

  return useQuery({
    queryKey: auditKeys.list(params),
    queryFn: () =>
      api<PaginatedResult<AuditLogItem>>(`/audit-logs${queryStr ? `?${queryStr}` : ''}`),
    enabled,
  });
}
