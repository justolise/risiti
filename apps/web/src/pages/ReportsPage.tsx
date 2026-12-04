import { Download, FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { DisclaimerBanner } from '../components/ui/Banner';
import { Button } from '../components/ui/Button';
import { ErrorBanner } from '../components/ui/ErrorBanner';
import { Input } from '../components/ui/Input';
import { Skeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/Toast';
import { formatKes } from '../lib/format';
import { downloadExposureCsv, useExposureReportPreview } from '../lib/hooks/useReports';
import { getThisMonthRange } from '../lib/nairobi-dates';

const CSV_COLUMNS_GUIDE: ReadonlyArray<{ name: string; desc: string }> = [
  { name: 'Date & Supplier', desc: 'Purchase date, supplier name, and supplier KRA PIN.' },
  { name: 'Category & Description', desc: 'Expense classification and description text (CSV-safe).' },
  { name: 'Amount (KES)', desc: 'Gross purchase amount recorded.' },
  { name: 'Status & Estimated exposure', desc: 'Document status and estimated corporate tax exposure.' },
  { name: 'Proof references', desc: 'Active voucher number, M-Pesa receipt code(s), and eTIMS invoice number.' },
];

export default function ReportsPage() {
  const toast = useToast();
  const initialRange = getThisMonthRange();
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [downloading, setDownloading] = useState(false);

  const previewQuery = useExposureReportPreview(from, to);

  async function handleDownload() {
    setDownloading(true);
    try {
      await downloadExposureCsv(from, to);
      toast.success('Exposure CSV downloaded.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not download report.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Reports</h1>
        <p className="text-sm text-muted">
          Export audit-ready schedules of expenses, proof documents, and estimated tax exposure.
        </p>
      </div>

      <section className="rounded-lg border border-border bg-surface p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="size-5 text-primary" aria-hidden />
              <h2 className="text-xl font-semibold text-text">Exposure report</h2>
            </div>
            <p className="text-sm text-muted">
              Format: UTF-8 CSV with Excel BOM and a final totals row (max 366 days / 10,000 rows).
            </p>
          </div>

          <Button
            type="button"
            loading={downloading}
            disabled={!from || !to || from > to}
            onClick={() => void handleDownload()}
          >
            <Download className="size-4" aria-hidden /> Download CSV
          </Button>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-4">
          <div className="w-48">
            <Input
              label="From date"
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div className="w-48">
            <Input
              label="To date"
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-5">
          {previewQuery.isLoading ? (
            <Skeleton className="h-20 w-full" />
          ) : previewQuery.isError ? (
            <ErrorBanner
              message={
                previewQuery.error instanceof Error
                  ? previewQuery.error.message
                  : 'Could not preview report totals.'
              }
              onRetry={() => void previewQuery.refetch()}
            />
          ) : previewQuery.data ? (
            <dl className="grid gap-4 rounded-lg bg-surface-2/60 p-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs font-medium text-muted uppercase">Matching expenses</dt>
                <dd className="money mt-1 text-lg font-bold text-text">
                  {previewQuery.data.totals.rowCount}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted uppercase">Total spend</dt>
                <dd className="money mt-1 text-lg font-bold text-text">
                  {formatKes(previewQuery.data.totals.amount)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted uppercase">
                  Estimated non-compliant exposure
                </dt>
                <dd className="money mt-1 text-lg font-bold text-warning">
                  {formatKes(previewQuery.data.totals.estimatedExposure)}
                </dd>
              </div>
            </dl>
          ) : null}
        </div>

        <div className="mt-6 border-t border-border pt-4">
          <h3 className="text-sm font-semibold text-text">Columns included in the CSV export</h3>
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            {CSV_COLUMNS_GUIDE.map((col) => (
              <div key={col.name}>
                <dt className="font-medium text-text">{col.name}</dt>
                <dd className="text-xs text-muted">{col.desc}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <DisclaimerBanner />
    </div>
  );
}
