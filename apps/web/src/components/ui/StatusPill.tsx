import type { DocStatus } from '@risiti/shared';
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';

export type { DocStatus };

const config = {
  COMPLIANT: { label: 'eTIMS verified', Icon: CheckCircle2, cls: 'bg-success-bg text-success inset-ring inset-ring-success/20' },
  SUPPORTED: { label: 'Supported, no eTIMS', Icon: ShieldCheck, cls: 'bg-warning-bg text-warning inset-ring inset-ring-warning/25' },
  AT_RISK: { label: 'Needs documents', Icon: AlertTriangle, cls: 'bg-danger-bg text-danger inset-ring inset-ring-danger/20' },
} as const;

export function StatusPill({ status }: { status: DocStatus }) {
  const { label, Icon, cls } = config[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${cls}`}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {label}
    </span>
  );
}
