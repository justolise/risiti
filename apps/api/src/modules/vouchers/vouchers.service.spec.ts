import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import type { ExpensesService } from '../expenses/expenses.service';
import type { StorageService } from '../storage/storage.interface';
import { VouchersService } from './vouchers.service';

jest.mock('./voucher-pdf', () => ({
  generateVoucherPdf: jest.fn().mockResolvedValue(Buffer.from('%PDF-1.4 mock')),
}));

describe('VouchersService', () => {
  const orgId = '11111111-1111-4111-8111-111111111111';
  const userId = '33333333-3333-4333-8333-333333333333';
  const expenseId = '44444444-4444-4444-8444-444444444444';
  const voucherId = '66666666-6666-4666-8666-666666666666';

  let tx: {
    voucher: { findFirst: jest.Mock; create: jest.Mock };
    whtRate: { findFirst: jest.Mock };
    organization: { updateMany: jest.Mock; update: jest.Mock };
  };
  let prisma: {
    expense: { findFirst: jest.Mock };
    whtRate: { findFirst: jest.Mock };
    voucher: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      update: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let storage: jest.Mocked<StorageService>;
  let expensesService: { recomputeExpenseStatus: jest.Mock };
  let service: VouchersService;

  beforeEach(() => {
    tx = {
      voucher: { findFirst: jest.fn(), create: jest.fn() },
      whtRate: { findFirst: jest.fn() },
      organization: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockResolvedValue({ voucherCounter: 1 }),
      },
    };
    prisma = {
      expense: { findFirst: jest.fn() },
      whtRate: { findFirst: jest.fn() },
      voucher: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn((arg: unknown) => {
        if (typeof arg === 'function') {
          return (arg as (t: typeof tx) => unknown)(tx);
        }
        return Promise.all(arg as Promise<unknown>[]);
      }),
    };
    storage = {
      driver: 'local',
      put: jest.fn().mockResolvedValue(undefined),
      getSignedUrl: jest.fn(),
      getStream: jest.fn(),
      delete: jest.fn(),
    };
    expensesService = {
      recomputeExpenseStatus: jest.fn().mockResolvedValue('SUPPORTED'),
    };
    service = new VouchersService(
      prisma as unknown as PrismaService,
      storage,
      expensesService as unknown as ExpensesService,
    );
  });

  it('returns NotFoundException when accessing another org expense or voucher', async () => {
    prisma.expense.findFirst.mockResolvedValue(null);
    prisma.voucher.findFirst.mockResolvedValue(null);

    await expect(service.preview('other-org', expenseId)).rejects.toThrow(NotFoundException);
    await expect(service.issue('other-org', expenseId, userId)).rejects.toThrow(NotFoundException);
    await expect(service.getById('other-org', voucherId)).rejects.toThrow(NotFoundException);
    await expect(service.getPdfAccess('other-org', voucherId)).rejects.toThrow(NotFoundException);
    await expect(
      service.voidVoucher('other-org', voucherId, userId, 'Wrong entry'),
    ).rejects.toThrow(NotFoundException);
  });

  it('rejects issuing a second active voucher with 409 Conflict', async () => {
    prisma.expense.findFirst.mockResolvedValue({
      id: expenseId,
      category: 'Professional fees',
      amount: '10000.00',
    });
    tx.voucher.findFirst.mockResolvedValue({ id: voucherId });

    await expect(service.issue(orgId, expenseId, userId)).rejects.toThrow(ConflictException);
  });

  it('resets counter when counterYear changes, formats number, stores PDF, and recomputes status', async () => {
    const now = new Date('2026-06-01T10:00:00Z');
    prisma.expense.findFirst.mockResolvedValue({
      id: expenseId,
      category: 'Professional fees',
      amount: '10000.00',
    });
    tx.voucher.findFirst.mockResolvedValue(null);
    tx.whtRate.findFirst.mockResolvedValue({ rate: '0.0500', thresholdKes: '0.00' });
    tx.organization.update.mockResolvedValue({ voucherCounter: 1 });
    tx.voucher.create.mockResolvedValue({ id: voucherId });

    const fullVoucherRow = {
      id: voucherId,
      orgId,
      expenseId,
      number: 'PV-2026-00001',
      status: 'ISSUED',
      grossAmount: '10000.00',
      whtRate: '0.0500',
      whtAmount: '500.00',
      netPayable: '9500.00',
      pdfKey: `org/${orgId}/vouchers/${voucherId}.pdf`,
      issuedAt: now,
      issuedById: userId,
      acceptedAt: null,
      acceptedByName: null,
      voidedAt: null,
      voidedById: null,
      voidReason: null,
      org: { name: 'Demo Events Ltd' },
      expense: {
        id: expenseId,
        description: 'Design consulting',
        date: now,
        category: 'Professional fees',
        supplier: {
          id: 'sup-1',
          name: 'Wanjiku Studio',
          phone: '+254712345678',
          kraPin: 'A012345678Z',
          nationalId: null,
        },
        payments: [],
      },
    };

    prisma.voucher.findFirst
      .mockResolvedValueOnce(fullVoucherRow)
      .mockResolvedValueOnce(fullVoucherRow);
    prisma.voucher.update.mockResolvedValue(fullVoucherRow);

    const issued = await service.issue(orgId, expenseId, userId);

    expect(tx.organization.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: orgId, counterYear: { not: expect.any(Number) } }),
        data: expect.objectContaining({ voucherCounter: 0 }),
      }),
    );
    expect(tx.organization.update).toHaveBeenCalledWith({
      where: { id: orgId },
      data: { voucherCounter: { increment: 1 } },
      select: { voucherCounter: true },
    });
    expect(tx.voucher.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          grossAmount: '10000.00',
          whtRate: '0.0500',
          whtAmount: '500.00',
          netPayable: '9500.00',
        }),
      }),
    );
    expect(storage.put).toHaveBeenCalledWith(
      expect.objectContaining({
        key: `org/${orgId}/vouchers/${voucherId}.pdf`,
        contentType: 'application/pdf',
      }),
    );
    expect(expensesService.recomputeExpenseStatus).toHaveBeenCalledWith(expenseId, orgId);
    expect(issued.hasPdf).toBe(true);
  });

  it('voids an ISSUED voucher without deleting and recomputes expense status', async () => {
    const now = new Date('2026-06-01T10:00:00Z');
    prisma.voucher.findFirst
      .mockResolvedValueOnce({ id: voucherId, expenseId, status: 'ISSUED' })
      .mockResolvedValueOnce({
        id: voucherId,
        orgId,
        expenseId,
        number: 'PV-2026-00001',
        status: 'VOIDED',
        grossAmount: '10000.00',
        whtRate: '0.0500',
        whtAmount: '500.00',
        netPayable: '9500.00',
        pdfKey: 'key.pdf',
        issuedAt: now,
        issuedById: userId,
        acceptedAt: null,
        acceptedByName: null,
        voidedAt: now,
        voidedById: userId,
        voidReason: 'Wrong amount',
        expense: {
          id: expenseId,
          description: 'Design consulting',
          date: now,
          category: 'Professional fees',
          supplier: { id: 'sup-1', name: 'Wanjiku Studio' },
        },
      });
    prisma.voucher.update.mockResolvedValue({});

    const res = await service.voidVoucher(orgId, voucherId, userId, 'Wrong amount');

    expect(res.status).toBe('VOIDED');
    expect(prisma.voucher.update).toHaveBeenCalledWith({
      where: { id: voucherId },
      data: expect.objectContaining({
        status: 'VOIDED',
        voidedById: userId,
        voidReason: 'Wrong amount',
      }),
    });
    expect(expensesService.recomputeExpenseStatus).toHaveBeenCalledWith(expenseId, orgId);

    prisma.voucher.findFirst.mockResolvedValueOnce({
      id: voucherId,
      expenseId,
      status: 'VOIDED',
    });
    await expect(
      service.voidVoucher(orgId, voucherId, userId, 'Already voided'),
    ).rejects.toThrow(BadRequestException);
  });
});
