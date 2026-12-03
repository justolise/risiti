import { ArrowLeft, Edit2, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { SupplierForm } from '../components/suppliers/SupplierFormModal';
import { SupplierPortalCard } from '../components/suppliers/SupplierPortalCard';
import { Button } from '../components/ui/Button';
import { Drawer } from '../components/ui/Drawer';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { FileDropzone } from '../components/ui/FileDropzone';
import { Modal } from '../components/ui/Modal';
import { Skeleton, TableSkeleton } from '../components/ui/Skeleton';
import { StatusPill } from '../components/ui/StatusPill';
import { SupplierStatusBadge } from '../components/ui/SupplierStatusBadge';
import { useToast } from '../components/ui/Toast';
import { useAuth } from '../lib/auth';
import { SUPPLIER_ATTACHMENT_KINDS } from '../lib/doc-status';
import { formatDate, formatKes } from '../lib/format';
import { useDeleteAttachment, useExpenses } from '../lib/hooks/useExpenses';
import {
  useDeleteSupplier,
  useSupplier,
  useSupplierSummary,
  useUploadSupplierAttachment,
} from '../lib/hooks/useSuppliers';

export default function SupplierDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const [editOpen, setEditOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const supplierQuery = useSupplier(id);
  const summaryQuery = useSupplierSummary(id);
  const expensesQuery = useExpenses({ supplierId: id, pageSize: 25 });
  const uploadMutation = useUploadSupplierAttachment(id ?? '');
  const deleteAttachmentMutation = useDeleteAttachment();
  const deleteSupplierMutation = useDeleteSupplier();

  const supplier = supplierQuery.data;
  const summary = summaryQuery.data;
  const expenses = expensesQuery.data?.data ?? [];

  async function handleDeleteSupplier() {
    if (!id) return;
    try {
      await deleteSupplierMutation.mutateAsync(id);
      toast.success('Supplier deleted.');
      navigate('/suppliers', { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete supplier.');
    }
  }

  return (
    <div className="space-y-6">
      <Link
        to="/suppliers"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-text"
      >
        <ArrowLeft className="size-4" aria-hidden /> Back to suppliers
      </Link>

      {supplierQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <div className="grid gap-4 sm:grid-cols-3">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
          <TableSkeleton rows={3} />
        </div>
      ) : supplierQuery.isError || !supplier ? (
        <ErrorBanner
          message={
            supplierQuery.error instanceof Error
              ? supplierQuery.error.message
              : 'Supplier not found.'
          }
          onRetry={() => void supplierQuery.refetch()}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-3xl font-bold tracking-tight">{supplier.name}</h1>
                <SupplierStatusBadge status={supplier.status} />
              </div>
              <p className="text-sm text-muted">
                {supplier.category ? `${supplier.category} · ` : ''}
                {supplier.etimsReady ? 'Issues eTIMS invoices' : 'Does not issue eTIMS invoices'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setEditOpen(true)}>
                <Edit2 className="size-4" aria-hidden /> Edit
              </Button>
              {user?.role === 'OWNER' && (
                <Button variant="danger" onClick={() => setConfirmDeleteOpen(true)}>
                  <Trash2 className="size-4" aria-hidden /> Delete
                </Button>
              )}
            </div>
          </div>

          <section aria-label="Spend summary" className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
              <p className="text-xs font-medium text-muted uppercase">Total spend</p>
              <p className="money mt-1 text-2xl font-bold text-text">
                {summary ? formatKes(summary.totalSpend) : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
              <p className="text-xs font-medium text-muted uppercase">Needs documents</p>
              <p className="money mt-1 text-2xl font-bold text-danger">
                {summary ? formatKes(summary.atRiskAmount) : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
              <p className="text-xs font-medium text-muted uppercase">Expenses recorded</p>
              <p className="money mt-1 text-2xl font-bold text-text">
                {summary ? summary.expenseCount : '—'}
              </p>
            </div>
          </section>

          <SupplierPortalCard supplier={supplier} />

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-lg border border-border bg-surface p-5 shadow-sm">
              <h2 className="text-lg font-semibold">Profile & identity</h2>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted">Phone</dt>
                  <dd className="money mt-0.5 font-medium text-text">{supplier.phone}</dd>
                </div>
                <div>
                  <dt className="text-muted">Email</dt>
                  <dd className="mt-0.5 font-medium text-text">{supplier.email ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-muted">KRA PIN</dt>
                  <dd className="mt-0.5 font-mono font-medium text-text">
                    {supplier.kraPin ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">National ID</dt>
                  <dd className="mt-0.5 font-mono font-medium text-text">
                    {supplier.nationalId ?? '—'}
                  </dd>
                </div>
                {supplier.notes && (
                  <div className="sm:col-span-2">
                    <dt className="text-muted">Notes</dt>
                    <dd className="mt-0.5 whitespace-pre-wrap text-text">{supplier.notes}</dd>
                  </div>
                )}
              </dl>
            </section>

            <section className="rounded-lg border border-border bg-surface p-5 shadow-sm">
              <h2 className="text-lg font-semibold">Supplier documents</h2>
              <p className="mt-0.5 mb-4 text-sm text-muted">
                Store national ID copies, PIN certificates, and supplier contracts.
              </p>
              <FileDropzone
                allowedKinds={SUPPLIER_ATTACHMENT_KINDS}
                defaultKind="SUPPLIER_ID"
                attachments={supplier.attachments}
                onUpload={async (file, kind, onProgress) => {
                  await uploadMutation.mutateAsync({ file, kind, onProgress });
                }}
                onDeleteAttachment={async (attachmentId) => {
                  await deleteAttachmentMutation.mutateAsync(attachmentId);
                }}
              />
            </section>
          </div>

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">Expenses with this supplier</h2>
              <Link to={`/expenses/new?supplierId=${supplier.id}`}>
                <Button size="sm">
                  <Plus className="size-4" aria-hidden /> Add expense
                </Button>
              </Link>
            </div>

            {expensesQuery.isLoading ? (
              <TableSkeleton rows={3} />
            ) : expenses.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted">
                No expenses recorded for {supplier.name} yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border bg-surface">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border bg-surface-2/60 text-xs font-medium text-muted uppercase">
                      <th scope="col" className="px-4 py-3">Date</th>
                      <th scope="col" className="px-4 py-3">Description</th>
                      <th scope="col" className="px-4 py-3">Category</th>
                      <th scope="col" className="px-4 py-3 text-right">Amount</th>
                      <th scope="col" className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {expenses.map((exp) => (
                      <tr
                        key={exp.id}
                        tabIndex={0}
                        role="link"
                        onClick={() => navigate(`/expenses/${exp.id}`)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            navigate(`/expenses/${exp.id}`);
                          }
                        }}
                        className="cursor-pointer transition-colors hover:bg-surface-2/60"
                      >
                        <td className="px-4 py-3 whitespace-nowrap text-muted">
                          {formatDate(exp.date)}
                        </td>
                        <td className="px-4 py-3 font-medium text-text">{exp.description}</td>
                        <td className="px-4 py-3 text-muted">{exp.category}</td>
                        <td className="money px-4 py-3 text-right font-medium text-text">
                          {formatKes(exp.amount)}
                        </td>
                        <td className="px-4 py-3">
                          <StatusPill status={exp.docStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <Drawer
            open={editOpen}
            onClose={() => setEditOpen(false)}
            title="Edit supplier"
            description="Updating KRA PIN or national ID recalculates documentation status for this supplier's expenses."
          >
            <SupplierForm
              supplier={supplier}
              onSuccess={() => setEditOpen(false)}
              onCancel={() => setEditOpen(false)}
            />
          </Drawer>

          <Modal
            open={confirmDeleteOpen}
            onClose={() => setConfirmDeleteOpen(false)}
            title="Delete supplier"
            description={`Are you sure you want to remove ${supplier.name}? Existing expense records will remain archived.`}
          >
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirmDeleteOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                loading={deleteSupplierMutation.isPending}
                onClick={() => void handleDeleteSupplier()}
              >
                Delete supplier
              </Button>
            </div>
          </Modal>
        </>
      )}
    </div>
  );
}
