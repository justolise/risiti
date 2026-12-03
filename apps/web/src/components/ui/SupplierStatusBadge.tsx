import type { SupplierStatus } from '../../lib/doc-status';
import { SUPPLIER_STATUS_LABELS } from '../../lib/doc-status';

const styles: Record<SupplierStatus, string> = {
  INFORMAL: 'bg-surface-2 text-muted inset-ring inset-ring-border',
  PENDING: 'bg-warning-bg text-warning inset-ring inset-ring-warning/25',
  COMPLIANT: 'bg-success-bg text-success inset-ring inset-ring-success/20',
  UNRESPONSIVE: 'bg-danger-bg text-danger inset-ring inset-ring-danger/20',
};

export function SupplierStatusBadge({ status }: { status: SupplierStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      {SUPPLIER_STATUS_LABELS[status]}
    </span>
  );
}
