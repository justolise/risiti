import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import type { StorageService } from '../storage/storage.interface';
import { ExpensesService } from './expenses.service';

describe('ExpensesService', () => {
  const orgId = '11111111-1111-4111-8111-111111111111';
  const userId = '33333333-3333-4333-8333-333333333333';
  const supplierId = '22222222-2222-4222-8222-222222222222';
  const expenseId = '44444444-4444-4444-8444-444444444444';
  const attachmentId = '55555555-5555-4555-8555-555555555555';

  let prisma: {
    supplier: { findFirst: jest.Mock };
    expense: {
      findMany: jest.Mock;
      count: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    attachment: {
      findFirst: jest.Mock;
      create: jest.Mock;
      delete: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let storage: jest.Mocked<StorageService>;
  let service: ExpensesService;

  beforeEach(() => {
    prisma = {
      supplier: { findFirst: jest.fn() },
      expense: {
        findMany: jest.fn(),
        count: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      attachment: {
        findFirst: jest.fn(),
        create: jest.fn(),
        delete: jest.fn(),
      },
      $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    storage = {
      driver: 'local',
      put: jest.fn().mockResolvedValue(undefined),
      getSignedUrl: jest.fn(),
      getStream: jest.fn(),
      delete: jest.fn().mockResolvedValue(undefined),
    };
    service = new ExpensesService(prisma as unknown as PrismaService, storage);
  });

  it('always filters listing and fetching by orgId and deletedAt: null', async () => {
    prisma.expense.findMany.mockResolvedValue([]);
    prisma.expense.count.mockResolvedValue(0);

    await service.list(orgId, { page: 1, pageSize: 25 });

    expect(prisma.expense.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ orgId, deletedAt: null }),
      }),
    );
    expect(prisma.expense.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ orgId, deletedAt: null }),
      }),
    );
  });

  it('throws NotFoundException when creating an expense with another org supplier', async () => {
    prisma.supplier.findFirst.mockResolvedValue(null);

    await expect(
      service.create(orgId, userId, {
        supplierId: '99999999-9999-4999-8999-999999999999',
        date: '2026-06-01',
        description: 'Timber',
        category: 'Materials',
        amount: '1500.00',
      }),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.supplier.findFirst).toHaveBeenCalledWith({
      where: { id: '99999999-9999-4999-8999-999999999999', orgId, deletedAt: null },
      select: { id: true, kraPin: true, nationalId: true },
    });
  });

  it('throws NotFoundException when accessing another org expense or attachment', async () => {
    prisma.expense.findFirst.mockResolvedValue(null);
    prisma.attachment.findFirst.mockResolvedValue(null);

    await expect(service.getById('other-org', expenseId)).rejects.toThrow(NotFoundException);
    await expect(service.softDelete('other-org', expenseId)).rejects.toThrow(NotFoundException);
    await expect(service.deleteAttachment('other-org', attachmentId)).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.getAttachmentAccess('other-org', attachmentId)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('recomputes status after adding and deleting an attachment', async () => {
    const recomputeSpy = jest
      .spyOn(service, 'recomputeExpenseStatus')
      .mockResolvedValue('AT_RISK');

    prisma.expense.findFirst.mockResolvedValue({ id: expenseId });
    prisma.attachment.create.mockResolvedValue({
      id: attachmentId,
      kind: 'PAYMENT_PROOF',
      fileName: 'mpesa.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 120,
      createdAt: new Date('2026-06-01T00:00:00Z'),
    });

    await service.addAttachment(
      orgId,
      expenseId,
      userId,
      {
        buffer: Buffer.from('%PDF-1.4 test'),
        mimetype: 'application/pdf',
        originalname: 'mpesa.pdf',
        size: 13,
      } as Express.Multer.File,
      'PAYMENT_PROOF',
    );

    expect(storage.put).toHaveBeenCalled();
    expect(recomputeSpy).toHaveBeenCalledWith(expenseId, orgId);

    recomputeSpy.mockClear();
    prisma.attachment.findFirst.mockResolvedValue({
      id: attachmentId,
      storageKey: 'org/1/expenses/2/x.pdf',
      expenseId,
    });
    prisma.attachment.delete.mockResolvedValue({});

    await service.deleteAttachment(orgId, attachmentId);

    expect(storage.delete).toHaveBeenCalledWith('org/1/expenses/2/x.pdf');
    expect(recomputeSpy).toHaveBeenCalledWith(expenseId, orgId);
  });

  it('updates docStatus in recomputeExpenseStatus according to eTIMS verification and proof rules', async () => {
    prisma.expense.findFirst.mockResolvedValue({
      id: expenseId,
      etimsVerifiedAt: new Date('2026-06-01T00:00:00Z'),
      docStatus: 'AT_RISK',
      supplier: { kraPin: null, nationalId: null },
      attachments: [],
    });

    const next = await service.recomputeExpenseStatus(expenseId, orgId);
    expect(next).toBe('COMPLIANT');
    expect(prisma.expense.update).toHaveBeenCalledWith({
      where: { id: expenseId },
      data: { docStatus: 'COMPLIANT' },
    });
  });
});
