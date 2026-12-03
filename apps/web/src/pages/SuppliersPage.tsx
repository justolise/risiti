import { Plus, Search, Users } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { SupplierFormModal } from '../components/suppliers/SupplierFormModal';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Select } from '../components/ui/Select';
import { TableSkeleton } from '../components/ui/Skeleton';
import { SupplierStatusBadge } from '../components/ui/SupplierStatusBadge';
import {
  SUPPLIER_STATUSES,
  SUPPLIER_STATUS_LABELS,
  type SupplierStatus,
} from '../lib/doc-status';
import { useSuppliers } from '../lib/hooks/useSuppliers';

export default function SuppliersPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<SupplierStatus | ''>('');
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);

  const pageSize = 25;
  const { data, isLoading, isError, error, refetch } = useSuppliers({
    q: search,
    status,
    page,
    pageSize,
  });

  const suppliers = data?.data ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasFilters = Boolean(search.trim() || status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Suppliers</h1>
          <p className="text-sm text-muted">
            Keep track of supplier contacts, KRA PINs, national IDs, and documents.
          </p>
        </div>
        <Button onClick={() => setAddOpen(true)}>
          <Plus className="size-4" aria-hidden /> Add supplier
        </Button>
      </div>

      <div className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-[1fr_220px] sm:items-end">
        <div className="space-y-1">
          <label htmlFor="suppliers-search" className="block text-sm font-medium">
            Search
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <input
              id="suppliers-search"
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, phone, email, or KRA PIN…"
              className="h-10 w-full rounded-md border border-border bg-surface pr-3 pl-9 text-base text-text placeholder:text-muted"
            />
          </div>
        </div>
        <Select
          label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as SupplierStatus | '');
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          {SUPPLIER_STATUSES.map((st) => (
            <option key={st} value={st}>
              {SUPPLIER_STATUS_LABELS[st]}
            </option>
          ))}
        </Select>
      </div>

      {isLoading ? (
        <TableSkeleton />
      ) : isError ? (
        <ErrorBanner
          message={error instanceof Error ? error.message : 'Could not load suppliers.'}
          onRetry={() => void refetch()}
        />
      ) : suppliers.length === 0 ? (
        <EmptyState
          Icon={Users}
          title={hasFilters ? 'No suppliers match your filters' : 'No suppliers yet'}
          description={
            hasFilters
              ? 'Try clearing your search or status filter.'
              : 'Add your first supplier so you can record expenses and store their identity documents.'
          }
          action={
            hasFilters ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch('');
                  setStatus('');
                  setPage(1);
                }}
              >
                Clear filters
              </Button>
            ) : (
              <Button onClick={() => setAddOpen(true)}>
                <Plus className="size-4" aria-hidden /> Add supplier
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-border bg-surface md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-2/60 text-xs font-medium text-muted uppercase">
                  <th scope="col" className="px-4 py-3">Name</th>
                  <th scope="col" className="px-4 py-3">Phone</th>
                  <th scope="col" className="px-4 py-3">KRA PIN</th>
                  <th scope="col" className="px-4 py-3">National ID</th>
                  <th scope="col" className="px-4 py-3">Category</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {suppliers.map((s) => (
                  <tr
                    key={s.id}
                    tabIndex={0}
                    role="link"
                    onClick={() => navigate(`/suppliers/${s.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/suppliers/${s.id}`);
                      }
                    }}
                    className="cursor-pointer transition-colors hover:bg-surface-2/60"
                  >
                    <td className="px-4 py-3 font-medium text-text">{s.name}</td>
                    <td className="money px-4 py-3 text-muted">{s.phone}</td>
                    <td className="px-4 py-3 font-mono text-xs text-text">
                      {s.kraPin ?? <span className="font-sans text-muted">—</span>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">
                      {s.nationalId ?? '—'}
                    </td>
                    <td className="px-4 py-3 text-muted">{s.category ?? '—'}</td>
                    <td className="px-4 py-3">
                      <SupplierStatusBadge status={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {suppliers.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => navigate(`/suppliers/${s.id}`)}
                className="block w-full cursor-pointer rounded-lg border border-border bg-surface p-4 text-left transition-colors hover:bg-surface-2/60"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-text">{s.name}</p>
                    <p className="money text-sm text-muted">{s.phone}</p>
                  </div>
                  <SupplierStatusBadge status={s.status} />
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                  <span>PIN: {s.kraPin ?? 'None'}</span>
                  <span>ID: {s.nationalId ?? 'None'}</span>
                  {s.category && <span>{s.category}</span>}
                </div>
              </button>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-sm text-muted">
              <span>
                Page {page} of {totalPages} ({total} suppliers)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <SupplierFormModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={(created) => navigate(`/suppliers/${created.id}`)}
      />
    </div>
  );
}
