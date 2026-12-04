import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, Download, FilePlus2, RefreshCw, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { openVoucherPdf } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { VoucherListItem } from '../../lib/doc-status';
import { formatDate, formatKes } from '../../lib/format';
import {
  useIssueVoucher,
  useRegenerateVoucherPdf,
  useVoidVoucher,
  useVoucherPreview,
  useVouchers,
} from '../../lib/hooks/useVouchers';
import { DisclaimerBanner } from '../ui/Banner';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { TableSkeleton } from '../ui/Skeleton';
import { useToast } from '../ui/Toast';
import { VoucherStatusBadge } from '../ui/VoucherStatusBadge';

const voidSchema = z.object({
  reason: z.string().trim().min(5, 'Enter a reason of at least 5 characters.').max(500),
});

type VoidFormValues = z.infer<typeof voidSchema>;

export function ExpenseVoucherTab({ expenseId }: { expenseId: string }) {
  const { user } = useAuth();
  const toast = useToast();

  const vouchersQuery = useVouchers({ expenseId, pageSize: 25 });
  const allVouchers = vouchersQuery.data?.data ?? [];
  const activeVoucher = allVouchers.find(
    (v) => v.status === 'ISSUED' || v.status === 'ACCEPTED',
  );
  const voidedVouchers = allVouchers.filter((v) => v.status === 'VOIDED');

  const previewQuery = useVoucherPreview(activeVoucher ? undefined : expenseId);
  const issueMutation = useIssueVoucher(expenseId);
  const regeneratePdfMutation = useRegenerateVoucherPdf();
  const voidMutation = useVoidVoucher();

  const [voidTarget, setVoidTarget] = useState<VoucherListItem | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<VoidFormValues>({
    resolver: zodResolver(voidSchema),
    defaultValues: { reason: '' },
  });

  async function handleIssue() {
    try {
      const issued = await issueMutation.mutateAsync();
      toast.success(`Voucher ${issued.number} issued.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not issue voucher.');
    }
  }

  async function handleDownload(voucher: VoucherListItem) {
    try {
      await openVoucherPdf(voucher.id, voucher.number);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not download PDF.');
    }
  }

  async function handleRegenerate(voucher: VoucherListItem) {
    try {
      await regeneratePdfMutation.mutateAsync(voucher.id);
      toast.success('Voucher PDF generated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not generate PDF.');
    }
  }

  async function onSubmitVoid(values: VoidFormValues) {
    if (!voidTarget) return;
    try {
      await voidMutation.mutateAsync({ voucherId: voidTarget.id, reason: values.reason });
      toast.success(`Voucher ${voidTarget.number} voided.`);
      setVoidTarget(null);
      reset();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not void voucher.');
    }
  }

  const formatRatePct = (rate: string) => `${(Number(rate) * 100).toFixed(2)}%`;

  return (
    <div className="space-y-6">
      <DisclaimerBanner />

      {vouchersQuery.isLoading ? (
        <TableSkeleton rows={3} />
      ) : vouchersQuery.isError ? (
        <ErrorBanner
          message={
            vouchersQuery.error instanceof Error
              ? vouchersQuery.error.message
              : 'Could not load voucher.'
          }
          onRetry={() => void vouchersQuery.refetch()}
        />
      ) : activeVoucher ? (
        <section className="space-y-5 rounded-lg border border-border bg-surface p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-xl font-bold text-text">
                  {activeVoucher.number}
                </span>
                <VoucherStatusBadge status={activeVoucher.status} />
              </div>
              <p className="text-sm text-muted">
                Issued on {formatDate(activeVoucher.issuedAt)}
                {activeVoucher.acceptedAt
                  ? ` · Accepted on ${formatDate(activeVoucher.acceptedAt)}`
                  : ' · Not yet accepted'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {activeVoucher.hasPdf ? (
                <Button variant="secondary" onClick={() => void handleDownload(activeVoucher)}>
                  <Download className="size-4" aria-hidden /> Download PDF
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  loading={regeneratePdfMutation.isPending}
                  onClick={() => void handleRegenerate(activeVoucher)}
                >
                  <RefreshCw className="size-4" aria-hidden /> Generate PDF
                </Button>
              )}
              {user?.role === 'OWNER' && (
                <Button
                  variant="danger"
                  onClick={() => {
                    reset({ reason: '' });
                    setVoidTarget(activeVoucher);
                  }}
                >
                  <XCircle className="size-4" aria-hidden /> Void voucher
                </Button>
              )}
            </div>
          </div>

          <dl className="grid gap-4 rounded-lg border border-border bg-surface-2/40 p-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-muted">Gross amount</dt>
              <dd className="money mt-0.5 font-semibold text-text">
                {formatKes(activeVoucher.grossAmount)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">WHT rate</dt>
              <dd className="money mt-0.5 font-semibold text-text">
                {formatRatePct(activeVoucher.whtRate)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">WHT amount</dt>
              <dd className="money mt-0.5 font-semibold text-text">
                {formatKes(activeVoucher.whtAmount)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Net payable</dt>
              <dd className="money mt-0.5 font-semibold text-primary">
                {formatKes(activeVoucher.netPayable)}
              </dd>
            </div>
          </dl>
        </section>
      ) : previewQuery.isLoading ? (
        <TableSkeleton rows={3} />
      ) : previewQuery.isError || !previewQuery.data ? (
        <ErrorBanner
          message={
            previewQuery.error instanceof Error
              ? previewQuery.error.message
              : 'Could not calculate voucher preview.'
          }
          onRetry={() => void previewQuery.refetch()}
        />
      ) : (
        <section className="space-y-5 rounded-lg border border-border bg-surface p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold">Issue payment voucher</h2>
              <p className="text-sm text-muted">
                Withholding tax is calculated from your organisation&apos;s tax settings for this expense category.
              </p>
            </div>
            <Button loading={issueMutation.isPending} onClick={() => void handleIssue()}>
              <FilePlus2 className="size-4" aria-hidden /> Issue voucher
            </Button>
          </div>

          {previewQuery.data.warnings.length > 0 && (
            <div className="space-y-1.5 rounded-lg bg-warning-bg p-3 text-sm text-warning inset-ring inset-ring-warning/25">
              {previewQuery.data.warnings.map((w, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          <dl className="grid gap-4 rounded-lg border border-border bg-surface-2/40 p-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-muted">Gross amount</dt>
              <dd className="money mt-0.5 font-semibold text-text">
                {formatKes(previewQuery.data.grossAmount)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">WHT rate</dt>
              <dd className="money mt-0.5 font-semibold text-text">
                {formatRatePct(previewQuery.data.whtRate)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">WHT amount</dt>
              <dd className="money mt-0.5 font-semibold text-text">
                {formatKes(previewQuery.data.whtAmount)}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Net payable</dt>
              <dd className="money mt-0.5 font-semibold text-primary">
                {formatKes(previewQuery.data.netPayable)}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {voidedVouchers.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-muted uppercase">Voided vouchers</h3>
          <div className="divide-y divide-border rounded-lg border border-border bg-surface">
            {voidedVouchers.map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-medium line-through text-muted">
                      {v.number}
                    </span>
                    <VoucherStatusBadge status={v.status} />
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    Voided {v.voidedAt ? formatDate(v.voidedAt) : ''}
                    {v.voidReason ? ` · Reason: ${v.voidReason}` : ''}
                  </p>
                </div>
                <span className="money text-muted line-through">
                  {formatKes(v.netPayable)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={`Void voucher ${voidTarget?.number ?? ''}`}
        description="Voided vouchers stay in the audit trail and their numbers are never reused. You can issue a new voucher afterwards."
      >
        <form onSubmit={handleSubmit(onSubmitVoid)} className="space-y-4">
          <Input
            label="Reason for voiding"
            required
            placeholder="e.g. Incorrect expense amount entered"
            error={errors.reason?.message}
            {...register('reason')}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setVoidTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={isSubmitting || voidMutation.isPending}>
              Void voucher
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
