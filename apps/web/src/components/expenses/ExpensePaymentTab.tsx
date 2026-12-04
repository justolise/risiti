import { zodResolver } from '@hookform/resolvers/zod';
import { Banknote, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useAuth } from '../../lib/auth';
import {
  MPESA_CODE_REGEX,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  todayDateInput,
  type PaymentItem,
  type PaymentMethod,
} from '../../lib/doc-status';
import { formatDate, formatKes } from '../../lib/format';
import { useUploadExpenseAttachment } from '../../lib/hooks/useExpenses';
import {
  useCreatePayment,
  useExpensePayments,
  useVoidPayment,
} from '../../lib/hooks/usePayments';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { ErrorBanner } from '../ui/ErrorBanner';
import { FileDropzone, type StagedAttachment } from '../ui/FileDropzone';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { MoneyInput } from '../ui/MoneyInput';
import { Select } from '../ui/Select';
import { TableSkeleton } from '../ui/Skeleton';
import { useToast } from '../ui/Toast';

const AMOUNT_RE = /^\d+(?:\.\d{1,2})?$/;

const paymentSchema = z
  .object({
    method: z.enum(PAYMENT_METHODS),
    amount: z
      .string()
      .trim()
      .refine(
        (val) => AMOUNT_RE.test(val) && Number(val) > 0 && Number(val) <= 99_999_999.99,
        'Enter a valid positive amount (up to 2 decimal places).',
      ),
    mpesaReceipt: z.string().trim().toUpperCase(),
    paidAt: z
      .string()
      .min(1, 'Select a payment date.')
      .refine((val) => val <= todayDateInput(), 'Payment date cannot be in the future.'),
    note: z.string().trim().max(500),
  })
  .superRefine((data, ctx) => {
    if (data.method === 'MPESA_MANUAL') {
      if (!MPESA_CODE_REGEX.test(data.mpesaReceipt)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['mpesaReceipt'],
          message: 'M-Pesa code must be 10 letters and digits (e.g. SJK48A9B2C).',
        });
      }
    } else if (data.mpesaReceipt && !MPESA_CODE_REGEX.test(data.mpesaReceipt)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mpesaReceipt'],
        message: 'M-Pesa code must be 10 letters and digits.',
      });
    }
  });

type PaymentFormValues = z.infer<typeof paymentSchema>;

export function ExpensePaymentTab({
  expenseId,
  expenseAmount,
}: {
  expenseId: string;
  expenseAmount: string;
}) {
  const { user } = useAuth();
  const toast = useToast();

  const paymentsQuery = useExpensePayments(expenseId);
  const createMutation = useCreatePayment(expenseId);
  const voidMutation = useVoidPayment(expenseId);
  const uploadAttachmentMutation = useUploadExpenseAttachment(expenseId);

  const [recordOpen, setRecordOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<PaymentItem | null>(null);
  const [stagedProofs, setStagedProofs] = useState<StagedAttachment[]>([]);
  const [uploadingProof, setUploadingProof] = useState(false);

  const remainingBalance = paymentsQuery.data?.remainingBalance ?? expenseAmount;
  const recordedTotal = paymentsQuery.data?.recordedTotal ?? '0.00';
  const payments = paymentsQuery.data?.data ?? [];
  const hasRemaining = Number(remainingBalance) > 0;

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      method: 'MPESA_MANUAL',
      amount: remainingBalance,
      mpesaReceipt: '',
      paidAt: todayDateInput(),
      note: '',
    },
  });

  useEffect(() => {
    if (recordOpen) {
      reset({
        method: 'MPESA_MANUAL',
        amount: remainingBalance,
        mpesaReceipt: '',
        paidAt: todayDateInput(),
        note: '',
      });
      setStagedProofs([]);
    }
  }, [recordOpen, remainingBalance, reset]);

  const method = watch('method');

  async function onSubmit(values: PaymentFormValues) {
    try {
      await createMutation.mutateAsync({
        method: values.method as PaymentMethod,
        amount: values.amount,
        paidAt: values.paidAt,
        mpesaReceipt: values.mpesaReceipt || undefined,
        note: values.note || undefined,
      });

      if (stagedProofs.length > 0) {
        setUploadingProof(true);
        for (const item of stagedProofs) {
          await uploadAttachmentMutation.mutateAsync({
            file: item.file,
            kind: 'PAYMENT_PROOF',
          });
        }
      }

      toast.success('Payment recorded.');
      setRecordOpen(false);
    } catch {
      // handled by mutation error display
    } finally {
      setUploadingProof(false);
    }
  }

  async function handleVoidPayment() {
    if (!voidTarget) return;
    try {
      await voidMutation.mutateAsync(voidTarget.id);
      toast.success('Payment voided.');
      setVoidTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not void payment.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
          <p className="text-xs font-medium text-muted uppercase">Expense total</p>
          <p className="money mt-1 text-xl font-bold text-text">{formatKes(expenseAmount)}</p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
          <p className="text-xs font-medium text-muted uppercase">Recorded paid</p>
          <p className="money mt-1 text-xl font-bold text-text">{formatKes(recordedTotal)}</p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
          <p className="text-xs font-medium text-muted uppercase">Remaining balance</p>
          <p className="money mt-1 text-xl font-bold text-primary">
            {formatKes(remainingBalance)}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Payments</h2>
          <p className="text-sm text-muted">
            Record how the supplier was paid. M-Pesa confirmation codes count as payment proof.
          </p>
        </div>
        <Button disabled={!hasRemaining} onClick={() => setRecordOpen(true)}>
          <Plus className="size-4" aria-hidden /> Record payment
        </Button>
      </div>

      {paymentsQuery.isLoading ? (
        <TableSkeleton rows={3} />
      ) : paymentsQuery.isError ? (
        <ErrorBanner
          message={
            paymentsQuery.error instanceof Error
              ? paymentsQuery.error.message
              : 'Could not load payments.'
          }
          onRetry={() => void paymentsQuery.refetch()}
        />
      ) : payments.length === 0 ? (
        <EmptyState
          Icon={Banknote}
          title="No payments recorded yet"
          description="Record an M-Pesa, bank transfer, or cash payment to link payment proof to this expense."
          action={
            <Button onClick={() => setRecordOpen(true)}>
              <Plus className="size-4" aria-hidden /> Record payment
            </Button>
          }
        />
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border bg-surface">
          {payments.map((p) => {
            const voided = p.status === 'VOIDED';
            return (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`font-medium ${voided ? 'line-through text-muted' : 'text-text'}`}>
                      {PAYMENT_METHOD_LABELS[p.method]}
                    </span>
                    {p.mpesaReceipt && (
                      <span
                        className={`rounded-sm bg-surface-2 px-1.5 py-0.5 font-mono text-xs ${
                          voided ? 'line-through text-muted' : 'text-text'
                        }`}
                      >
                        {p.mpesaReceipt}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                        voided
                          ? 'bg-surface-2 text-muted inset-ring inset-ring-border'
                          : 'bg-success-bg text-success inset-ring inset-ring-success/20'
                      }`}
                    >
                      {voided ? 'Voided' : 'Recorded'}
                    </span>
                  </div>
                  <p className="text-xs text-muted">
                    Paid {formatDate(p.paidAt)}
                    {p.note ? ` · ${p.note}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`money font-semibold ${
                      voided ? 'line-through text-muted' : 'text-text'
                    }`}
                  >
                    {formatKes(p.amount)}
                  </span>
                  {user?.role === 'OWNER' && !voided && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label="Void payment"
                      onClick={() => setVoidTarget(p)}
                    >
                      <Trash2 className="size-4 text-danger" aria-hidden />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        title="Record payment"
        description="Log a manual payment made to the supplier."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Method" error={errors.method?.message} {...register('method')}>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </Select>
            <MoneyInput
              label="Amount"
              required
              error={errors.amount?.message}
              {...register('amount')}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label={
                method === 'MPESA_MANUAL'
                  ? 'M-Pesa confirmation code'
                  : 'M-Pesa confirmation code (optional)'
              }
              required={method === 'MPESA_MANUAL'}
              placeholder="SJK48A9B2C"
              maxLength={10}
              className="font-mono uppercase"
              hint="10 letters and digits."
              error={errors.mpesaReceipt?.message}
              {...register('mpesaReceipt', {
                onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
                  setValue('mpesaReceipt', e.target.value.toUpperCase(), {
                    shouldValidate: true,
                  });
                },
              })}
            />
            <Input
              label="Payment date"
              type="date"
              max={todayDateInput()}
              required
              error={errors.paidAt?.message}
              {...register('paidAt')}
            />
          </div>

          <Input
            label="Note (optional)"
            placeholder="e.g. Paid via business till"
            error={errors.note?.message}
            {...register('note')}
          />

          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-sm font-medium text-text">Payment proof attachment (optional)</p>
            <FileDropzone
              allowedKinds={['PAYMENT_PROOF']}
              defaultKind="PAYMENT_PROOF"
              stagedFiles={stagedProofs}
              onStageAdd={(file, kind) =>
                setStagedProofs((prev) => [
                  ...prev,
                  { id: `${Date.now()}-${Math.random()}`, file, kind },
                ])
              }
              onStageRemove={(stagedId) =>
                setStagedProofs((prev) => prev.filter((item) => item.id !== stagedId))
              }
            />
          </div>

          {createMutation.error && (
            <p role="alert" className="rounded-md bg-danger-bg p-3 text-sm text-danger inset-ring inset-ring-danger/20">
              {createMutation.error.message}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setRecordOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isSubmitting || createMutation.isPending || uploadingProof}
            >
              Save payment
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title="Void payment"
        description={
          voidTarget
            ? `Void this ${PAYMENT_METHOD_LABELS[voidTarget.method]} payment of ${formatKes(voidTarget.amount)}? It will remain in the audit log as voided.`
            : undefined
        }
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setVoidTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={voidMutation.isPending}
            onClick={() => void handleVoidPayment()}
          >
            Void payment
          </Button>
        </div>
      </Modal>
    </div>
  );
}
