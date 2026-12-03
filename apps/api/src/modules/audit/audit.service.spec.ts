import { Prisma } from '@prisma/client';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  it('writes an audit log entry with optional json snapshots and ip', async () => {
    const createMock = jest.fn().mockResolvedValue({ id: 'log-1' });
    const prisma = {
      auditLog: {
        create: createMock,
        count: jest.fn(),
        findMany: jest.fn(),
      },
    } as unknown as ConstructorParameters<typeof AuditService>[0];

    const service = new AuditService(prisma);
    await service.log({
      orgId: 'org-1',
      actorType: 'USER',
      actorId: 'user-1',
      action: 'etims.verified',
      entity: 'Expense',
      entityId: 'exp-1',
      before: null,
      after: { etimsInvoiceNo: 'INV-101' },
      ip: '127.0.0.1',
    });

    expect(createMock).toHaveBeenCalledWith({
      data: {
        orgId: 'org-1',
        actorType: 'USER',
        actorId: 'user-1',
        action: 'etims.verified',
        entity: 'Expense',
        entityId: 'exp-1',
        before: Prisma.JsonNull,
        after: { etimsInvoiceNo: 'INV-101' },
        ip: '127.0.0.1',
      },
    });
  });

  it('lists audit logs scoped strictly to orgId with filters and pagination', async () => {
    const now = new Date('2026-12-03T12:00:00.000Z');
    const countMock = jest.fn().mockResolvedValue(1);
    const findManyMock = jest.fn().mockResolvedValue([
      {
        id: 'log-1',
        orgId: 'org-1',
        actorType: 'SUPPLIER',
        actorId: 'sup-1',
        action: 'voucher.accepted',
        entity: 'Voucher',
        entityId: 'vch-1',
        before: { status: 'ISSUED' },
        after: { status: 'ACCEPTED' },
        ip: '197.232.1.2',
        createdAt: now,
      },
    ]);
    const prisma = {
      auditLog: {
        create: jest.fn(),
        count: countMock,
        findMany: findManyMock,
      },
    } as unknown as ConstructorParameters<typeof AuditService>[0];

    const service = new AuditService(prisma);
    const result = await service.list('org-1', {
      entity: 'Voucher',
      page: 2,
      pageSize: 10,
    });

    expect(countMock).toHaveBeenCalledWith({
      where: { orgId: 'org-1', entity: 'Voucher' },
    });
    expect(findManyMock).toHaveBeenCalledWith({
      where: { orgId: 'org-1', entity: 'Voucher' },
      orderBy: { createdAt: 'desc' },
      skip: 10,
      take: 10,
    });
    expect(result).toEqual({
      data: [
        {
          id: 'log-1',
          actorType: 'SUPPLIER',
          actorId: 'sup-1',
          action: 'voucher.accepted',
          entity: 'Voucher',
          entityId: 'vch-1',
          before: { status: 'ISSUED' },
          after: { status: 'ACCEPTED' },
          ip: '197.232.1.2',
          createdAt: now.toISOString(),
        },
      ],
      page: 2,
      pageSize: 10,
      total: 1,
    });
  });
});
