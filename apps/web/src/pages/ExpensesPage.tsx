import { FileCheck2, FileText, Paperclip, Plus, Receipt, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { TableSkeleton } from '../components/ui/Skeleton';
import { StatusPill } from '../components/ui/StatusPill';
import {
  DOC_STATUSES,
  DOC_STATUS_LABELS,
  EXPENSE_CATEGORIES,
  type DocStatus,
  type ExpenseCategory,
} from '../lib/doc-status';
import { formatDate, formatKes } from '../lib/format';
import { useExpenses } from '../lib/hooks/useExpenses';
import { useSuppliers } from '../lib/hooks/useSuppliers';

export default function ExpensesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = searchParams.get('status');
  const validInitialStatus: DocStatus | '' =
    initialStatus && (DOC_STATUSES as readonly string[]).includes(initialStatus)
      ? (initialStatus as DocStatus)
      : '';

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<DocStatus | ''>(validInitialStatus);

  useEffect(() => {
    const paramStatus = searchParams.get('status');
    const nextStatus: DocStatus | '' =
      paramStatus && (DOC_STATUSES as readonly string[]).includes(paramStatus)
        ? (paramStatus as DocStatus)
        : '';
    setStatus(nextStatus);
  }, [searchParams]);
  const [supplierId, setSupplierId] = useState('');
  const [category, setCategory] = useState<ExpenseCategory | ''>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const pageSize = 25;
  const suppliersQuery = useSuppliers({ pageSize: 100 });
  const expensesQuery = useExpenses({
    q: search,
    status,
    supplierId,
    category,
    from,
    to,
    page,
    pageSize,
  });

  const expenses = expensesQuery.data?.data ?? [];
  const total = expensesQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasFilters = Boolean(search.trim() || status || supplierId || category || from || to);

  function updateStatusFilter(next: DocStatus | '') {
    setStatus(next);
    setPage(1);
    const nextParams = new URLSearchParams(searchParams);
    if (next) {
      nextParams.set('status', next);
    } else {
      nextParams.delete('status');
    }
    setSearchParams(nextParams, { replace: true });
  }

  function clearFilters() {
    setSearch('');
    updateStatusFilter('');
    setSupplierId('');
    setCategory('');
    setFrom('');
    setTo('');
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Expenses</h1>
          <p className="text-sm text-muted">
            Record business purchases and track which ones have complete audit documents.
          </p>
        </div>
        <Link to="/expenses/new">
          <Button>
            <Plus className="size-4" aria-hidden /> Add expense
          </Button>
        </Link>
      </div>

      <section className="space-y-4 rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
          <button
            type="button"
            onClick={() => updateStatusFilter('')}
            className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              status === ''
                ? 'bg-primary text-white dark:text-bg'
                : 'bg-surface-2 text-muted hover:text-text'
            }`}
          >
            All
          </button>
          {DOC_STATUSES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => updateStatusFilter(st)}
              className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                status === st
                  ? 'bg-primary text-white dark:text-bg'
                  : 'bg-surface-2 text-muted hover:text-text'
              }`}
            >
              {DOC_STATUS_LABELS[st]}
            </button>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1 lg:col-span-2">
            <label htmlFor="expenses-search" className="block text-sm font-medium">
              Search
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
                aria-hidden
              />
              <input
                id="expenses-search"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search description, supplier, or eTIMS no…"
                className="h-10 w-full rounded-md border border-border bg-surface pr-3 pl-9 text-base text-text placeholder:text-muted"
              />
            </div>
          </div>

          <Select
            label="Supplier"
            value={supplierId}
            onChange={(e) => {
              setSupplierId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All suppliers</option>
            {(suppliersQuery.data?.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>

          <Select
            label="Category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value as ExpenseCategory | '');
              setPage(1);
            }}
          >
            <option value="">All categories</option>
            {EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-2 gap-2">
            <Input
              label="From"
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
            />
            <Input
              label="To"
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>

        {hasFilters && (
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        )}
      </section>

      {expensesQuery.isLoading ? (
        <TableSkeleton />
      ) : expensesQuery.isError ? (
        <ErrorBanner
          message={
            expensesQuery.error instanceof Error
              ? expensesQuery.error.message
              : 'Could not load expenses.'
          }
          onRetry={() => void expensesQuery.refetch()}
        />
      ) : expenses.length === 0 ? (
        <EmptyState
          Icon={Receipt}
          title={hasFilters ? 'No expenses match your filters' : 'No expenses recorded yet'}
          description={
            hasFilters
              ? 'Try widening your date range or clearing the filters.'
              : 'Record your first expense and attach payment proof or receipts to build an audit trail.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : (
              <Link to="/expenses/new">
                <Button>
                  <Plus className="size-4" aria-hidden /> Add expense
                </Button>
              </Link>
            )
          }
        />
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-border bg-surface md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-2/60 text-xs font-medium text-muted uppercase">
                  <th scope="col" className="px-4 py-3">Date</th>
                  <th scope="col" className="px-4 py-3">Supplier</th>
                  <th scope="col" className="px-4 py-3">Description</th>
                  <th scope="col" className="px-4 py-3">Category</th>
                  <th scope="col" className="px-4 py-3 text-right">Amount</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Documents</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {expenses.map((exp) => {
                  const proofCount = exp.attachmentCounts.PAYMENT_PROOF ?? 0;
                  const receiptCount = exp.attachmentCounts.RECEIPT ?? 0;
                  const otherCount = exp.attachmentCounts.OTHER ?? 0;
                  const totalDocs = proofCount + receiptCount + otherCount;

                  return (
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
                      <td className="px-4 py-3 font-medium text-text">{exp.supplier.name}</td>
                      <td className="max-w-xs truncate px-4 py-3 text-text">{exp.description}</td>
                      <td className="px-4 py-3 text-muted">{exp.category}</td>
                      <td className="money px-4 py-3 text-right font-medium whitespace-nowrap text-text">
                        {formatKes(exp.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill status={exp.docStatus} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 text-xs text-muted">
                          {proofCount > 0 && (
                            <span
                              title={`${proofCount} payment proof`}
                              className="inline-flex items-center gap-1 text-primary"
                            >
                              <FileCheck2 className="size-4" aria-hidden /> {proofCount}
                            </span>
                          )}
                          {receiptCount > 0 && (
                            <span
                              title={`${receiptCount} receipt`}
                              className="inline-flex items-center gap-1 text-text"
                            >
                              <FileText className="size-4" aria-hidden /> {receiptCount}
                            </span>
                          )}
                          {otherCount > 0 && (
                            <span
                              title={`${otherCount} other attachment`}
                              className="inline-flex items-center gap-1"
                            >
                              <Paperclip className="size-4" aria-hidden /> {otherCount}
                            </span>
                          )}
                          {totalDocs === 0 && <span>None</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {expenses.map((exp) => (
              <button
                key={exp.id}
                type="button"
                onClick={() => navigate(`/expenses/${exp.id}`)}
                className="block w-full cursor-pointer rounded-lg border border-border bg-surface p-4 text-left transition-colors hover:bg-surface-2/60"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-text">{exp.description}</p>
                    <p className="text-sm text-muted">
                      {exp.supplier.name} · {formatDate(exp.date)}
                    </p>
                  </div>
                  <p className="money shrink-0 font-semibold text-text">
                    {formatKes(exp.amount)}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <StatusPill status={exp.docStatus} />
                  <span className="text-xs text-muted">{exp.category}</span>
                </div>
              </button>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-sm text-muted">
              <span>
                Page {page} of {totalPages} ({total} expenses)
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
    </div>
  );
}
