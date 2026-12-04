import { Table2, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardSummaryResponse, DashboardTrendPoint } from '../../lib/doc-status';
import { formatKes } from '../../lib/format';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Skeleton } from '../ui/Skeleton';

export function ExposureTrendCard({
  data,
  isLoading,
  isError,
  onRetry,
}: {
  data: DashboardTrendPoint[] | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const [asTable, setAsTable] = useState(false);

  const chartData = (data ?? []).map((point) => ({
    month: point.month,
    atRisk: Number(point.atRiskExposure),
    defensible: Number(point.defensibleExposure),
    totalSpend: point.totalSpend,
    compliantPct: point.compliantPct,
  }));

  return (
    <section className="rounded-lg border border-border bg-surface p-5 shadow-sm lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-text">Exposure trend</h2>
          <p className="text-xs text-muted">
            Estimated monthly tax exposure over the past 6 months (KES)
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setAsTable((prev) => !prev)}
        >
          {asTable ? (
            <>
              <TrendingUp className="size-3.5" aria-hidden /> View as chart
            </>
          ) : (
            <>
              <Table2 className="size-3.5" aria-hidden /> View as table
            </>
          )}
        </Button>
      </div>

      {isLoading ? (
        <Skeleton className="mt-4 h-64 w-full" />
      ) : isError ? (
        <div className="mt-4">
          <ErrorBanner message="Could not load exposure trend." onRetry={onRetry} />
        </div>
      ) : asTable ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted uppercase">
                <th scope="col" className="py-2 pr-3">Month</th>
                <th scope="col" className="px-3 py-2 text-right">Total spend</th>
                <th scope="col" className="px-3 py-2 text-right">Compliant %</th>
                <th scope="col" className="px-3 py-2 text-right">Est. defensible</th>
                <th scope="col" className="py-2 pl-3 text-right">Est. at-risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(data ?? []).map((row) => (
                <tr key={row.month}>
                  <td className="py-2 pr-3 font-medium text-text">{row.month}</td>
                  <td className="money px-3 py-2 text-right">{formatKes(row.totalSpend)}</td>
                  <td className="money px-3 py-2 text-right">{row.compliantPct}%</td>
                  <td className="money px-3 py-2 text-right text-warning">
                    {formatKes(row.defensibleExposure)}
                  </td>
                  <td className="money py-2 pl-3 text-right text-danger">
                    {formatKes(row.atRiskExposure)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          className="mt-4 h-64 w-full"
          role="img"
          aria-label="Six month area chart showing estimated at-risk and defensible tax exposure"
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-chart-grid)" />
              <XAxis
                dataKey="month"
                stroke="var(--color-chart-axis)"
                tick={{ fontSize: 12 }}
              />
              <YAxis
                stroke="var(--color-chart-axis)"
                tick={{ fontSize: 12 }}
                tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
              />
              <Tooltip
                formatter={(value) => formatKes(Number(value ?? 0))}
                contentStyle={{
                  backgroundColor: 'var(--color-surface)',
                  borderColor: 'var(--color-border)',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
              <Area
                type="monotone"
                dataKey="defensible"
                name="Estimated defensible"
                stackId="1"
                stroke="var(--color-chart-supported)"
                fill="var(--color-chart-supported)"
                fillOpacity={0.28}
              />
              <Area
                type="monotone"
                dataKey="atRisk"
                name="Estimated at-risk"
                stackId="1"
                stroke="var(--color-chart-risk)"
                fill="var(--color-chart-risk)"
                fillOpacity={0.38}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}

export function SpendByStatusCard({
  summary,
  isLoading,
  isError,
  onRetry,
}: {
  summary: DashboardSummaryResponse | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const [asTable, setAsTable] = useState(false);

  const slices = summary
    ? [
        {
          name: 'eTIMS verified',
          value: Number(summary.compliantValue),
          formatted: formatKes(summary.compliantValue),
          color: 'var(--color-chart-compliant)',
        },
        {
          name: 'Supported, no eTIMS',
          value: Number(summary.supportedValue),
          formatted: formatKes(summary.supportedValue),
          color: 'var(--color-chart-supported)',
        },
        {
          name: 'Needs documents',
          value: Number(summary.atRiskValue),
          formatted: formatKes(summary.atRiskValue),
          color: 'var(--color-chart-risk)',
        },
      ]
    : [];

  const nonZeroSlices = slices.filter((s) => s.value > 0);

  return (
    <section className="rounded-lg border border-border bg-surface p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-text">Spend by status</h2>
          <p className="text-xs text-muted">Breakdown of KES value by audit readiness</p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setAsTable((prev) => !prev)}
        >
          {asTable ? 'View as chart' : 'View as table'}
        </Button>
      </div>

      {isLoading ? (
        <Skeleton className="mt-4 h-64 w-full" />
      ) : isError ? (
        <div className="mt-4">
          <ErrorBanner message="Could not load status breakdown." onRetry={onRetry} />
        </div>
      ) : asTable || nonZeroSlices.length === 0 ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted uppercase">
                <th scope="col" className="py-2 pr-3">Status</th>
                <th scope="col" className="py-2 pl-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {slices.map((s) => (
                <tr key={s.name}>
                  <td className="flex items-center gap-2 py-2.5 pr-3 text-text">
                    <span
                      className="inline-block size-2.5 rounded-full"
                      style={{ backgroundColor: s.color }}
                      aria-hidden
                    />
                    {s.name}
                  </td>
                  <td className="money py-2.5 pl-3 text-right font-medium">{s.formatted}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <div
            className="h-44 w-full"
            role="img"
            aria-label="Donut chart splitting spend across compliant, supported, and at-risk statuses"
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={nonZeroSlices}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={72}
                  paddingAngle={2}
                >
                  {nonZeroSlices.map((slice) => (
                    <Cell key={slice.name} fill={slice.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => formatKes(Number(value ?? 0))}
                  contentStyle={{
                    backgroundColor: 'var(--color-surface)',
                    borderColor: 'var(--color-border)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="space-y-1.5 text-xs">
            {slices.map((s) => (
              <li key={s.name} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-muted">
                  <span
                    className="inline-block size-2.5 rounded-full"
                    style={{ backgroundColor: s.color }}
                    aria-hidden
                  />
                  {s.name}
                </span>
                <span className="money font-medium text-text">{s.formatted}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
