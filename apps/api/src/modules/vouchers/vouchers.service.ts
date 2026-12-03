import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  PaginatedResult,
  VoucherItem,
  VoucherListItem,
  VoucherPreview,
} from '@risiti/shared';
import Decimal from 'decimal.js';
import type { Readable } from 'node:stream';
import { toMoneyString } from '../../common/money';
import { formatVoucherNumber } from '../../common/voucher-number';
import { calcWht } from '../../common/wht';
import { PrismaService } from '../../prisma/prisma.service';
import { ExpensesService } from '../expenses/expenses.service';
import { STORAGE_SERVICE, type StorageService } from '../storage/storage.interface';
import type { ListVouchersQueryDto } from './dto/voucher.dto';
import { generateVoucherPdf } from './voucher-pdf';

type VoucherRow = Prisma.VoucherGetPayload<Record<string, never>>;
type VoucherWithExpense = Prisma.VoucherGetPayload<{
  include: {
    expense: {
      select: {
        id: true;
        description: true;
        date: true;
        category: true;
        supplier: { select: { id: true; name: true } };
      };
    };
  };
}>;

export type VoucherPdfAccessResult =
  | {
      mode: 'stream';
      stream: Readable;
      fileName: string;
    }
  | {
      mode: 'url';
      url: string;
      fileName: string;
    };

@Injectable()
export class VouchersService {
  private readonly logger = new Logger(VouchersService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly expensesService: ExpensesService,
  ) {}

  private toItem(row: VoucherRow): VoucherItem {
    return {
      id: row.id,
      expenseId: row.expenseId,
      number: row.number,
      status: row.status,
      grossAmount: toMoneyString(row.grossAmount.toString()),
      whtRate: new Decimal(row.whtRate.toString()).toFixed(4),
      whtAmount: toMoneyString(row.whtAmount.toString()),
      netPayable: toMoneyString(row.netPayable.toString()),
      hasPdf: Boolean(row.pdfKey),
      issuedAt: row.issuedAt.toISOString(),
      acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
      acceptedByName: row.acceptedByName,
      voidedAt: row.voidedAt ? row.voidedAt.toISOString() : null,
      voidReason: row.voidReason,
    };
  }

  private toListItem(row: VoucherWithExpense): VoucherListItem {
    return {
      ...this.toItem(row),
      supplier: {
        id: row.expense.supplier.id,
        name: row.expense.supplier.name,
      },
      expense: {
        id: row.expense.id,
        description: row.expense.description,
        date: row.expense.date.toISOString().slice(0, 10),
        category: row.expense.category,
      },
    };
  }

  async preview(orgId: string, expenseId: string): Promise<VoucherPreview> {
    const expense = await this.prisma.expense.findFirst({
      where: { id: expenseId, orgId, deletedAt: null },
      include: {
        supplier: { select: { kraPin: true, nationalId: true } },
        payments: { where: { status: 'RECORDED' }, select: { id: true } },
      },
    });
    if (!expense) {
      throw new NotFoundException('Expense not found');
    }

    const whtRule = await this.prisma.whtRate.findFirst({
      where: { orgId, category: expense.category },
      select: { rate: true, thresholdKes: true },
    });

    const rate = whtRule ? whtRule.rate.toString() : '0.0000';
    const threshold = whtRule ? whtRule.thresholdKes.toString() : '0.00';
    const calc = calcWht(expense.amount.toString(), rate, threshold);

    const warnings: string[] = [];
    if (!expense.supplier.kraPin && !expense.supplier.nationalId) {
      warnings.push('Supplier has no KRA PIN or national ID on file.');
    }
    if (expense.payments.length === 0) {
      warnings.push('No payment has been recorded for this expense yet.');
    }

    return {
      grossAmount: calc.gross.toFixed(2),
      whtRate: new Decimal(rate).toFixed(4),
      whtAmount: calc.wht.toFixed(2),
      netPayable: calc.net.toFixed(2),
      warnings,
    };
  }

  private async renderAndStorePdf(orgId: string, voucherId: string): Promise<string> {
    const voucher = await this.prisma.voucher.findFirst({
      where: { id: voucherId, orgId },
      include: {
        org: { select: { name: true } },
        expense: {
          include: {
            supplier: { select: { name: true, phone: true, kraPin: true, nationalId: true } },
            payments: {
              where: { status: 'RECORDED' },
              orderBy: { paidAt: 'asc' },
            },
          },
        },
      },
    });
    if (!voucher) {
      throw new NotFoundException('Voucher not found');
    }

    const pdfBuffer = await generateVoucherPdf({
      orgName: voucher.org.name,
      voucherNumber: voucher.number,
      issuedAt: voucher.issuedAt,
      supplierName: voucher.expense.supplier.name,
      supplierPhone: voucher.expense.supplier.phone,
      supplierKraPin: voucher.expense.supplier.kraPin,
      supplierHasNationalId: Boolean(voucher.expense.supplier.nationalId),
      expenseDescription: voucher.expense.description,
      expenseCategory: voucher.expense.category,
      expenseDate: voucher.expense.date,
      grossAmount: voucher.grossAmount.toString(),
      whtRate: voucher.whtRate.toString(),
      whtAmount: voucher.whtAmount.toString(),
      netPayable: voucher.netPayable.toString(),
      payments: voucher.expense.payments.map((p) => ({
        method: p.method,
        mpesaReceipt: p.mpesaReceipt,
        paidAt: p.paidAt,
        amount: p.amount.toString(),
      })),
      acceptedAt: voucher.acceptedAt,
      acceptedByName: voucher.acceptedByName,
    });

    const pdfKey = `org/${orgId}/vouchers/${voucher.id}.pdf`;
    await this.storage.put({
      key: pdfKey,
      body: pdfBuffer,
      contentType: 'application/pdf',
    });

    await this.prisma.voucher.update({
      where: { id: voucher.id },
      data: { pdfKey },
    });

    return pdfKey;
  }

  async issue(orgId: string, expenseId: string, userId: string): Promise<VoucherListItem> {
    const expense = await this.prisma.expense.findFirst({
      where: { id: expenseId, orgId, deletedAt: null },
      select: { id: true, category: true, amount: true },
    });
    if (!expense) {
      throw new NotFoundException('Expense not found');
    }

    const currentYear = Number(
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi' })
        .format(new Date())
        .slice(0, 4),
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const existingActive = await tx.voucher.findFirst({
        where: {
          orgId,
          expenseId,
          status: { in: ['ISSUED', 'ACCEPTED'] },
        },
        select: { id: true },
      });
      if (existingActive) {
        throw new ConflictException('An active voucher already exists for this expense.');
      }

      const whtRule = await tx.whtRate.findFirst({
        where: { orgId, category: expense.category },
        select: { rate: true, thresholdKes: true },
      });
      const rateStr = whtRule ? new Decimal(whtRule.rate.toString()).toFixed(4) : '0.0000';
      const thresholdStr = whtRule
        ? new Decimal(whtRule.thresholdKes.toString()).toFixed(2)
        : '0.00';
      const calc = calcWht(expense.amount.toString(), rateStr, thresholdStr);

      await tx.organization.updateMany({
        where: { id: orgId, counterYear: { not: currentYear } },
        data: { counterYear: currentYear, voucherCounter: 0 },
      });

      const org = await tx.organization.update({
        where: { id: orgId },
        data: { voucherCounter: { increment: 1 } },
        select: { voucherCounter: true },
      });

      const number = formatVoucherNumber(currentYear, org.voucherCounter);

      return tx.voucher.create({
        data: {
          orgId,
          expenseId,
          number,
          status: 'ISSUED',
          grossAmount: calc.gross.toFixed(2),
          whtRate: rateStr,
          whtAmount: calc.wht.toFixed(2),
          netPayable: calc.net.toFixed(2),
          issuedById: userId,
        },
        select: { id: true },
      });
    });

    try {
      await this.renderAndStorePdf(orgId, created.id);
    } catch (err) {
      this.logger.warn(
        `Failed to generate PDF for voucher ${created.id}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    await this.expensesService.recomputeExpenseStatus(expenseId, orgId);
    return this.getById(orgId, created.id);
  }

  async regeneratePdf(orgId: string, voucherId: string): Promise<VoucherListItem> {
    await this.renderAndStorePdf(orgId, voucherId);
    return this.getById(orgId, voucherId);
  }

  async list(
    orgId: string,
    query: ListVouchersQueryDto,
  ): Promise<PaginatedResult<VoucherListItem>> {
    const page = query.page ?? 1;
    const pageSize = Math.min(query.pageSize ?? 25, 100);
    const skip = (page - 1) * pageSize;

    const issuedAtFilter: Prisma.DateTimeFilter<'Voucher'> = {};
    if (query.from) {
      issuedAtFilter.gte = new Date(`${query.from.slice(0, 10)}T00:00:00.000Z`);
    }
    if (query.to) {
      issuedAtFilter.lte = new Date(`${query.to.slice(0, 10)}T23:59:59.999Z`);
    }

    const where: Prisma.VoucherWhereInput = {
      orgId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.expenseId ? { expenseId: query.expenseId } : {}),
      ...(query.supplierId ? { expense: { supplierId: query.supplierId } } : {}),
      ...(query.from || query.to ? { issuedAt: issuedAtFilter } : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.voucher.findMany({
        where,
        include: {
          expense: {
            select: {
              id: true,
              description: true,
              date: true,
              category: true,
              supplier: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { issuedAt: 'desc' },
        skip,
        take: pageSize,
      }),
      this.prisma.voucher.count({ where }),
    ]);

    return {
      data: rows.map((row) => this.toListItem(row)),
      page,
      pageSize,
      total,
    };
  }

  async getById(orgId: string, voucherId: string): Promise<VoucherListItem> {
    const voucher = await this.prisma.voucher.findFirst({
      where: { id: voucherId, orgId },
      include: {
        expense: {
          select: {
            id: true,
            description: true,
            date: true,
            category: true,
            supplier: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!voucher) {
      throw new NotFoundException('Voucher not found');
    }
    return this.toListItem(voucher);
  }

  async getPdfAccess(orgId: string, voucherId: string): Promise<VoucherPdfAccessResult> {
    const voucher = await this.prisma.voucher.findFirst({
      where: { id: voucherId, orgId },
      select: { id: true, number: true, pdfKey: true },
    });
    if (!voucher) {
      throw new NotFoundException('Voucher not found');
    }
    if (!voucher.pdfKey) {
      throw new NotFoundException('Voucher PDF is not available yet.');
    }

    const fileName = `${voucher.number}.pdf`;
    if (this.storage.driver === 'local' && this.storage.getStream) {
      const stream = await this.storage.getStream(voucher.pdfKey);
      return { mode: 'stream', stream, fileName };
    }

    const url = await this.storage.getSignedUrl(voucher.pdfKey);
    return { mode: 'url', url, fileName };
  }

  async voidVoucher(
    orgId: string,
    voucherId: string,
    userId: string,
    reason: string,
  ): Promise<VoucherListItem> {
    const voucher = await this.prisma.voucher.findFirst({
      where: { id: voucherId, orgId },
      select: { id: true, expenseId: true, status: true },
    });
    if (!voucher) {
      throw new NotFoundException('Voucher not found');
    }
    if (voucher.status === 'VOIDED') {
      throw new BadRequestException('Voucher is already voided.');
    }

    await this.prisma.voucher.update({
      where: { id: voucher.id },
      data: {
        status: 'VOIDED',
        voidedAt: new Date(),
        voidedById: userId,
        voidReason: reason,
      },
    });

    await this.expensesService.recomputeExpenseStatus(voucher.expenseId, orgId);
    return this.getById(orgId, voucher.id);
  }
}
