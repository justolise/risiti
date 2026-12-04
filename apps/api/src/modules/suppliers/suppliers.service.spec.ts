import { ConflictException, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { decryptField, encryptField } from '../../common/crypto';
import type { PrismaService } from '../../prisma/prisma.service';
import type { ExpensesService } from '../expenses/expenses.service';
import type { StorageService } from '../storage/storage.interface';
import { SuppliersService } from './suppliers.service';

describe('SuppliersService', () => {
  const testKey = randomBytes(32).toString('base64');
  const orgId = '11111111-1111-4111-8111-111111111111';
  const supplierId = '22222222-2222-4222-8222-222222222222';

  let prisma: {
    supplier: {
      findMany: jest.Mock;
      count: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    expense: { findMany: jest.Mock };
    attachment: { create: jest.Mock };
    $transaction: jest.Mock;
  };
  let storage: jest.Mocked<StorageService>;
  let expensesService: { recomputeStatusesForSupplier: jest.Mock };
  let service: SuppliersService;

  beforeAll(() => {
    process.env.FIELD_ENCRYPTION_KEY = testKey;
  });

  beforeEach(() => {
    prisma = {
      supplier: {
        findMany: jest.fn(),
        count: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      expense: { findMany: jest.fn() },
      attachment: { create: jest.fn() },
      $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    storage = {
      driver: 'local',
      put: jest.fn().mockResolvedValue(undefined),
      getSignedUrl: jest.fn(),
      delete: jest.fn(),
    };
    expensesService = {
      recomputeStatusesForSupplier: jest.fn().mockResolvedValue(undefined),
    };
    service = new SuppliersService(
      prisma as unknown as PrismaService,
      storage,
      expensesService as unknown as ExpensesService,
    );
  });

  it('always filters listing and fetching by orgId and deletedAt: null, masking list fields', async () => {
    const encryptedId = encryptField('28451903', testKey);
    const now = new Date('2026-06-01T00:00:00Z');
    prisma.supplier.findMany.mockResolvedValue([
      {
        id: supplierId,
        orgId,
        name: 'Kamau Hardware',
        phone: '+254712345678',
        email: null,
        kraPin: 'P051234567Z',
        nationalId: encryptedId,
        category: 'Materials',
        status: 'INFORMAL',
        notes: null,
        etimsReady: false,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      },
    ]);
    prisma.supplier.count.mockResolvedValue(1);

    const res = await service.list(orgId, { q: 'Kamau', page: 1, pageSize: 25 });

    expect(prisma.supplier.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ orgId, deletedAt: null }),
      }),
    );
    expect(prisma.supplier.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ orgId, deletedAt: null }),
      }),
    );
    expect(res.data[0].phone).toBe('+254712***678');
    expect(res.data[0].nationalId).toBe('****1903');
  });

  it('throws NotFoundException when accessing another org supplier', async () => {
    prisma.supplier.findFirst.mockResolvedValue(null);

    await expect(service.getById('other-org', supplierId)).rejects.toThrow(NotFoundException);
    expect(prisma.supplier.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: supplierId, orgId: 'other-org', deletedAt: null },
      }),
    );

    await expect(service.update('other-org', supplierId, { name: 'X' })).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.softDelete('other-org', supplierId)).rejects.toThrow(NotFoundException);
    await expect(service.getSummary('other-org', supplierId)).rejects.toThrow(NotFoundException);
  });

  it('throws ConflictException on duplicate phone in the same org', async () => {
    prisma.supplier.findFirst.mockResolvedValue({ id: 'existing-id' });

    await expect(
      service.create(orgId, { name: 'Wanjiku Timber', phone: '0712345678' }),
    ).rejects.toThrow(ConflictException);
    expect(prisma.supplier.findFirst).toHaveBeenCalledWith({
      where: { orgId, phone: '+254712345678' },
      select: { id: true },
    });
  });

  it('encrypts nationalId at rest on create and recomputes expense statuses when identity changes', async () => {
    prisma.supplier.findFirst.mockResolvedValueOnce(null);
    const now = new Date('2026-06-01T00:00:00Z');
    prisma.supplier.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: supplierId,
      ...data,
      attachments: [],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    }));

    const created = await service.create(orgId, {
      name: 'Wanjiku Timber',
      phone: '0712345678',
      nationalId: '28451903',
    });

    const savedEncrypted = prisma.supplier.create.mock.calls[0][0].data.nationalId as string;
    expect(savedEncrypted).not.toBe('28451903');
    expect(decryptField(savedEncrypted, testKey)).toBe('28451903');
    expect(created.nationalId).toBe('28451903');

    prisma.supplier.findFirst.mockResolvedValueOnce({
      id: supplierId,
      orgId,
      phone: '+254712345678',
      kraPin: null,
      nationalId: savedEncrypted,
    });
    prisma.supplier.update.mockResolvedValue({
      id: supplierId,
      orgId,
      name: 'Wanjiku Timber',
      phone: '+254712345678',
      email: null,
      kraPin: 'P051234567Z',
      nationalId: savedEncrypted,
      category: null,
      status: 'INFORMAL',
      notes: null,
      etimsReady: false,
      attachments: [],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    await service.update(orgId, supplierId, { kraPin: 'p051234567z' });
    expect(expensesService.recomputeStatusesForSupplier).toHaveBeenCalledWith(supplierId, orgId);
  });

  it('creates an invite with hashed token, revokes active invites, transitions INFORMAL -> PENDING, and never stores raw token', async () => {
    const smsMock = { send: jest.fn().mockResolvedValue({ delivered: true, driver: 'console' }) };
    const auditMock = { log: jest.fn().mockResolvedValue(undefined) };
    const invitePrisma = {
      ...prisma,
      supplierInvite: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: 'invite-1',
          ...data,
          openedAt: null,
          revokedAt: null,
          createdAt: new Date('2026-12-03T10:00:00Z'),
        })),
        findFirst: jest.fn(),
      },
      $transaction: jest.fn(),
    };
    invitePrisma.$transaction.mockImplementation(
      async (cb: (tx: unknown) => Promise<unknown>) => cb(invitePrisma),
    );
    invitePrisma.supplier = {
      ...prisma.supplier,
      findFirst: jest.fn().mockResolvedValue({
        id: supplierId,
        name: 'Wanjiku Timber',
        phone: '+254712345678',
        status: 'INFORMAL',
        org: { name: 'Demo Events Ltd' },
      }),
      update: jest.fn().mockResolvedValue({}),
    } as unknown as typeof prisma.supplier;

    const svc = new SuppliersService(
      invitePrisma as unknown as PrismaService,
      storage,
      expensesService as unknown as ExpensesService,
      smsMock,
      auditMock as unknown as never,
    );

    const res = await svc.createInvite(orgId, supplierId, 'user-1', {
      sendSms: true,
      ip: '127.0.0.1',
    });

    expect(res.portalUrl).toContain('/portal/');
    expect(res.smsSent).toBe(true);
    expect(res.invite.state).toBe('ACTIVE');
    const savedHash = invitePrisma.supplierInvite.create.mock.calls[0][0].data.tokenHash as string;
    expect(savedHash).toHaveLength(64);
    expect(res.portalUrl).not.toContain(savedHash);
    expect(invitePrisma.supplierInvite.updateMany).toHaveBeenCalled();
    expect(invitePrisma.supplier.update).toHaveBeenCalledWith({
      where: { id: supplierId },
      data: { status: 'PENDING' },
    });
    expect(smsMock.send).toHaveBeenCalled();
    expect(auditMock.log).toHaveBeenCalled();
  });
});
