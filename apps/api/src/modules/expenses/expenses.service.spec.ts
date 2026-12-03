import { BadRequestException, ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { MockKraAdapter } from '../../adapters/kra/kra.adapter';
import type { PrismaService } from '../../prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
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

  it('requires supplier KRA PIN, enforces duplicate invoice uniqueness, maps KRA failures to 422, and verifies COMPLIANT expenses', async () => {
    const auditMock = { log: jest.fn().mockResolvedValue(undefined) };
    const etimsPrisma = {
      ...prisma,
      supplier: { findFirst: jest.fn(), update: jest.fn().mockResolvedValue({}) },
      expense: {
        ...prisma.expense,
        findFirst: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest.fn(),
    };
    etimsPrisma.$transaction.mockImplementation(
      async (cb: (tx: unknown) => Promise<unknown>) => cb(etimsPrisma),
    );

    const kra = new MockKraAdapter('test');
    const svc = new ExpensesService(
      etimsPrisma as unknown as PrismaService,
      storage,
      kra,
      auditMock as unknown as AuditService,
    );

    etimsPrisma.expense.findFirst.mockResolvedValueOnce({
      id: expenseId,
      supplierId,
      amount: new Prisma.Decimal('5000.00'),
      docStatus: 'AT_RISK',
      etimsInvoiceNo: null,
      etimsVerifiedAt: null,
      supplier: { id: supplierId, kraPin: null, etimsReady: false, status: 'INFORMAL' },
    });
    await expect(
      svc.verifyAndLinkEtims({
        orgId,
        expenseId,
        invoiceNo: 'INV-2026-001',
        actorType: 'USER',
        actorId: userId,
      }),
    ).rejects.toThrow(BadRequestException);

    // Duplicate check returns 409 Conflict
    etimsPrisma.expense.findFirst
      .mockResolvedValueOnce({
        id: expenseId,
        supplierId,
        amount: new Prisma.Decimal('5000.00'),
        docStatus: 'AT_RISK',
        etimsInvoiceNo: null,
        etimsVerifiedAt: null,
        supplier: { id: supplierId, kraPin: 'P051234567Z', etimsReady: false, status: 'PENDING' },
      })
      .mockResolvedValueOnce({ id: 'other-expense-id' });
    await expect(
      svc.verifyAndLinkEtims({
        orgId,
        expenseId,
        invoiceNo: 'INV-2026-001',
        actorType: 'USER',
        actorId: userId,
      }),
    ).rejects.toThrow(ConflictException);

    // Invoice ending in 0 returns 422 NOT_FOUND without updating expense
    etimsPrisma.expense.findFirst
      .mockResolvedValueOnce({
        id: expenseId,
        supplierId,
        amount: new Prisma.Decimal('5000.00'),
        docStatus: 'AT_RISK',
        etimsInvoiceNo: null,
        etimsVerifiedAt: null,
        supplier: { id: supplierId, kraPin: 'P051234567Z', etimsReady: false, status: 'PENDING' },
      })
      .mockResolvedValueOnce(null);
    await expect(
      svc.verifyAndLinkEtims({
        orgId,
        expenseId,
        invoiceNo: 'INV-2026-010',
        actorType: 'USER',
        actorId: userId,
      }),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(etimsPrisma.expense.update).not.toHaveBeenCalled();

    // Valid invoice verifies expense and upgrades supplier
    jest.spyOn(svc, 'recomputeExpenseStatus').mockResolvedValue('COMPLIANT');
    jest.spyOn(svc, 'getById').mockResolvedValue({
      id: expenseId,
      supplierId,
      date: '2026-12-01',
      description: 'Timber',
      category: 'Materials',
      amount: '5000.00',
      docStatus: 'COMPLIANT',
      etimsInvoiceNo: 'INV-2026-015',
      etimsVerifiedAt: '2026-12-03T12:00:00.000Z',
      supplier: { id: supplierId, name: 'Wanjiku', status: 'COMPLIANT', hasIdentity: true },
      attachmentCounts: {
        RECEIPT: 0,
        PAYMENT_PROOF: 0,
        SUPPLIER_ID: 0,
        PIN_CERT: 0,
        CONTRACT: 0,
        OTHER: 0,
      },
      hasPaymentProof: false,
      hasVoucher: false,
      attachments: [],
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-03T12:00:00.000Z',
    });
    etimsPrisma.expense.findFirst
      .mockResolvedValueOnce({
        id: expenseId,
        supplierId,
        amount: new Prisma.Decimal('5000.00'),
        docStatus: 'AT_RISK',
        etimsInvoiceNo: null,
        etimsVerifiedAt: null,
        supplier: { id: supplierId, kraPin: 'P051234567Z', etimsReady: false, status: 'PENDING' },
      })
      .mockResolvedValueOnce(null);

    const linked = await svc.verifyAndLinkEtims({
      orgId,
      expenseId,
      invoiceNo: 'inv-2026-015',
      actorType: 'USER',
      actorId: userId,
    });
    expect(linked.verification.status).toBe('VERIFIED');
    expect(linked.expense.docStatus).toBe('COMPLIANT');
    expect(etimsPrisma.supplier.update).toHaveBeenCalledWith({
      where: { id: supplierId },
      data: { etimsReady: true, status: 'COMPLIANT' },
    });
    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'etims.verified', entityId: expenseId }),
      etimsPrisma,
    );
  });
});
