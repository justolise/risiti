import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Minus,
  Plus,
  Receipt,
} from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ExposureTrendCard,
  SpendByStatusCard,
} from "../components/dashboard/DashboardCharts";
import { DisclaimerBanner } from "../components/ui/Banner";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorBanner } from "../components/ui/ErrorBanner";
import { Input } from "../components/ui/Input";
import { Skeleton, TableSkeleton } from "../components/ui/Skeleton";
import { useAuth } from "../lib/auth";
import { formatDate, formatKes } from "../lib/format";
import {
  useActionQueue,
  useDashboardSummary,
  useDashboardTrend,
  useTopRiskSuppliers,
} from "../lib/hooks/useDashboard";
import {
  getLast3MonthsRange,
  getLastMonthRange,
  getThisMonthRange,
} from "../lib/nairobi-dates";

type PresetId = "this-month" | "last-month" | "last-3-months" | "custom";

export default function DashboardPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const defaultRange = getThisMonthRange();
  const from = searchParams.get("from") ?? defaultRange.from;
  const to = searchParams.get("to") ?? defaultRange.to;

  const thisMonth = getThisMonthRange();
  const lastMonth = getLastMonthRange();
  const last3Months = getLast3MonthsRange();

  const inferredPreset: PresetId =
    from === thisMonth.from && to === thisMonth.to
      ? "this-month"
      : from === lastMonth.from && to === lastMonth.to
        ? "last-month"
        : from === last3Months.from && to === last3Months.to
          ? "last-3-months"
          : "custom";

  const [showCustom, setShowCustom] = useState(inferredPreset === "custom");

  const summaryQuery = useDashboardSummary(from, to);
  const trendQuery = useDashboardTrend(6);
  const topRiskQuery = useTopRiskSuppliers(from, to, 5);
  const actionQueueQuery = useActionQueue(10);

  function setRange(nextFrom: string, nextTo: string, custom = false) {
    setShowCustom(custom);
    setSearchParams({ from: nextFrom, to: nextTo });
  }

  const summary = summaryQuery.data;
  const isEmpty = summary && summary.expenseCount === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Hello, {user?.fullName.split(" ")[0]}
          </h1>
          <p className="text-sm text-muted">
            Track estimated tax exposure and resolve missing expense documents.
          </p>
        </div>

        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Date range presets"
        >
          <Button
            type="button"
            size="sm"
            variant={
              inferredPreset === "this-month" && !showCustom
                ? "primary"
                : "secondary"
            }
            onClick={() => setRange(thisMonth.from, thisMonth.to, false)}
          >
            This month
          </Button>
          <Button
            type="button"
            size="sm"
            variant={
              inferredPreset === "last-month" && !showCustom
                ? "primary"
                : "secondary"
            }
            onClick={() => setRange(lastMonth.from, lastMonth.to, false)}
          >
            Last month
          </Button>
          <Button
            type="button"
            size="sm"
            variant={
              inferredPreset === "last-3-months" && !showCustom
                ? "primary"
                : "secondary"
            }
            onClick={() => setRange(last3Months.from, last3Months.to, false)}
          >
            Last 3 months
          </Button>
          <Button
            type="button"
            size="sm"
            variant={
              showCustom || inferredPreset === "custom"
                ? "primary"
                : "secondary"
            }
            onClick={() => setShowCustom((prev) => !prev)}
          >
            Custom
          </Button>
        </div>
      </div>

      {showCustom && (
        <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-surface p-4 shadow-sm">
          <div className="w-44">
            <Input
              label="From"
              type="date"
              value={from}
              max={to}
              onChange={(e) => setRange(e.target.value, to, true)}
            />
          </div>
          <div className="w-44">
            <Input
              label="To"
              type="date"
              value={to}
              min={from}
              onChange={(e) => setRange(from, e.target.value, true)}
            />
          </div>
        </div>
      )}

      {summaryQuery.isError ? (
        <ErrorBanner
          message={
            summaryQuery.error instanceof Error
              ? summaryQuery.error.message
              : "Could not load dashboard summary."
          }
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : (
        <section
          aria-label="Key metrics"
          className="grid grid-cols-2 gap-4 lg:grid-cols-4"
        >
          {summaryQuery.isLoading || !summary ? (
            <>
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
              <Skeleton className="h-28" />
            </>
          ) : (
            <>
              <KpiCard
                label="Total spend"
                value={formatKes(summary.total)}
                deltaText={formatPctDelta(summary.deltas.totalPct)}
                deltaDirection={directionFromPct(summary.deltas.totalPct)}
              />
              <KpiCard
                label="Compliant by value"
                value={`${summary.compliantPct}%`}
                deltaText={formatPointDelta(summary.deltas.compliantPctPoints)}
                deltaDirection={directionFromPct(
                  summary.deltas.compliantPctPoints,
                )}
                positiveWhenUp
              />
              <KpiCard
                label="At-risk exposure (estimated)"
                value={formatKes(summary.exposureAtRisk)}
                valueTone="danger"
                deltaText={formatPctDelta(summary.deltas.exposureAtRiskPct)}
                deltaDirection={directionFromPct(
                  summary.deltas.exposureAtRiskPct,
                )}
                positiveWhenDown
              />
              <KpiCard
                label="Defensible exposure (estimated)"
                value={formatKes(summary.exposureDefensible)}
                valueTone="warning"
                deltaText={formatPctDelta(summary.deltas.exposureDefensiblePct)}
                deltaDirection={directionFromPct(
                  summary.deltas.exposureDefensiblePct,
                )}
                positiveWhenDown
              />
            </>
          )}
        </section>
      )}

      {isEmpty ? (
        <EmptyState
          Icon={Receipt}
          title="Add your first expense to see your tax exposure."
          description="Record expenses with your informal suppliers to track missing documents and estimated corporate tax exposure."
          action={
            <Link to="/expenses/new">
              <Button>
                <Plus className="size-4" aria-hidden /> Add your first expense
              </Button>
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-3">
            <ExposureTrendCard
              data={trendQuery.data}
              isLoading={trendQuery.isLoading}
              isError={trendQuery.isError}
              onRetry={() => void trendQuery.refetch()}
            />
            <SpendByStatusCard
              summary={summary}
              isLoading={summaryQuery.isLoading}
              isError={summaryQuery.isError}
              onRetry={() => void summaryQuery.refetch()}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <section className="rounded-lg border border-border bg-surface p-5 shadow-sm lg:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-text">
                    Action queue
                  </h2>
                  <p className="text-xs text-muted">
                    Oldest at-risk expenses and the next step needed for audit
                    support
                  </p>
                </div>
                <Link
                  to="/expenses?status=AT_RISK"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  View all at risk
                </Link>
              </div>

              {actionQueueQuery.isLoading ? (
                <div className="mt-4">
                  <TableSkeleton rows={4} />
                </div>
              ) : actionQueueQuery.isError ? (
                <div className="mt-4">
                  <ErrorBanner
                    message="Could not load action queue."
                    onRetry={() => void actionQueueQuery.refetch()}
                  />
                </div>
              ) : (actionQueueQuery.data?.length ?? 0) === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted">
                  No at-risk expenses waiting for action.
                </p>
              ) : (
                <>
                  <div className="mt-4 hidden overflow-x-auto sm:block">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-border text-xs text-muted uppercase">
                          <th scope="col" className="py-2 pr-3">Date</th>
                          <th scope="col" className="px-3 py-2">Supplier</th>
                          <th scope="col" className="px-3 py-2">Description</th>
                          <th scope="col" className="px-3 py-2 text-right">Amount</th>
                          <th scope="col" className="px-3 py-2 text-right">Age</th>
                          <th scope="col" className="py-2 pl-3 text-right">Next action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {actionQueueQuery.data!.map((item) => (
                          <tr key={item.id}>
                            <td className="py-2.5 pr-3 whitespace-nowrap text-muted">
                              {formatDate(item.date)}
                            </td>
                            <td className="px-3 py-2.5 font-medium text-text">
                              {item.supplierName}
                            </td>
                            <td className="max-w-50 truncate px-3 py-2.5 text-muted">
                              {item.description}
                            </td>
                            <td className="money px-3 py-2.5 text-right font-medium text-text">
                              {formatKes(item.amount)}
                            </td>
                            <td className="px-3 py-2.5 text-right whitespace-nowrap text-muted">
                              {item.ageDays}d
                            </td>
                            <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                              <Link
                                to={`/expenses/${item.id}`}
                                className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-surface-2 px-2.5 text-xs font-medium text-text hover:bg-primary-soft hover:text-primary"
                              >
                                {item.nextAction}{" "}
                                <ArrowRight className="size-3" aria-hidden />
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <ul className="mt-4 space-y-3 sm:hidden">
                    {actionQueueQuery.data!.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-lg border border-border bg-surface-2/40 p-3.5 text-sm"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-medium text-text">
                              {item.supplierName}
                            </p>
                            <p className="text-xs text-muted">
                              {formatDate(item.date)} · {item.ageDays}d old
                            </p>
                          </div>
                          <p className="money font-bold text-text">
                            {formatKes(item.amount)}
                          </p>
                        </div>
                        <p className="mt-1 text-xs text-muted">
                          {item.description}
                        </p>
                        <Link
                          to={`/expenses/${item.id}`}
                          className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1 rounded-md border border-border bg-surface text-xs font-medium text-primary"
                        >
                          {item.nextAction}{" "}
                          <ArrowRight className="size-3.5" aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <section className="rounded-lg border border-border bg-surface p-5 shadow-sm">
              <h2 className="text-lg font-semibold text-text">
                Top-risk suppliers
              </h2>
              <p className="text-xs text-muted">
                Highest at-risk spend in selected period
              </p>

              {topRiskQuery.isLoading ? (
                <div className="mt-4 space-y-3">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              ) : topRiskQuery.isError ? (
                <div className="mt-4">
                  <ErrorBanner
                    message="Could not load top-risk suppliers."
                    onRetry={() => void topRiskQuery.refetch()}
                  />
                </div>
              ) : (topRiskQuery.data?.length ?? 0) === 0 ? (
                <p className="mt-4 rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted">
                  No suppliers with at-risk spend in this period.
                </p>
              ) : (
                <ul className="mt-4 space-y-4">
                  {topRiskQuery.data!.map((sup) => {
                    const compliantPct = Math.round(
                      Number(sup.compliantShare) * 100,
                    );
                    return (
                      <li key={sup.supplierId} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-sm">
                          <Link
                            to={`/suppliers/${sup.supplierId}`}
                            className="truncate font-medium text-text hover:text-primary hover:underline"
                          >
                            {sup.name}
                          </Link>
                          <span className="money shrink-0 font-semibold text-danger">
                            {formatKes(sup.atRiskAmount)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
                          <div
                            className="h-full rounded-full bg-success"
                            style={{ width: `${compliantPct}%` }}
                          />
                        </div>
                        <p className="flex justify-between text-xs text-muted">
                          <span>{compliantPct}% eTIMS compliant</span>
                          <span className="money">
                            of {formatKes(sup.totalSpend)}
                          </span>
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      <DisclaimerBanner />
    </div>
  );
}

type Direction = "up" | "down" | "flat";

function directionFromPct(val: string | null): Direction {
  if (val === null) return "flat";
  const n = Number(val);
  if (n > 0) return "up";
  if (n < 0) return "down";
  return "flat";
}

function formatPctDelta(val: string | null): string {
  if (val === null) return "No prior period data";
  const n = Number(val);
  const sign = n > 0 ? "+" : "";
  return `${sign}${val}% vs prev. period`;
}

function formatPointDelta(val: string | null): string {
  if (val === null) return "No prior period data";
  const n = Number(val);
  const sign = n > 0 ? "+" : "";
  return `${sign}${val} pts vs prev. period`;
}

function KpiCard({
  label,
  value,
  valueTone = "default",
  deltaText,
  deltaDirection,
  positiveWhenUp = false,
  positiveWhenDown = false,
}: {
  label: string;
  value: string;
  valueTone?: "default" | "danger" | "warning";
  deltaText: string;
  deltaDirection: Direction;
  positiveWhenUp?: boolean;
  positiveWhenDown?: boolean;
}) {
  const valueClass =
    valueTone === "danger"
      ? "text-danger"
      : valueTone === "warning"
        ? "text-warning"
        : "text-text";

  let deltaClass = "text-muted";
  if (deltaDirection === "up") {
    deltaClass = positiveWhenUp
      ? "text-success"
      : positiveWhenDown
        ? "text-danger"
        : "text-muted";
  } else if (deltaDirection === "down") {
    deltaClass = positiveWhenDown
      ? "text-success"
      : positiveWhenUp
        ? "text-danger"
        : "text-muted";
  }

  return (
    <div className="rounded-lg border border-border bg-surface p-4 shadow-sm">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={`money mt-1.5 text-xl font-bold sm:text-2xl ${valueClass}`}>
        {value}
      </p>
      <p className={`mt-2 flex items-center gap-1 text-xs ${deltaClass}`}>
        {deltaDirection === "up" ? (
          <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />
        ) : deltaDirection === "down" ? (
          <ArrowDownRight className="size-3.5 shrink-0" aria-hidden />
        ) : (
          <Minus className="size-3.5 shrink-0" aria-hidden />
        )}
        <span>{deltaText}</span>
      </p>
    </div>
  );
}
