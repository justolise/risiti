import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, CheckCircle2, Circle, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { EtimsVerificationCard } from '../components/expenses/EtimsVerificationCard';
import { ExpensePaymentTab } from '../components/expenses/ExpensePaymentTab';
import { ExpenseVoucherTab } from '../components/expenses/ExpenseVoucherTab';
import { Button } from '../components/ui/Button';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { FileDropzone, type StagedAttachment } from '../components/ui/FileDropzone';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { MoneyInput } from '../components/ui/MoneyInput';
import { Select } from '../components/ui/Select';
import { Skeleton, TableSkeleton } from '../components/ui/Skeleton';
import { StatusPill } from '../components/ui/StatusPill';
import {
  SupplierCombobox,
  type SelectedSupplierInfo,
} from '../components/ui/SupplierCombobox';
import { useToast } from '../components/ui/Toast';
import { apiUpload } from '../lib/api';
import { useAuth } from '../lib/auth';
import {
  computeDocStatus,
  EXPENSE_ATTACHMENT_KINDS,
  EXPENSE_CATEGORIES,
  todayDateInput,
  type ExpenseAttachmentKind,
  type ExpenseCategory,
} from '../lib/doc-status';
import {
  useCreateExpense,
  useDeleteAttachment,
  useDeleteExpense,
  useExpense,
  useUpdateExpense,
  useUploadExpenseAttachment,
} from '../lib/hooks/useExpenses';
import { useSupplier } from '../lib/hooks/useSuppliers';

const AMOUNT_RE = /^\d+(?:\.\d{1,2})?$/;

type ExpenseTab = 'overview' | 'documents' | 'payment' | 'voucher';

const TABS: ReadonlyArray<{ id: ExpenseTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'documents', label: 'Documents' },
  { id: 'payment', label: 'Payment' },
  { id: 'voucher', label: 'Voucher' },
];

const expenseSchema = z.object({
  supplierId: z.string().uuid('Select a supplier.'),
  date: z
    .string()
    .min(1, 'Select a date.')
    .refine((val) => val <= todayDateInput(), 'Expense date cannot be in the future.'),
  category: z.enum(EXPENSE_CATEGORIES),
  description: z.string().trim().min(2, 'Enter a short description.').max(240),
  amount: z
    .string()
    .trim()
    .refine(
      (val) => AMOUNT_RE.test(val) && Number(val) > 0 && Number(val) <= 99_999_999.99,
      'Enter an amount between 0.01 and 99,999,999.99 (up to 2 decimals).',
    ),
  etimsInvoiceNo: z.string().trim().max(80),
});

type ExpenseFormValues = z.infer<typeof expenseSchema>;

export default function ExpenseFormPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();

  const isEdit = Boolean(id);
  const preselectedSupplierId = searchParams.get('supplierId') ?? undefined;

  const expenseQuery = useExpense(id);
  const preselectedSupplierQuery = useSupplier(isEdit ? undefined : preselectedSupplierId);

  const createMutation = useCreateExpense();
  const updateMutation = useUpdateExpense(id ?? '');
  const deleteMutation = useDeleteExpense();
  const uploadMutation = useUploadExpenseAttachment(id ?? '');
  const deleteAttachmentMutation = useDeleteAttachment();

  const [activeTab, setActiveTab] = useState<ExpenseTab>('overview');
  const [selectedSupplier, setSelectedSupplier] = useState<SelectedSupplierInfo | null>(null);
  const [stagedFiles, setStagedFiles] = useState<StagedAttachment[]>([]);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [uploadingStaged, setUploadingStaged] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      supplierId: preselectedSupplierId ?? '',
      date: todayDateInput(),
      category: 'Materials',
      description: '',
      amount: '',
      etimsInvoiceNo: '',
    },
  });

  useEffect(() => {
    if (isEdit && expenseQuery.data) {
      const exp = expenseQuery.data;
      reset({
        supplierId: exp.supplierId,
        date: exp.date,
        category: exp.category as ExpenseCategory,
        description: exp.description,
        amount: exp.amount,
        etimsInvoiceNo: exp.etimsInvoiceNo ?? '',
      });
      setSelectedSupplier({
        id: exp.supplier.id,
        name: exp.supplier.name,
        status: exp.supplier.status,
        hasIdentity: exp.supplier.hasIdentity,
      });
    }
  }, [isEdit, expenseQuery.data, reset]);

  useEffect(() => {
    if (!isEdit && preselectedSupplierQuery.data) {
      const s = preselectedSupplierQuery.data;
      setValue('supplierId', s.id, { shouldValidate: true });
      setSelectedSupplier({
        id: s.id,
        name: s.name,
        status: s.status,
        hasIdentity: s.hasIdentity,
      });
    }
  }, [isEdit, preselectedSupplierQuery.data, setValue]);

  const etimsInvoiceNo = watch('etimsInvoiceNo');
  const etimsVerifiedAt = isEdit ? expenseQuery.data?.etimsVerifiedAt ?? null : null;
  const hasPaymentProof = isEdit ? (expenseQuery.data?.hasPaymentProof ?? false) : false;
  const hasVoucher = isEdit ? (expenseQuery.data?.hasVoucher ?? false) : false;
  const supplierHasIdentity = selectedSupplier?.hasIdentity ?? false;

  const predictedStatus = computeDocStatus({
    etimsVerifiedAt,
    hasPaymentProof,
    hasVoucher,
    supplierHasIdentity,
  });

  async function onSubmit(values: ExpenseFormValues) {
    try {
      if (isEdit && id) {
        await updateMutation.mutateAsync({
          supplierId: values.supplierId,
          date: values.date,
          category: values.category,
          description: values.description,
          amount: values.amount,
          etimsInvoiceNo: values.etimsInvoiceNo || null,
        });
        toast.success('Expense updated.');
        return;
      }

      const created = await createMutation.mutateAsync({
        supplierId: values.supplierId,
        date: values.date,
        category: values.category,
        description: values.description,
        amount: values.amount,
        etimsInvoiceNo: values.etimsInvoiceNo || undefined,
      });

      if (stagedFiles.length > 0) {
        setUploadingStaged(true);
        for (const item of stagedFiles) {
          const formData = new FormData();
          formData.append('file', item.file);
          formData.append('kind', item.kind);
          await apiUpload(`/expenses/${created.id}/attachments`, formData);
        }
      }

      toast.success('Expense saved.');
      navigate(`/expenses/${created.id}`, { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save expense.');
    } finally {
      setUploadingStaged(false);
    }
  }

  async function handleDeleteExpense() {
    if (!id) return;
    try {
      await deleteMutation.mutateAsync(id);
      toast.success('Expense deleted.');
      navigate('/expenses', { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete expense.');
    }
  }

  const mutationError = createMutation.error ?? updateMutation.error;

  return (
    <div className="space-y-6">
      <Link
        to="/expenses"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to expenses
      </Link>

      {isEdit && expenseQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <TableSkeleton rows={4} />
        </div>
      ) : isEdit && expenseQuery.isError ? (
        <ErrorBanner
          message={
            expenseQuery.error instanceof Error
              ? expenseQuery.error.message
              : 'Could not load expense.'
          }
          onRetry={() => void expenseQuery.refetch()}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">
                {isEdit ? (expenseQuery.data?.description ?? 'Expense details') : 'Add expense'}
              </h1>
              <p className="text-sm text-muted">
                {isEdit
                  ? `${expenseQuery.data?.supplier.name ?? ''} · ${expenseQuery.data?.category ?? ''}`
                  : 'Enter the purchase details and attach supporting receipts.'}
              </p>
            </div>
            {isEdit && user?.role === 'OWNER' && (
              <Button variant="danger" onClick={() => setConfirmDeleteOpen(true)}>
                <Trash2 className="size-4" aria-hidden /> Delete
              </Button>
            )}
          </div>

          {isEdit && (
            <div
              role="tablist"
              aria-label="Expense sections"
              className="flex flex-wrap gap-1 border-b border-border"
            >
              {TABS.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.id)}
                    className={`cursor-pointer border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                      selected
                        ? 'border-primary text-primary'
                        : 'border-transparent text-muted hover:text-text'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
            <div className="space-y-6">
              {(!isEdit || activeTab === 'overview') && (
                <form
                  id="expense-form"
                  onSubmit={handleSubmit(onSubmit)}
                  className="space-y-4 rounded-lg border border-border bg-surface p-5 shadow-sm"
                >
                  <Controller
                    control={control}
                    name="supplierId"
                    render={({ field }) => (
                      <SupplierCombobox
                        value={field.value}
                        selectedLabel={selectedSupplier?.name}
                        error={errors.supplierId?.message}
                        onSelect={(sup) => {
                          field.onChange(sup.id);
                          setSelectedSupplier(sup);
                        }}
                      />
                    )}
                  />

                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Date"
                      type="date"
                      max={todayDateInput()}
                      required
                      error={errors.date?.message}
                      {...register('date')}
                    />
                    <Select label="Category" error={errors.category?.message} {...register('category')}>
                      {EXPENSE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <Input
                    label="Description"
                    required
                    placeholder="e.g. Cement bags for site repair"
                    error={errors.description?.message}
                    {...register('description')}
                  />

                  <div className="grid gap-4 sm:grid-cols-2">
                    <MoneyInput
                      label="Amount"
                      required
                      placeholder="0.00"
                      error={errors.amount?.message}
                      {...register('amount')}
                    />
                    <Input
                      label="eTIMS invoice number (optional)"
                      placeholder="e.g. ETIMS-000123"
                      hint="Stored for reference until eTIMS verification is connected."
                      error={errors.etimsInvoiceNo?.message}
                      {...register('etimsInvoiceNo')}
                    />
                  </div>

                  {mutationError && (
                    <p
                      role="alert"
                      className="rounded-md bg-danger-bg p-3 text-sm text-danger inset-ring inset-ring-danger/20"
                    >
                      {mutationError.message}
                    </p>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <Button type="button" variant="secondary" onClick={() => navigate('/expenses')}>
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      loading={
                        isSubmitting ||
                        createMutation.isPending ||
                        updateMutation.isPending ||
                        uploadingStaged
                      }
                    >
                      {isEdit ? 'Save changes' : 'Save expense'}
                    </Button>
                  </div>
                </form>
              )}

              {isEdit && activeTab === 'overview' && expenseQuery.data && (
                <EtimsVerificationCard
                  expense={expenseQuery.data}
                  isOwner={user?.role === 'OWNER'}
                />
              )}

              {!isEdit && (
                <section className="rounded-lg border border-border bg-surface p-5 shadow-sm">
                  <h2 className="text-lg font-semibold">Attachments</h2>
                  <p className="mt-0.5 mb-4 text-sm text-muted">
                    Choose documents now — they upload automatically when you save the expense.
                  </p>
                  <FileDropzone
                    allowedKinds={EXPENSE_ATTACHMENT_KINDS}
                    defaultKind="PAYMENT_PROOF"
                    stagedFiles={stagedFiles}
                    onStageAdd={(file, kind) =>
                      setStagedFiles((prev) => [
                        ...prev,
                        { id: `${Date.now()}-${Math.random()}`, file, kind },
                      ])
                    }
                    onStageRemove={(stagedId) =>
                      setStagedFiles((prev) => prev.filter((item) => item.id !== stagedId))
                    }
                  />
                </section>
              )}

              {isEdit && activeTab === 'documents' && expenseQuery.data && (
                <section className="rounded-lg border border-border bg-surface p-5 shadow-sm">
                  <h2 className="text-lg font-semibold">Documents</h2>
                  <p className="mt-0.5 mb-4 text-sm text-muted">
                    Upload payment proof (M-Pesa slip, bank transfer) or receipts.
                  </p>
                  <FileDropzone
                    allowedKinds={EXPENSE_ATTACHMENT_KINDS}
                    defaultKind="PAYMENT_PROOF"
                    attachments={expenseQuery.data.attachments}
                    onUpload={async (file, kind, onProgress) => {
                      await uploadMutation.mutateAsync({
                        file,
                        kind: kind as ExpenseAttachmentKind,
                        onProgress,
                      });
                    }}
                    onDeleteAttachment={async (attachmentId) => {
                      await deleteAttachmentMutation.mutateAsync(attachmentId);
                    }}
                  />
                </section>
              )}

              {isEdit && activeTab === 'payment' && expenseQuery.data && (
                <ExpensePaymentTab
                  expenseId={expenseQuery.data.id}
                  expenseAmount={expenseQuery.data.amount}
                />
              )}

              {isEdit && activeTab === 'voucher' && expenseQuery.data && (
                <ExpenseVoucherTab expenseId={expenseQuery.data.id} />
              )}
            </div>

            <aside className="rounded-lg border border-border bg-surface p-5 shadow-sm lg:sticky lg:top-20">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">Documentation checklist</h2>
              </div>
              <div className="mt-3">
                <StatusPill status={predictedStatus} />
              </div>

              <ul className="mt-5 space-y-3 text-sm">
                <ChecklistRow
                  done={Boolean(etimsVerifiedAt)}
                  title="eTIMS invoice"
                  subtitle={
                    etimsVerifiedAt
                      ? 'Verified on eTIMS.'
                      : etimsInvoiceNo?.trim()
                        ? 'Number noted, not verified yet.'
                        : 'No verified eTIMS invoice.'
                  }
                />
                <ChecklistRow
                  done={hasPaymentProof}
                  title="Payment proof"
                  subtitle={
                    hasPaymentProof
                      ? 'Recorded payment with M-Pesa code or proof document.'
                      : isEdit
                        ? 'Record a payment with an M-Pesa code or upload a payment proof document.'
                        : 'Save this expense, then record a payment in the Payment tab.'
                  }
                />
                <ChecklistRow
                  done={hasVoucher}
                  title="Voucher"
                  subtitle={
                    hasVoucher
                      ? 'Active payment voucher issued.'
                      : isEdit
                        ? 'Issue a payment voucher in the Voucher tab.'
                        : 'Save this expense, then issue a voucher in the Voucher tab.'
                  }
                />
                <ChecklistRow
                  done={supplierHasIdentity}
                  title="Supplier identity"
                  subtitle={
                    supplierHasIdentity
                      ? 'Supplier KRA PIN or national ID on file.'
                      : selectedSupplier
                        ? 'Add a KRA PIN or national ID on the supplier profile.'
                        : 'Select a supplier with a KRA PIN or national ID.'
                  }
                />
              </ul>
            </aside>
          </div>

          <Modal
            open={confirmDeleteOpen}
            onClose={() => setConfirmDeleteOpen(false)}
            title="Delete expense"
            description="Are you sure you want to delete this expense? It will be removed from your active list."
          >
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirmDeleteOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={deleteMutation.isPending}
                onClick={() => void handleDeleteExpense()}
              >
                Delete expense
              </Button>
            </div>
          </Modal>
        </>
      )}
    </div>
  );
}

function ChecklistRow({
  done,
  title,
  subtitle,
}: {
  done: boolean;
  title: string;
  subtitle: string;
}) {
  return (
    <li className="flex items-start gap-2.5">
      {done ? (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
      ) : (
        <Circle className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
      )}
      <div>
        <p className="font-medium text-text">{title}</p>
        <p className="text-xs text-muted">{subtitle}</p>
      </div>
    </li>
  );
}
