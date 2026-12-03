import { Check, CheckCircle2, Circle, Copy, ExternalLink, Link2, ShieldOff } from 'lucide-react';
import { useState } from 'react';
import type { CreateInviteResponse, InviteState, SupplierDetail } from '../../lib/doc-status';
import { formatDate } from '../../lib/format';
import {
  useCreateSupplierInvite,
  useRevokeSupplierInvite,
  useSupplierInvite,
  useUpdateSupplier,
} from '../../lib/hooks/useSuppliers';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Skeleton } from '../ui/Skeleton';
import { useToast } from '../ui/Toast';

const INVITE_BADGE: Record<InviteState, { label: string; className: string }> = {
  ACTIVE: {
    label: 'Active link',
    className: 'bg-success-bg text-success inset-ring inset-ring-success/20',
  },
  EXPIRED: {
    label: 'Expired',
    className: 'bg-warning-bg text-warning inset-ring inset-ring-warning/20',
  },
  REVOKED: {
    label: 'Revoked',
    className: 'bg-danger-bg text-danger inset-ring inset-ring-danger/20',
  },
  NONE: {
    label: 'Not invited',
    className: 'bg-surface-2 text-muted inset-ring inset-ring-border',
  },
};

export function SupplierPortalCard({ supplier }: { supplier: SupplierDetail }) {
  const toast = useToast();
  const inviteQuery = useSupplierInvite(supplier.id);
  const createInvite = useCreateSupplierInvite(supplier.id);
  const revokeInvite = useRevokeSupplierInvite(supplier.id);
  const updateSupplier = useUpdateSupplier(supplier.id);

  const [sendSms, setSendSms] = useState(true);
  const [freshInvite, setFreshInvite] = useState<CreateInviteResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const hasIdDoc = supplier.attachments.some(
    (a) => a.kind === 'SUPPLIER_ID' || a.kind === 'PIN_CERT',
  );
  const steps = [
    { label: 'Identity on file', done: supplier.hasIdentity },
    { label: 'ID / PIN uploaded', done: hasIdDoc },
    { label: 'Portal consent', done: Boolean(supplier.consentAt) },
    { label: 'eTIMS ready', done: supplier.etimsReady },
  ];
  const completedCount = steps.filter((s) => s.done).length;
  const progressPct = Math.round((completedCount / steps.length) * 100);

  async function handleCreateInvite() {
    try {
      const result = await createInvite.mutateAsync({ sendSms });
      setFreshInvite(result);
      setCopied(false);
      toast.success(
        result.smsSent
          ? 'Portal link created and SMS queued.'
          : 'Portal link created. Copy and share it below.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create portal link.');
    }
  }

  async function handleRevokeInvite() {
    try {
      await revokeInvite.mutateAsync();
      setFreshInvite(null);
      toast.success('Portal link revoked.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not revoke portal link.');
    }
  }

  async function handleCopyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('Portal link copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error('Copy failed. Select the link text manually.');
    }
  }

  async function handleToggleEtimsReady() {
    const next = !supplier.etimsReady;
    try {
      await updateSupplier.mutateAsync({ etimsReady: next });
      toast.success(next ? 'Marked supplier as eTIMS ready.' : 'Updated eTIMS readiness.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update eTIMS readiness.');
    }
  }

  const invite = inviteQuery.data;
  const badge = invite ? INVITE_BADGE[invite.state] : INVITE_BADGE.NONE;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="rounded-lg border border-border bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Supplier compliance</h2>
            <p className="text-sm text-muted">
              {completedCount} of {steps.length} readiness checks complete
            </p>
          </div>
          <button
            type="button"
            disabled={updateSupplier.isPending}
            onClick={() => void handleToggleEtimsReady()}
            className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              supplier.etimsReady
                ? 'bg-success-bg text-success inset-ring inset-ring-success/20'
                : 'bg-surface-2 text-text inset-ring inset-ring-border hover:bg-surface-2/80'
            }`}
          >
            {supplier.etimsReady ? 'eTIMS ready: Yes' : 'Mark eTIMS ready'}
          </button>
        </div>

        <div
          className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-surface-2"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Supplier compliance progress"
        >
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {steps.map((step) => (
            <li key={step.label} className="flex items-center gap-2 text-sm">
              {step.done ? (
                <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />
              ) : (
                <Circle className="size-4 shrink-0 text-muted" aria-hidden />
              )}
              <span className={step.done ? 'font-medium text-text' : 'text-muted'}>
                {step.label}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-lg border border-border bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Supplier portal</h2>
            <p className="text-sm text-muted">
              Send a private 14-day link so {supplier.name} can confirm details, accept vouchers, or
              link eTIMS invoices.
            </p>
          </div>
          {invite && (
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.className}`}
            >
              {badge.label}
            </span>
          )}
        </div>

        {inviteQuery.isLoading ? (
          <Skeleton className="mt-4 h-16 w-full" />
        ) : inviteQuery.isError ? (
          <div className="mt-4">
            <ErrorBanner
              message="Could not load portal invite status."
              onRetry={() => void inviteQuery.refetch()}
            />
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {invite && invite.state !== 'NONE' && (
              <dl className="grid gap-2 rounded-md bg-surface-2/60 p-3 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-muted">Expires</dt>
                  <dd className="mt-0.5 font-medium text-text">
                    {invite.expiresAt ? formatDate(invite.expiresAt) : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">First opened</dt>
                  <dd className="mt-0.5 font-medium text-text">
                    {invite.openedAt ? formatDate(invite.openedAt) : 'Not opened yet'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">SMS sent</dt>
                  <dd className="mt-0.5 font-medium text-text">{invite.remindersSent}</dd>
                </div>
              </dl>
            )}

            {freshInvite && (
              <div className="rounded-md border border-primary/30 bg-primary-soft/60 p-3 text-sm">
                <p className="font-medium text-text">
                  One-time portal link ready (shown once — save or share now)
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <code className="block min-w-0 flex-1 overflow-x-auto rounded border border-border bg-surface px-2.5 py-1.5 text-xs text-text">
                    {freshInvite.portalUrl}
                  </code>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleCopyUrl(freshInvite.portalUrl)}
                  >
                    {copied ? (
                      <>
                        <Check className="size-3.5 text-success" aria-hidden /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" aria-hidden /> Copy link
                      </>
                    )}
                  </Button>
                  <a
                    href={freshInvite.portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-text hover:bg-surface-2"
                  >
                    Open <ExternalLink className="size-3" aria-hidden />
                  </a>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-text">
                <input
                  type="checkbox"
                  checked={sendSms}
                  onChange={(e) => setSendSms(e.target.checked)}
                  className="size-4 rounded border-border accent-primary"
                />
                Send link via SMS
              </label>

              <div className="flex flex-wrap gap-2">
                {invite?.state === 'ACTIVE' && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={revokeInvite.isPending}
                    onClick={() => void handleRevokeInvite()}
                  >
                    <ShieldOff className="size-4" aria-hidden /> Revoke link
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  loading={createInvite.isPending}
                  onClick={() => void handleCreateInvite()}
                >
                  <Link2 className="size-4" aria-hidden />
                  {invite?.state === 'ACTIVE' ? 'Regenerate link' : 'Create portal link'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
