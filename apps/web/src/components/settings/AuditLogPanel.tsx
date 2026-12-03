import { useState } from 'react';
import type { AuditActorType } from '../../lib/doc-status';
import { formatDate } from '../../lib/format';
import { useAuditLogs } from '../../lib/hooks/useAuditLogs';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Select } from '../ui/Select';
import { TableSkeleton } from '../ui/Skeleton';

const ENTITY_OPTIONS = [
  { value: '', label: 'All entities' },
  { value: 'Expense', label: 'Expense' },
  { value: 'Supplier', label: 'Supplier' },
  { value: 'SupplierInvite', label: 'Supplier invite' },
  { value: 'Voucher', label: 'Voucher' },
  { value: 'Attachment', label: 'Attachment' },
  { value: 'Report', label: 'Report' },
];

const ACTION_LABELS: Record<string, string> = {
  REPORT_EXPORTED: 'Exposure report exported',
  REMINDER_SENT: 'Reminder sent',
  SUPPLIER_UNRESPONSIVE: 'Supplier marked unresponsive',
  'supplier_invite.created': 'Portal invite created',
  'supplier_invite.opened': 'Portal link opened',
  'supplier_invite.revoked': 'Portal invite revoked',
  'supplier_portal.profile_updated': 'Supplier confirmed details',
  'supplier_portal.document_uploaded': 'Supplier uploaded document',
  'voucher_otp.requested': 'Voucher OTP requested',
  'voucher_otp.failed': 'Voucher OTP attempt failed',
  'voucher.accepted': 'Voucher accepted',
  'etims.verified': 'eTIMS invoice verified',
  'etims.verification_failed': 'eTIMS check failed',
  'etims.unlinked': 'eTIMS invoice unlinked',
};

function formatActionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

const ACTOR_BADGE: Record<AuditActorType, string> = {
  USER: 'bg-primary-soft text-primary',
  SUPPLIER: 'bg-success-bg text-success',
  SYSTEM: 'bg-surface-2 text-muted',
};

function summariseDetails(after: unknown): string {
  if (!after || typeof after !== 'object') return '—';
  const entries = Object.entries(after as Record<string, unknown>)
    .filter(([, v]) => v !== undefined && v !== null)
    .slice(0, 3)
    .map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
  return entries.length > 0 ? entries.join(' · ') : '—';
}

export function AuditLogPanel() {
  const [entity, setEntity] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const query = useAuditLogs({ entity: entity || undefined, page, pageSize });
  const logs = query.data?.data ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Activity log</h2>
          <p className="text-sm text-muted">
            Tamper-evident record of portal actions, voucher acceptances, and eTIMS links.
          </p>
        </div>
        <div className="w-52">
          <Select
            label="Filter by entity"
            value={entity}
            onChange={(e) => {
              setEntity(e.target.value);
              setPage(1);
            }}
          >
            {ENTITY_OPTIONS.map((opt) => (
              <option key={opt.value || 'all'} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {query.isLoading ? (
        <TableSkeleton rows={5} />
      ) : query.isError ? (
        <ErrorBanner
          message={query.error instanceof Error ? query.error.message : 'Could not load activity.'}
          onRetry={() => void query.refetch()}
        />
      ) : logs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-10 text-center text-sm text-muted">
          No activity events recorded yet.
        </div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-2/60 text-xs font-medium text-muted uppercase">
                  <th scope="col" className="px-4 py-3">When</th>
                  <th scope="col" className="px-4 py-3">Actor</th>
                  <th scope="col" className="px-4 py-3">Action</th>
                  <th scope="col" className="px-4 py-3">Target</th>
                  <th scope="col" className="px-4 py-3">Details</th>
                  <th scope="col" className="px-4 py-3">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 whitespace-nowrap text-muted">
                      {formatDate(row.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${ACTOR_BADGE[row.actorType]}`}
                      >
                        {row.actorType}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-text">
                      {formatActionLabel(row.action)}
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {row.entity} <span className="font-mono text-xs">#{row.entityId.slice(0, 8)}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted">{summariseDetails(row.after)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">{row.ip ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-sm text-muted">
            <span>
              Page {page} of {totalPages} ({total} events)
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
