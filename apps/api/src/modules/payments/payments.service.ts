import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { ExpensePaymentsResponse, PaymentItem } from '@risiti/shared';
import Decimal from 'decimal.js';
import { parseAmount, sumMoney, toMoneyString } from '../../common/money';
import { MPESA_CODE_RE } from '../../common/validators';
import { PrismaService } from '../../prisma/prisma.service';
import { ExpensesService } from '../expenses/expenses.service';
import type { CreatePaymentDto } from './dto/payment.dto';

type PaymentRow = Prisma.PaymentGetPayload<Record<string, never>>;

function parsePaidAt(raw: string): Date {
  const trimmed = raw.trim();
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!dateMatch) {
    throw new BadRequestException('Enter a valid payment date.');
  }

  const parsed = new Date(
    trimmed.length === 10 ? `${trimmed}T12:00:00.000Z` : trimmed,
  );
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException('Enter a valid payment date.');
  }

  const todayInKenya = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi',
  }).format(new Date());
  const dateOnly = `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`;
  if (dateOnly > todayInKenya) {
    throw new BadRequestException('Payment date cannot be in the future.');
  }

  return parsed;
}

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly expensesService: ExpensesService,
  ) {}

  private toItem(row: PaymentRow): PaymentItem {
    return {
      id: row.id,
      expenseId: row.expenseId,
      method: row.method,
      status: row.status,
      amount: toMoneyString(row.amount.toString()),
      mpesaReceipt: row.mpesaReceipt,
      paidAt: row.paidAt.toISOString(),
      note: row.note,
      createdById: row.createdById,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listForExpense(orgId: string, expenseId: string): Promise<ExpensePaymentsResponse> {
    const expense = await this.prisma.expense.findFirst({
      where: { id: expenseId, orgId, deletedAt: null },
      select: { id: true, amount: true },
    });
    if (!expense) {
      throw new NotFoundException('Expense not found');
    }

    const rows = await this.prisma.payment.findMany({
      where: { orgId, expenseId },
      orderBy: [{ paidAt: 'desc' }, { createdAt: 'desc' }],
    });

    const recordedTotal = sumMoney(
      rows.filter((p) => p.status === 'RECORDED').map((p) => p.amount.toString()),
    );
    const expenseAmount = new Decimal(expense.amount.toString());
    const remaining = Decimal.max(0, expenseAmount.minus(recordedTotal));

    return {
      data: rows.map((row) => this.toItem(row)),
      recordedTotal: toMoneyString(recordedTotal),
      remainingBalance: toMoneyString(remaining),
    };
  }

  async createForExpense(
    orgId: string,
    expenseId: string,
    userId: string,
    dto: CreatePaymentDto,
  ): Promise<PaymentItem> {
    const expense = await this.prisma.expense.findFirst({
      where: { id: expenseId, orgId, deletedAt: null },
      select: { id: true, amount: true },
    });
    if (!expense) {
      throw new NotFoundException('Expense not found');
    }

    let parsedAmount: Decimal;
    try {
      parsedAmount = parseAmount(dto.amount);
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Invalid payment amount');
    }

    const paidAt = parsePaidAt(dto.paidAt);

    let mpesaReceipt: string | null = null;
    if (dto.method === 'MPESA_MANUAL') {
      if (!dto.mpesaReceipt || !MPESA_CODE_RE.test(dto.mpesaReceipt)) {
        throw new BadRequestException(
          'Enter a valid 10-character M-Pesa confirmation code (letters and digits).',
        );
      }
      mpesaReceipt = dto.mpesaReceipt.toUpperCase();
    } else if (dto.mpesaReceipt) {
      const code = dto.mpesaReceipt.toUpperCase();
      if (!MPESA_CODE_RE.test(code)) {
        throw new BadRequestException(
          'Enter a valid 10-character M-Pesa confirmation code (letters and digits).',
        );
      }
      mpesaReceipt = code;
    }

    const existingRecorded = await this.prisma.payment.findMany({
      where: { orgId, expenseId, status: 'RECORDED' },
      select: { amount: true },
    });
    const recordedTotal = sumMoney(existingRecorded.map((p) => p.amount.toString()));
    const remaining = new Decimal(expense.amount.toString()).minus(recordedTotal);

    if (parsedAmount.gt(remaining)) {
      throw new BadRequestException(
        `Payment exceeds the remaining balance of KES ${toMoneyString(Decimal.max(0, remaining))}.`,
      );
    }

    if (mpesaReceipt) {
      const duplicate = await this.prisma.payment.findFirst({
        where: { orgId, mpesaReceipt },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException('That M-Pesa code is already recorded.');
      }
    }

    const created = await this.prisma.payment.create({
      data: {
        orgId,
        expenseId,
        method: dto.method,
        status: 'RECORDED',
        amount: parsedAmount.toFixed(2),
        mpesaReceipt,
        paidAt,
        note: dto.note ?? null,
        createdById: userId,
      },
    });

    await this.expensesService.recomputeExpenseStatus(expenseId, orgId);
    return this.toItem(created);
  }

  async voidPayment(orgId: string, paymentId: string): Promise<PaymentItem> {
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, orgId },
    });
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }

    const updated =
      payment.status === 'VOIDED'
        ? payment
        : await this.prisma.payment.update({
            where: { id: payment.id },
            data: { status: 'VOIDED' },
          });

    await this.expensesService.recomputeExpenseStatus(payment.expenseId, orgId);
    return this.toItem(updated);
  }
}
