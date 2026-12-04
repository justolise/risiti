import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import type { ExpensesService } from '../expenses/expenses.service';
import { PaymentsService } from './payments.service';

describe('PaymentsService', () => {
  const orgId = '11111111-1111-4111-8111-111111111111';
  const userId = '33333333-3333-4333-8333-333333333333';
  const expenseId = '44444444-4444-4444-8444-444444444444';
  const paymentId = '55555555-5555-4555-8555-555555555555';

  let prisma: {
    expense: { findFirst: jest.Mock };
    payment: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
  };
  let expensesService: { recomputeExpenseStatus: jest.Mock };
  let service: PaymentsService;

  beforeEach(() => {
    prisma = {
      expense: { findFirst: jest.fn() },
      payment: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };
    expensesService = {
      recomputeExpenseStatus: jest.fn().mockResolvedValue('AT_RISK'),
    };
    service = new PaymentsService(
      prisma as unknown as PrismaService,
      expensesService as unknown as ExpensesService,
    );
  });

  it('rejects accessing payments for another org expense or voiding another org payment', async () => {
    prisma.expense.findFirst.mockResolvedValue(null);
    prisma.payment.findFirst.mockResolvedValue(null);

    await expect(service.listForExpense('other-org', expenseId)).rejects.toThrow(NotFoundException);
    await expect(
      service.createForExpense('other-org', expenseId, userId, {
        method: 'CASH',
        amount: '500.00',
        paidAt: '2026-06-01',
      }),
    ).rejects.toThrow(NotFoundException);
    await expect(service.voidPayment('other-org', paymentId)).rejects.toThrow(NotFoundException);
  });

  it('rejects a payment that exceeds the remaining balance with a clear message', async () => {
    prisma.expense.findFirst.mockResolvedValue({ id: expenseId, amount: '1000.00' });
    prisma.payment.findMany.mockResolvedValue([{ amount: '600.00' }]);

    await expect(
      service.createForExpense(orgId, expenseId, userId, {
        method: 'CASH',
        amount: '400.01',
        paidAt: '2026-06-01',
      }),
    ).rejects.toThrow(new BadRequestException('Payment exceeds the remaining balance of KES 400.00.'));
  });

  it('rejects duplicate M-Pesa receipt codes in the same org with 409 Conflict', async () => {
    prisma.expense.findFirst.mockResolvedValue({ id: expenseId, amount: '1000.00' });
    prisma.payment.findMany.mockResolvedValue([]);
    prisma.payment.findFirst.mockResolvedValue({ id: 'existing-pay' });

    await expect(
      service.createForExpense(orgId, expenseId, userId, {
        method: 'MPESA_MANUAL',
        amount: '500.00',
        mpesaReceipt: 'sjk48a9b2c',
        paidAt: '2026-06-01',
      }),
    ).rejects.toThrow(new ConflictException('That M-Pesa code is already recorded.'));
  });

  it('creates a payment, uppercases mpesaReceipt, voids without deleting, and recomputes status', async () => {
    const now = new Date('2026-06-01T12:00:00Z');
    prisma.expense.findFirst.mockResolvedValue({ id: expenseId, amount: '1000.00' });
    prisma.payment.findMany.mockResolvedValue([]);
    prisma.payment.findFirst.mockResolvedValueOnce(null);
    prisma.payment.create.mockResolvedValue({
      id: paymentId,
      orgId,
      expenseId,
      method: 'MPESA_MANUAL',
      status: 'RECORDED',
      amount: '1000.00',
      mpesaReceipt: 'SJK48A9B2C',
      paidAt: now,
      note: null,
      createdById: userId,
      createdAt: now,
    });

    const created = await service.createForExpense(orgId, expenseId, userId, {
      method: 'MPESA_MANUAL',
      amount: '1000.00',
      mpesaReceipt: 'sjk48a9b2c',
      paidAt: '2026-06-01',
    });

    expect(created.mpesaReceipt).toBe('SJK48A9B2C');
    expect(expensesService.recomputeExpenseStatus).toHaveBeenCalledWith(expenseId, orgId);

    expensesService.recomputeExpenseStatus.mockClear();
    prisma.payment.findFirst.mockResolvedValueOnce({
      id: paymentId,
      orgId,
      expenseId,
      method: 'MPESA_MANUAL',
      status: 'RECORDED',
      amount: '1000.00',
      mpesaReceipt: 'SJK48A9B2C',
      paidAt: now,
      note: null,
      createdById: userId,
      createdAt: now,
    });
    prisma.payment.update.mockResolvedValue({
      id: paymentId,
      orgId,
      expenseId,
      method: 'MPESA_MANUAL',
      status: 'VOIDED',
      amount: '1000.00',
      mpesaReceipt: 'SJK48A9B2C',
      paidAt: now,
      note: null,
      createdById: userId,
      createdAt: now,
    });

    const voided = await service.voidPayment(orgId, paymentId);
    expect(voided.status).toBe('VOIDED');
    expect(prisma.payment.update).toHaveBeenCalledWith({
      where: { id: paymentId },
      data: { status: 'VOIDED' },
    });
    expect(expensesService.recomputeExpenseStatus).toHaveBeenCalledWith(expenseId, orgId);
  });
});
