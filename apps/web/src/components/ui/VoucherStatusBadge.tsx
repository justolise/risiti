import { VOUCHER_STATUS_LABELS, type VoucherStatus } from '../../lib/doc-status';

const styles: Record<VoucherStatus, string> = {
  ISSUED: 'bg-info-bg text-info inset-ring inset-ring-info/20',
  ACCEPTED: 'bg-success-bg text-success inset-ring inset-ring-success/20',
  VOIDED: 'bg-surface-2 text-muted inset-ring inset-ring-border',
};

export function VoucherStatusBadge({ status }: { status: VoucherStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[status]}`}
    >
      {VOUCHER_STATUS_LABELS[status]}
    </span>
  );
}
