import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, Edit2, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { AuditLogPanel } from '../components/settings/AuditLogPanel';
import { Button } from '../components/ui/Button';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { MoneyInput } from '../components/ui/MoneyInput';
import { TableSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../lib/auth';
import {
  DEFAULT_WHT_NOTE,
  KRA_PIN_ERROR_MESSAGE,
  PIN_RE,
  type WhtRateItem,
} from '../lib/doc-status';
import { formatKes } from '../lib/format';
import {
  useCreateWhtRate,
  useDeleteWhtRate,
  useOrgSettings,
  useUpdateOrgSettings,
  useUpdateWhtRate,
  useWhtRates,
} from '../lib/hooks/useTaxSettings';

type SettingsTab = 'org' | 'wht' | 'audit';

const orgSchema = z.object({
  name: z.string().trim().min(2, 'Enter the business name.').max(120),
  kraPin: z
    .string()
    .trim()
    .refine((val) => val === '' || PIN_RE.test(val), KRA_PIN_ERROR_MESSAGE),
  corporateTaxRatePct: z
    .string()
    .trim()
    .refine(
      (val) => /^\d+(?:\.\d{1,2})?$/.test(val) && Number(val) >= 0 && Number(val) <= 100,
      'Enter a percentage between 0 and 100.',
    ),
});

type OrgFormValues = z.infer<typeof orgSchema>;

const whtSchema = z.object({
  category: z.string().trim().min(2, 'Enter a category name.').max(80),
  ratePct: z
    .string()
    .trim()
    .refine(
      (val) => /^\d+(?:\.\d{1,2})?$/.test(val) && Number(val) >= 0 && Number(val) <= 100,
      'Enter a percentage between 0 and 100.',
    ),
  thresholdKes: z
    .string()
    .trim()
    .refine(
      (val) => /^\d+(?:\.\d{1,2})?$/.test(val) && Number(val) >= 0,
      'Enter a non-negative amount.',
    ),
  note: z.string().trim().max(240),
});

type WhtFormValues = z.infer<typeof whtSchema>;

export default function SettingsPage() {
  const { user } = useAuth();
  const isOwner = user?.role === 'OWNER';
  const [tab, setTab] = useState<SettingsTab>('org');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted">
          Manage your organisation profile and withholding-tax rules.
        </p>
      </div>

      <div role="tablist" aria-label="Settings sections" className="flex gap-1 border-b border-border">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'org'}
          onClick={() => setTab('org')}
          className={`cursor-pointer border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === 'org'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted hover:text-text'
          }`}
        >
          Organisation
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'wht'}
          onClick={() => setTab('wht')}
          className={`cursor-pointer border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab === 'wht'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted hover:text-text'
          }`}
        >
          Tax and WHT rates
        </button>
        {isOwner && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'audit'}
            onClick={() => setTab('audit')}
            className={`cursor-pointer border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === 'audit'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-text'
            }`}
          >
            Activity log
          </button>
        )}
      </div>

      {tab === 'org' ? (
        <OrgSettingsPanel isOwner={isOwner} />
      ) : tab === 'wht' ? (
        <WhtRatesPanel isOwner={isOwner} />
      ) : (
        <AuditLogPanel />
      )}
    </div>
  );
}

function OrgSettingsPanel({ isOwner }: { isOwner: boolean }) {
  const toast = useToast();
  const orgQuery = useOrgSettings();
  const updateMutation = useUpdateOrgSettings();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<OrgFormValues>({
    resolver: zodResolver(orgSchema),
    defaultValues: {
      name: '',
      kraPin: '',
      corporateTaxRatePct: '30',
    },
  });

  useEffect(() => {
    if (orgQuery.data) {
      reset({
        name: orgQuery.data.name,
        kraPin: orgQuery.data.kraPin ?? '',
        corporateTaxRatePct: String(Number((Number(orgQuery.data.corporateTaxRate) * 100).toFixed(2))),
      });
    }
  }, [orgQuery.data, reset]);

  async function onSubmit(values: OrgFormValues) {
    const decimalRate = (Number(values.corporateTaxRatePct) / 100).toFixed(4);
    try {
      await updateMutation.mutateAsync({
        name: values.name,
        kraPin: values.kraPin ? values.kraPin.toUpperCase() : null,
        corporateTaxRate: decimalRate,
      });
      toast.success('Organisation settings saved.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save settings.');
    }
  }

  if (orgQuery.isLoading) return <TableSkeleton rows={3} />;
  if (orgQuery.isError) {
    return (
      <ErrorBanner
        message={
          orgQuery.error instanceof Error
            ? orgQuery.error.message
            : 'Could not load organisation settings.'
        }
        onRetry={() => void orgQuery.refetch()}
      />
    );
  }

  return (
    <section className="max-w-xl rounded-lg border border-border bg-surface p-5 shadow-sm">
      {!isOwner && (
        <p className="mb-4 rounded-md bg-surface-2 p-3 text-sm text-muted">
          Only organisation owners can update these settings.
        </p>
      )}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Input
          label="Business name"
          disabled={!isOwner}
          error={errors.name?.message}
          {...register('name')}
        />
        <Input
          label="Business KRA PIN (optional)"
          disabled={!isOwner}
          className="font-mono uppercase"
          error={errors.kraPin?.message}
          {...register('kraPin')}
        />
        <Input
          label="Corporate tax rate (%)"
          type="text"
          inputMode="decimal"
          disabled={!isOwner}
          hint="Used to estimate tax exposure. This is an estimate, not tax advice."
          error={errors.corporateTaxRatePct?.message}
          {...register('corporateTaxRatePct')}
        />

        {updateMutation.error && (
          <p role="alert" className="rounded-md bg-danger-bg p-3 text-sm text-danger inset-ring inset-ring-danger/20">
            {updateMutation.error.message}
          </p>
        )}

        {isOwner && (
          <div className="flex justify-end pt-2">
            <Button type="submit" loading={isSubmitting || updateMutation.isPending}>
              Save settings
            </Button>
          </div>
        )}
      </form>
    </section>
  );
}

function WhtRatesPanel({ isOwner }: { isOwner: boolean }) {
  const toast = useToast();
  const ratesQuery = useWhtRates();
  const createMutation = useCreateWhtRate();
  const updateMutation = useUpdateWhtRate();
  const deleteMutation = useDeleteWhtRate();

  const [editing, setEditing] = useState<WhtRateItem | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WhtRateItem | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<WhtFormValues>({
    resolver: zodResolver(whtSchema),
    defaultValues: {
      category: '',
      ratePct: '0',
      thresholdKes: '0.00',
      note: DEFAULT_WHT_NOTE,
    },
  });

  function openAdd() {
    setEditing(null);
    reset({
      category: '',
      ratePct: '0',
      thresholdKes: '0.00',
      note: DEFAULT_WHT_NOTE,
    });
    setAddOpen(true);
  }

  function openEdit(item: WhtRateItem) {
    setEditing(item);
    reset({
      category: item.category,
      ratePct: String(Number((Number(item.rate) * 100).toFixed(2))),
      thresholdKes: item.thresholdKes,
      note: item.note ?? '',
    });
    setAddOpen(true);
  }

  async function onSubmit(values: WhtFormValues) {
    const rateDecimal = (Number(values.ratePct) / 100).toFixed(4);
    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.id,
          category: values.category,
          rate: rateDecimal,
          thresholdKes: values.thresholdKes,
          note: values.note || null,
        });
        toast.success('WHT rate updated.');
      } else {
        await createMutation.mutateAsync({
          category: values.category,
          rate: rateDecimal,
          thresholdKes: values.thresholdKes,
          note: values.note || undefined,
        });
        toast.success('WHT rate added.');
      }
      setAddOpen(false);
    } catch {
      // handled by mutation error display
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast.success('WHT rate removed.');
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete WHT rate.');
    }
  }

  const mutationError = createMutation.error ?? updateMutation.error;
  const rates = ratesQuery.data ?? [];

  return (
    <div className="space-y-4">
      <div
        role="note"
        className="flex items-start gap-3 rounded-lg bg-warning-bg p-3 text-sm text-warning inset-ring inset-ring-warning/25"
      >
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p>Illustrative values. Check current KRA rates before you rely on these.</p>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Changing a rate affects only newly issued vouchers.
        </p>
        {isOwner && (
          <Button size="sm" onClick={openAdd}>
            <Plus className="size-4" aria-hidden /> Add rate
          </Button>
        )}
      </div>

      {ratesQuery.isLoading ? (
        <TableSkeleton rows={5} />
      ) : ratesQuery.isError ? (
        <ErrorBanner
          message={
            ratesQuery.error instanceof Error
              ? ratesQuery.error.message
              : 'Could not load WHT rates.'
          }
          onRetry={() => void ratesQuery.refetch()}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-2/60 text-xs font-medium text-muted uppercase">
                <th scope="col" className="px-4 py-3">Category</th>
                <th scope="col" className="px-4 py-3 text-right">WHT rate</th>
                <th scope="col" className="px-4 py-3 text-right">Threshold</th>
                <th scope="col" className="px-4 py-3">Note</th>
                {isOwner && <th scope="col" className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rates.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium text-text">{r.category}</td>
                  <td className="money px-4 py-3 text-right text-text">
                    {(Number(r.rate) * 100).toFixed(2)}%
                  </td>
                  <td className="money px-4 py-3 text-right text-muted">
                    {formatKes(r.thresholdKes)}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted">{r.note ?? '—'}</td>
                  {isOwner && (
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Edit ${r.category}`}
                          onClick={() => openEdit(r)}
                        >
                          <Edit2 className="size-4" aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete ${r.category}`}
                          onClick={() => setDeleteTarget(r)}
                        >
                          <Trash2 className="size-4 text-danger" aria-hidden />
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={editing ? 'Edit WHT rate' : 'Add WHT rate'}
        description="Configure withholding tax percentage and threshold for an expense category."
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Category"
            required
            error={errors.category?.message}
            {...register('category')}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="WHT rate (%)"
              type="text"
              inputMode="decimal"
              required
              error={errors.ratePct?.message}
              {...register('ratePct')}
            />
            <MoneyInput
              label="Threshold"
              required
              hint="Applies when gross >= threshold."
              error={errors.thresholdKes?.message}
              {...register('thresholdKes')}
            />
          </div>
          <Input label="Note (optional)" error={errors.note?.message} {...register('note')} />

          {mutationError && (
            <p role="alert" className="rounded-md bg-danger-bg p-3 text-sm text-danger inset-ring inset-ring-danger/20">
              {mutationError.message}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isSubmitting || createMutation.isPending || updateMutation.isPending}
            >
              {editing ? 'Save rate' : 'Add rate'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete WHT rate"
        description={
          deleteTarget
            ? `Remove the WHT rule for "${deleteTarget.category}"? Future vouchers for this category will default to 0% WHT.`
            : undefined
        }
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" loading={deleteMutation.isPending} onClick={() => void handleDelete()}>
            Delete rate
          </Button>
        </div>
      </Modal>
    </div>
  );
}
