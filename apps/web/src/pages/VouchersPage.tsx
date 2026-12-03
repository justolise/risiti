import { Download, FileText } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { TableSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/Toast';
import { VoucherStatusBadge } from '../components/ui/VoucherStatusBadge';
import { openVoucherPdf } from '../lib/api';
import {
  VOUCHER_STATUSES,
  VOUCHER_STATUS_LABELS,
  type VoucherListItem,
  type VoucherStatus,
} from '../lib/doc-status';
import { formatDate, formatKes } from '../lib/format';
import { useSuppliers } from '../lib/hooks/useSuppliers';
import { useVouchers } from '../lib/hooks/useVouchers';

export default function VouchersPage() {
  const toast = useToast();
  const [status, setStatus] = useState<VoucherStatus | ''>('');
  const [supplierId, setSupplierId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const pageSize = 25;
  const suppliersQuery = useSuppliers({ pageSize: 100 });
  const vouchersQuery = useVouchers({ status, supplierId, from, to, page, pageSize });

  const vouchers = vouchersQuery.data?.data ?? [];
  const total = vouchersQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const hasFilters = Boolean(status || supplierId || from || to);

  function clearFilters() {
    setStatus('');
    setSupplierId('');
    setFrom('');
    setTo('');
    setPage(1);
  }

  async function handleDownload(v: VoucherListItem) {
    try {
      await openVoucherPdf(v.id, v.number);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not download voucher PDF.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Vouchers</h1>
          <p className="text-sm text-muted">
            Payment vouchers issued for supplier expenses with withholding tax breakdown.
          </p>
        </div>
      </div>

      <section className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Select
          label="Status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as VoucherStatus | '');
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          {VOUCHER_STATUSES.map((st) => (
            <option key={st} value={st}>
              {VOUCHER_STATUS_LABELS[st]}
            </option>
          ))}
        </Select>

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

        {hasFilters && (
          <div className="flex justify-end sm:col-span-2 lg:col-span-4">
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        )}
      </section>

      {vouchersQuery.isLoading ? (
        <TableSkeleton />
      ) : vouchersQuery.isError ? (
        <ErrorBanner
          message={
            vouchersQuery.error instanceof Error
              ? vouchersQuery.error.message
              : 'Could not load vouchers.'
          }
          onRetry={() => void vouchersQuery.refetch()}
        />
      ) : vouchers.length === 0 ? (
        <EmptyState
          Icon={FileText}
          title={hasFilters ? 'No vouchers match your filters' : 'No vouchers issued yet'}
          description={
            hasFilters
              ? 'Try clearing your filters to see all vouchers.'
              : 'Open an expense and issue a payment voucher from its Voucher tab.'
          }
          action={
            hasFilters ? (
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : (
              <Link to="/expenses">
                <Button>Go to expenses</Button>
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
                  <th scope="col" className="px-4 py-3">Number</th>
                  <th scope="col" className="px-4 py-3">Supplier</th>
                  <th scope="col" className="px-4 py-3">Expense</th>
                  <th scope="col" className="px-4 py-3 text-right">Gross</th>
                  <th scope="col" className="px-4 py-3 text-right">WHT</th>
                  <th scope="col" className="px-4 py-3 text-right">Net</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Issued</th>
                  <th scope="col" className="px-4 py-3 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {vouchers.map((v) => {
                  const voided = v.status === 'VOIDED';
                  return (
                    <tr key={v.id} className="transition-colors hover:bg-surface-2/40">
                      <td className="px-4 py-3 font-mono font-medium">
                        <Link
                          to={`/expenses/${v.expenseId}`}
                          className={`hover:underline ${
                            voided ? 'line-through text-muted' : 'text-primary'
                          }`}
                        >
                          {v.number}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-medium text-text">{v.supplier.name}</td>
                      <td className="max-w-xs truncate px-4 py-3 text-muted">
                        <Link to={`/expenses/${v.expenseId}`} className="hover:text-text">
                          {v.expense.description}
                        </Link>
                      </td>
                      <td className="money px-4 py-3 text-right text-text">
                        {formatKes(v.grossAmount)}
                      </td>
                      <td className="money px-4 py-3 text-right text-muted">
                        {formatKes(v.whtAmount)}
                      </td>
                      <td className="money px-4 py-3 text-right font-semibold text-text">
                        {formatKes(v.netPayable)}
                      </td>
                      <td className="px-4 py-3">
                        <VoucherStatusBadge status={v.status} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-muted">
                        {formatDate(v.issuedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={!v.hasPdf}
                          aria-label={`Download PDF for ${v.number}`}
                          onClick={() => void handleDownload(v)}
                        >
                          <Download className="size-4" aria-hidden />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-3 md:hidden">
            {vouchers.map((v) => {
              const voided = v.status === 'VOIDED';
              return (
                <div
                  key={v.id}
                  className="space-y-3 rounded-lg border border-border bg-surface p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        to={`/expenses/${v.expenseId}`}
                        className={`font-mono font-semibold ${
                          voided ? 'line-through text-muted' : 'text-primary'
                        }`}
                      >
                        {v.number}
                      </Link>
                      <p className="text-sm font-medium text-text">{v.supplier.name}</p>
                      <p className="text-xs text-muted">{v.expense.description}</p>
                    </div>
                    <VoucherStatusBadge status={v.status} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted">
                    <span>
                      Net: <strong className="money text-text">{formatKes(v.netPayable)}</strong> (WHT{' '}
                      {formatKes(v.whtAmount)})
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!v.hasPdf}
                      onClick={() => void handleDownload(v)}
                    >
                      <Download className="size-3.5" aria-hidden /> PDF
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-sm text-muted">
              <span>
                Page {page} of {totalPages} ({total} vouchers)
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
