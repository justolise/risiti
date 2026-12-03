import { CheckCircle2, Link2, Unlink } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ExpenseDetail } from '../../lib/doc-status';
import { formatDate } from '../../lib/format';
import { useUnlinkEtims, useVerifyEtims } from '../../lib/hooks/useExpenses';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { useToast } from '../ui/Toast';

export function EtimsVerificationCard({
  expense,
  isOwner,
}: {
  expense: ExpenseDetail;
  isOwner: boolean;
}) {
  const toast = useToast();
  const verifyMutation = useVerifyEtims(expense.id);
  const unlinkMutation = useUnlinkEtims(expense.id);

  const [invoiceNo, setInvoiceNo] = useState(expense.etimsInvoiceNo ?? '');
  const [confirmUnlinkOpen, setConfirmUnlinkOpen] = useState(false);

  useEffect(() => {
    setInvoiceNo(expense.etimsInvoiceNo ?? '');
  }, [expense.etimsInvoiceNo]);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    if (!invoiceNo.trim()) {
      toast.error('Enter an eTIMS invoice number first.');
      return;
    }
    try {
      await verifyMutation.mutateAsync(invoiceNo.trim());
      toast.success('eTIMS invoice verified. Expense is now compliant.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Verification failed.');
    }
  }

  async function handleUnlink() {
    try {
      await unlinkMutation.mutateAsync();
      setConfirmUnlinkOpen(false);
      toast.success('eTIMS invoice unlinked.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not unlink invoice.');
    }
  }

  return (
    <section className="rounded-lg border border-border bg-surface p-5 shadow-sm">
      <h2 className="text-lg font-semibold">eTIMS invoice verification</h2>

      {expense.etimsVerifiedAt && expense.etimsInvoiceNo ? (
        <div className="mt-3 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-md bg-success-bg p-4 text-sm text-success inset-ring inset-ring-success/20">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden />
              <div>
                <p className="font-semibold">
                  Verified invoice: <span className="font-mono">{expense.etimsInvoiceNo}</span>
                </p>
                <p className="mt-0.5 text-xs opacity-90">
                  Checked on {formatDate(expense.etimsVerifiedAt)}
                </p>
              </div>
            </div>

            {isOwner && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setConfirmUnlinkOpen(true)}
              >
                <Unlink className="size-3.5" aria-hidden /> Unlink
              </Button>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={handleVerify} className="mt-3 space-y-3">
          <p className="text-sm text-muted">
            Verify an eTIMS tax invoice against the supplier&apos;s KRA PIN to mark this expense
            compliant.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Input
                label="eTIMS invoice number"
                placeholder="e.g. INV-2026-015"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                hint="Mock rule: numbers ending in 0 return Not found; 9 returns Amount mismatch."
              />
            </div>
            <Button type="submit" loading={verifyMutation.isPending}>
              <Link2 className="size-4" aria-hidden /> Verify & link
            </Button>
          </div>
          {verifyMutation.error && (
            <p
              role="alert"
              className="rounded-md bg-danger-bg p-3 text-sm text-danger inset-ring inset-ring-danger/20"
            >
              {verifyMutation.error instanceof Error
                ? verifyMutation.error.message
                : 'Verification failed.'}
            </p>
          )}
        </form>
      )}

      <Modal
        open={confirmUnlinkOpen}
        onClose={() => setConfirmUnlinkOpen(false)}
        title="Unlink eTIMS invoice"
        description="Unlinking this eTIMS invoice removes compliant status and recalculates the expense from its voucher, payment proof, and supplier identity."
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmUnlinkOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={unlinkMutation.isPending}
            onClick={() => void handleUnlink()}
          >
            Unlink invoice
          </Button>
        </div>
      </Modal>
    </section>
  );
}
