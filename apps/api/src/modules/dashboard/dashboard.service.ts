import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  ActionQueueItem,
  ActionQueueNextAction,
  DashboardSummaryResponse,
  DashboardTrendPoint,
  TopRiskSupplierItem,
} from '@risiti/shared';
import Decimal from 'decimal.js';
import {
  ageDaysFromDate,
  monthBuckets,
  nairobiMonthRange,
  previousPeriod,
  validateDateRange,
} from '../../common/dates';
import { hasActiveVoucherStatus, hasRecordedPaymentProof } from '../../common/doc-status';
import { calcExposure } from '../../common/exposure';
import { PrismaService } from '../../prisma/prisma.service';

const ONBOARDING_STATUSES = new Set(['INFORMAL', 'PENDING', 'UNRESPONSIVE']);

function pctDelta(currentStr: string, previousStr: string): string | null {
  const curr = new Decimal(currentStr);
  const prev = new Decimal(previousStr);
  if (prev.isZero()) return null;
  return curr.minus(prev).div(prev).mul(100).toFixed(1, Decimal.ROUND_HALF_UP);
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  private resolveValidatedRange(from?: string, to?: string) {
    const defaultRange = nairobiMonthRange();
    const rawFrom = from ?? defaultRange.from;
    const rawTo = to ?? defaultRange.to;
    try {
      return validateDateRange(rawFrom, rawTo, 366);
    } catch (err) {
      throw new BadRequestException(
        err instanceof Error ? err.message : 'Invalid date range.',
      );
    }
  }

  private async getOrgTaxRate(orgId: string): Promise<string> {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { corporateTaxRate: true },
    });
    if (!org) {
      throw new NotFoundException('Organisation not found');
    }
    return org.corporateTaxRate.toString();
  }

  async getSummary(
    orgId: string,
    query: { from?: string; to?: string },
  ): Promise<DashboardSummaryResponse> {
    const range = this.resolveValidatedRange(query.from, query.to);
    const prevRange = previousPeriod(range.from, range.to);
    const prevValidated = validateDateRange(prevRange.from, prevRange.to, 366);
    const taxRate = await this.getOrgTaxRate(orgId);

    const [currentRows, previousRows] = await Promise.all([
      this.prisma.expense.findMany({
        where: {
          orgId,
          deletedAt: null,
          date: { gte: range.fromUtcDate, lte: range.toUtcDate },
        },
        select: {
          amount: true,
          docStatus: true,
          supplierId: true,
          supplier: { select: { status: true } },
        },
      }),
      this.prisma.expense.findMany({
        where: {
          orgId,
          deletedAt: null,
          date: { gte: prevValidated.fromUtcDate, lte: prevValidated.toUtcDate },
        },
        select: {
          amount: true,
          docStatus: true,
        },
      }),
    ]);

    const current = calcExposure(currentRows, taxRate);
    const previous = calcExposure(previousRows, taxRate);

    const onboardingSuppliers = new Set<string>();
    for (const row of currentRows) {
      if (row.docStatus !== 'COMPLIANT' && ONBOARDING_STATUSES.has(row.supplier.status)) {
        onboardingSuppliers.add(row.supplierId);
      }
    }

    const compliantPctPoints = new Decimal(current.compliantPct)
      .minus(previous.compliantPct)
      .toFixed(2, Decimal.ROUND_HALF_UP);

    return {
      ...current,
      from: range.from,
      to: range.to,
      previousFrom: prevRange.from,
      previousTo: prevRange.to,
      corporateTaxRate: taxRate,
      expenseCount: currentRows.length,
      suppliersNeedingOnboarding: onboardingSuppliers.size,
      previous,
      deltas: {
        totalPct: pctDelta(current.total, previous.total),
        compliantPctPoints,
        exposureAtRiskPct: pctDelta(current.exposureAtRisk, previous.exposureAtRisk),
        exposureDefensiblePct: pctDelta(
          current.exposureDefensible,
          previous.exposureDefensible,
        ),
      },
    };
  }

  async getTrend(orgId: string, months = 6): Promise<DashboardTrendPoint[]> {
    const count = Math.min(Math.max(months, 1), 12);
    const buckets = monthBuckets(count);
    const taxRate = await this.getOrgTaxRate(orgId);

    const firstRange = validateDateRange(buckets[0]!.from, buckets[buckets.length - 1]!.to, 400);
    const rows = await this.prisma.expense.findMany({
      where: {
        orgId,
        deletedAt: null,
        date: { gte: firstRange.fromUtcDate, lte: firstRange.toUtcDate },
      },
      select: {
        date: true,
        amount: true,
        docStatus: true,
      },
    });

    const grouped = new Map<string, Array<{ amount: typeof rows[number]['amount']; docStatus: typeof rows[number]['docStatus'] }>>();
    for (const bucket of buckets) {
      grouped.set(bucket.key, []);
    }
    for (const row of rows) {
      const monthKey = row.date.toISOString().slice(0, 7);
      const list = grouped.get(monthKey);
      if (list) {
        list.push({ amount: row.amount, docStatus: row.docStatus });
      }
    }

    return buckets.map((bucket) => {
      const metrics = calcExposure(grouped.get(bucket.key) ?? [], taxRate);
      return {
        month: bucket.label,
        atRiskExposure: metrics.exposureAtRisk,
        defensibleExposure: metrics.exposureDefensible,
        totalSpend: metrics.total,
        compliantPct: metrics.compliantPct,
      };
    });
  }

  async getTopRiskSuppliers(
    orgId: string,
    query: { from?: string; to?: string; limit?: number },
  ): Promise<TopRiskSupplierItem[]> {
    const range = this.resolveValidatedRange(query.from, query.to);
    const limit = query.limit ?? 5;

    const rows = await this.prisma.expense.findMany({
      where: {
        orgId,
        deletedAt: null,
        date: { gte: range.fromUtcDate, lte: range.toUtcDate },
        supplier: { deletedAt: null },
      },
      select: {
        supplierId: true,
        amount: true,
        docStatus: true,
        supplier: { select: { name: true } },
      },
    });

    const bySupplier = new Map<
      string,
      { name: string; atRisk: Decimal; compliant: Decimal; total: Decimal }
    >();

    for (const row of rows) {
      const amt = new Decimal(row.amount.toString());
      let acc = bySupplier.get(row.supplierId);
      if (!acc) {
        acc = {
          name: row.supplier.name,
          atRisk: new Decimal(0),
          compliant: new Decimal(0),
          total: new Decimal(0),
        };
        bySupplier.set(row.supplierId, acc);
      }
      acc.total = acc.total.plus(amt);
      if (row.docStatus === 'AT_RISK') {
        acc.atRisk = acc.atRisk.plus(amt);
      } else if (row.docStatus === 'COMPLIANT') {
        acc.compliant = acc.compliant.plus(amt);
      }
    }

    return Array.from(bySupplier.entries())
      .filter(([, acc]) => acc.atRisk.gt(0))
      .sort((a, b) => b[1].atRisk.comparedTo(a[1].atRisk))
      .slice(0, limit)
      .map(([supplierId, acc]) => ({
        supplierId,
        name: acc.name,
        atRiskAmount: acc.atRisk.toFixed(2, Decimal.ROUND_HALF_UP),
        totalSpend: acc.total.toFixed(2, Decimal.ROUND_HALF_UP),
        compliantShare: acc.total.isZero()
          ? '0.0000'
          : acc.compliant.div(acc.total).toFixed(4, Decimal.ROUND_HALF_UP),
      }));
  }

  async getActionQueue(orgId: string, limit = 10): Promise<ActionQueueItem[]> {
    const rows = await this.prisma.expense.findMany({
      where: {
        orgId,
        deletedAt: null,
        docStatus: 'AT_RISK',
        supplier: { deletedAt: null },
      },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
      take: limit,
      select: {
        id: true,
        date: true,
        description: true,
        amount: true,
        supplierId: true,
        supplier: {
          select: { name: true, kraPin: true, nationalId: true },
        },
        attachments: {
          where: { kind: 'PAYMENT_PROOF' },
          select: { id: true },
        },
        payments: {
          where: { status: 'RECORDED' },
          select: { mpesaReceipt: true },
        },
        vouchers: {
          where: { status: { in: ['ISSUED', 'ACCEPTED'] } },
          select: { status: true },
        },
      },
    });

    const now = new Date();
    return rows.map((row) => {
      const hasIdentity = Boolean(row.supplier.kraPin || row.supplier.nationalId);
      const hasPaymentProof = hasRecordedPaymentProof({
        recordedPayments: row.payments,
        hasPaymentProofAttachment: row.attachments.length > 0,
      });
      const hasVoucher = hasActiveVoucherStatus(row.vouchers);

      let nextAction: ActionQueueNextAction;
      if (!hasIdentity) {
        nextAction = 'Add supplier ID or KRA PIN';
      } else if (!hasPaymentProof) {
        nextAction = 'Record payment';
      } else if (!hasVoucher) {
        nextAction = 'Issue voucher';
      } else {
        nextAction = 'Add eTIMS invoice';
      }

      return {
        id: row.id,
        date: row.date.toISOString().slice(0, 10),
        supplierId: row.supplierId,
        supplierName: row.supplier.name,
        description: row.description,
        amount: new Decimal(row.amount.toString()).toFixed(2, Decimal.ROUND_HALF_UP),
        ageDays: ageDaysFromDate(row.date, now),
        nextAction,
      };
    });
  }
}
