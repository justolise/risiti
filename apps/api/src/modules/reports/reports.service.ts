import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { ExposureReportResponse, ExposureReportRow } from '@risiti/shared';
import Decimal from 'decimal.js';
import { toCsv, type CsvColumn } from '../../common/csv';
import { nairobiMonthRange, validateDateRange } from '../../common/dates';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

const MAX_REPORT_ROWS = 10_000;

interface CsvExportRow {
  date: string;
  supplierName: string;
  supplierKraPin: string;
  category: string;
  description: string;
  amount: string;
  docStatus: string;
  estimatedExposure: string;
  voucherNumber: string;
  mpesaCodes: string;
  etimsInvoiceNo: string;
}

const EXPOSURE_CSV_COLUMNS: ReadonlyArray<CsvColumn<CsvExportRow>> = [
  { header: 'Date', key: 'date' },
  { header: 'Supplier', key: 'supplierName' },
  { header: 'Supplier KRA PIN', key: 'supplierKraPin' },
  { header: 'Category', key: 'category' },
  { header: 'Description', key: 'description' },
  { header: 'Amount (KES)', key: 'amount', numeric: true },
  { header: 'Status', key: 'docStatus' },
  { header: 'Estimated exposure (KES)', key: 'estimatedExposure', numeric: true },
  { header: 'Voucher number', key: 'voucherNumber' },
  { header: 'M-Pesa code(s)', key: 'mpesaCodes' },
  { header: 'eTIMS invoice number', key: 'etimsInvoiceNo' },
];

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  async generateExposureReport(params: {
    orgId: string;
    userId: string;
    from?: string;
    to?: string;
    format?: 'csv' | 'json';
    ip?: string | null;
  }): Promise<
    | { format: 'json'; data: ExposureReportResponse }
    | { format: 'csv'; fileName: string; buffer: Buffer }
  > {
    const defaultRange = nairobiMonthRange();
    let range: ReturnType<typeof validateDateRange>;
    try {
      range = validateDateRange(
        params.from ?? defaultRange.from,
        params.to ?? defaultRange.to,
        366,
      );
    } catch (err) {
      throw new BadRequestException(
        err instanceof Error ? err.message : 'Invalid date range.',
      );
    }

    const org = await this.prisma.organization.findUnique({
      where: { id: params.orgId },
      select: { corporateTaxRate: true },
    });
    if (!org) {
      throw new NotFoundException('Organisation not found');
    }

    const rawRows = await this.prisma.expense.findMany({
      where: {
        orgId: params.orgId,
        deletedAt: null,
        date: { gte: range.fromUtcDate, lte: range.toUtcDate },
      },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
      take: MAX_REPORT_ROWS + 1,
      select: {
        date: true,
        category: true,
        description: true,
        amount: true,
        docStatus: true,
        etimsInvoiceNo: true,
        supplier: {
          select: { name: true, kraPin: true },
        },
        vouchers: {
          where: { status: { in: ['ISSUED', 'ACCEPTED'] } },
          orderBy: { issuedAt: 'desc' },
          take: 1,
          select: { number: true },
        },
        payments: {
          where: { status: 'RECORDED', mpesaReceipt: { not: null } },
          orderBy: { paidAt: 'asc' },
          select: { mpesaReceipt: true },
        },
      },
    });

    if (rawRows.length > MAX_REPORT_ROWS) {
      throw new BadRequestException(
        `This report has more than ${MAX_REPORT_ROWS.toLocaleString()} rows. Narrow your date range and try again.`,
      );
    }

    const rate = new Decimal(org.corporateTaxRate.toString());
    let totalAmount = new Decimal(0);
    let totalExposure = new Decimal(0);

    const rows: ExposureReportRow[] = rawRows.map((row) => {
      const amountDec = new Decimal(row.amount.toString());
      const exposureDec =
        row.docStatus === 'COMPLIANT'
          ? new Decimal(0)
          : new Decimal(amountDec.mul(rate).toFixed(2, Decimal.ROUND_HALF_UP));

      totalAmount = totalAmount.plus(amountDec);
      totalExposure = totalExposure.plus(exposureDec);

      const mpesaList = Array.from(
        new Set(
          row.payments
            .map((p) => p.mpesaReceipt)
            .filter((code): code is string => Boolean(code && code.trim().length > 0)),
        ),
      );

      return {
        date: row.date.toISOString().slice(0, 10),
        supplierName: row.supplier.name,
        supplierKraPin: row.supplier.kraPin ?? '',
        category: row.category,
        description: row.description,
        amount: amountDec.toFixed(2, Decimal.ROUND_HALF_UP),
        docStatus: row.docStatus,
        estimatedExposure: exposureDec.toFixed(2, Decimal.ROUND_HALF_UP),
        voucherNumber: row.vouchers[0]?.number ?? '',
        mpesaCodes: mpesaList.join('; '),
        etimsInvoiceNo: row.etimsInvoiceNo ?? '',
      };
    });

    const format = params.format ?? 'json';
    const totals = {
      amount: totalAmount.toFixed(2, Decimal.ROUND_HALF_UP),
      estimatedExposure: totalExposure.toFixed(2, Decimal.ROUND_HALF_UP),
      rowCount: rows.length,
    };

    if (this.audit) {
      await this.audit.log({
        orgId: params.orgId,
        actorType: 'USER',
        actorId: params.userId,
        action: 'REPORT_EXPORTED',
        entity: 'Report',
        entityId: params.orgId,
        after: {
          format,
          from: range.from,
          to: range.to,
          rowCount: rows.length,
        },
        ip: params.ip ?? null,
      });
    }

    if (format === 'json') {
      return {
        format: 'json',
        data: {
          from: range.from,
          to: range.to,
          corporateTaxRate: rate.toFixed(4, Decimal.ROUND_HALF_UP),
          rows,
          totals,
        },
      };
    }

    const csvRows: CsvExportRow[] = [
      ...rows,
      {
        date: '',
        supplierName: 'TOTAL',
        supplierKraPin: '',
        category: '',
        description: `${rows.length} expenses`,
        amount: totals.amount,
        docStatus: '',
        estimatedExposure: totals.estimatedExposure,
        voucherNumber: '',
        mpesaCodes: '',
        etimsInvoiceNo: '',
      },
    ];

    const csvBody = toCsv(EXPOSURE_CSV_COLUMNS, csvRows);
    const buffer = Buffer.from(`\uFEFF${csvBody}`, 'utf8');
    return {
      format: 'csv',
      fileName: `risiti-exposure-${range.from}-${range.to}.csv`,
      buffer,
    };
  }
}
