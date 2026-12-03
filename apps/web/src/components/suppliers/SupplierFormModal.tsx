import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  KRA_PIN_ERROR_MESSAGE,
  PIN_RE,
  SUPPLIER_STATUSES,
  SUPPLIER_STATUS_LABELS,
  type SupplierDetail,
  type SupplierStatus,
} from '../../lib/doc-status';
import {
  useCreateSupplier,
  useUpdateSupplier,
  type SupplierPayload,
} from '../../lib/hooks/useSuppliers';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { Select } from '../ui/Select';
import { useToast } from '../ui/Toast';

const KENYAN_PHONE_INPUT_RE = /^(?:\+?254|0)?[17][0-9]{8}$/;

const supplierSchema = z.object({
  name: z.string().trim().min(2, 'Enter the supplier name (at least 2 characters).').max(120),
  phone: z
    .string()
    .trim()
    .refine(
      (val) => KENYAN_PHONE_INPUT_RE.test(val.replace(/[\s\-()]/g, '')),
      'Enter a valid Kenyan phone number (e.g. 0712 345 678 or +254712345678).',
    ),
  email: z
    .string()
    .trim()
    .refine((val) => val === '' || z.string().email().safeParse(val).success, 'Enter a valid email address.'),
  kraPin: z
    .string()
    .trim()
    .refine((val) => val === '' || PIN_RE.test(val), KRA_PIN_ERROR_MESSAGE),
  nationalId: z.string().trim().max(32),
  category: z.string().trim().max(80),
  status: z.enum(SUPPLIER_STATUSES),
  etimsReady: z.boolean(),
  notes: z.string().trim().max(1000),
});

type SupplierFormValues = z.infer<typeof supplierSchema>;

interface SupplierFormProps {
  supplier?: SupplierDetail;
  onSuccess: (saved: SupplierDetail) => void;
  onCancel: () => void;
}

export function SupplierForm({ supplier, onSuccess, onCancel }: SupplierFormProps) {
  const toast = useToast();
  const createMutation = useCreateSupplier();
  const updateMutation = useUpdateSupplier(supplier?.id ?? '');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierSchema),
    defaultValues: {
      name: supplier?.name ?? '',
      phone: supplier?.phone ?? '',
      email: supplier?.email ?? '',
      kraPin: supplier?.kraPin ?? '',
      nationalId: supplier?.nationalId ?? '',
      category: supplier?.category ?? '',
      status: supplier?.status ?? 'INFORMAL',
      etimsReady: supplier?.etimsReady ?? false,
      notes: supplier?.notes ?? '',
    },
  });

  useEffect(() => {
    reset({
      name: supplier?.name ?? '',
      phone: supplier?.phone ?? '',
      email: supplier?.email ?? '',
      kraPin: supplier?.kraPin ?? '',
      nationalId: supplier?.nationalId ?? '',
      category: supplier?.category ?? '',
      status: supplier?.status ?? 'INFORMAL',
      etimsReady: supplier?.etimsReady ?? false,
      notes: supplier?.notes ?? '',
    });
  }, [supplier, reset]);

  const mutationError = createMutation.error ?? updateMutation.error;

  async function onSubmit(values: SupplierFormValues) {
    const payload: SupplierPayload = {
      name: values.name,
      phone: values.phone,
      email: values.email || null,
      kraPin: values.kraPin ? values.kraPin.toUpperCase() : null,
      nationalId: values.nationalId || null,
      category: values.category || null,
      status: values.status as SupplierStatus,
      etimsReady: values.etimsReady,
      notes: values.notes || null,
    };

    try {
      const saved = supplier
        ? await updateMutation.mutateAsync(payload)
        : await createMutation.mutateAsync({
            ...payload,
            email: values.email || undefined,
            kraPin: values.kraPin ? values.kraPin.toUpperCase() : undefined,
            nationalId: values.nationalId || undefined,
            category: values.category || undefined,
            notes: values.notes || undefined,
          });
      toast.success(supplier ? 'Supplier updated.' : 'Supplier added.');
      onSuccess(saved);
    } catch {
      // handled via mutationError alert
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <Input label="Supplier name" required error={errors.name?.message} {...register('name')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Phone number"
          required
          placeholder="0712 345 678"
          hint="Kenyan mobile number."
          error={errors.phone?.message}
          {...register('phone')}
        />
        <Input
          label="Email (optional)"
          type="email"
          error={errors.email?.message}
          {...register('email')}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="KRA PIN (optional)"
          placeholder="A012345678Z"
          className="font-mono uppercase"
          error={errors.kraPin?.message}
          {...register('kraPin')}
        />
        <Input
          label="National ID (optional)"
          hint="Stored encrypted."
          error={errors.nationalId?.message}
          {...register('nationalId')}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Category (optional)"
          placeholder="e.g. Materials, Transport"
          error={errors.category?.message}
          {...register('category')}
        />
        <Select label="Status" error={errors.status?.message} {...register('status')}>
          {SUPPLIER_STATUSES.map((st) => (
            <option key={st} value={st}>
              {SUPPLIER_STATUS_LABELS[st]}
            </option>
          ))}
        </Select>
      </div>

      <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-text">
        <input
          type="checkbox"
          className="size-4 rounded-sm border border-border accent-primary"
          {...register('etimsReady')}
        />
        Supplier issues eTIMS invoices
      </label>

      <div className="space-y-1">
        <label htmlFor="supplier-notes" className="block text-sm font-medium">
          Notes (optional)
        </label>
        <textarea
          id="supplier-notes"
          rows={3}
          className="w-full rounded-md border border-border bg-surface px-3 py-2 text-base text-text placeholder:text-muted"
          {...register('notes')}
        />
        {errors.notes?.message && <p className="text-sm text-danger">{errors.notes.message}</p>}
      </div>

      {mutationError && (
        <p role="alert" className="rounded-md bg-danger-bg p-3 text-sm text-danger inset-ring inset-ring-danger/20">
          {mutationError.message}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          loading={isSubmitting || createMutation.isPending || updateMutation.isPending}
        >
          {supplier ? 'Save changes' : 'Add supplier'}
        </Button>
      </div>
    </form>
  );
}

export function SupplierFormModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (supplier: SupplierDetail) => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add supplier"
      description="Save supplier contact and identity details for your records."
    >
      <SupplierForm
        onSuccess={(saved) => {
          onCreated(saved);
          onClose();
        }}
        onCancel={onClose}
      />
    </Modal>
  );
}
