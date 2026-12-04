import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/current-user.decorator';
import type { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  const orgId = '11111111-1111-4111-8111-111111111111';
  const owner: AuthUser = { id: 'owner-1', orgId, role: 'OWNER', email: 'owner@test.local' };
  const staff: AuthUser = { id: 'staff-1', orgId, role: 'STAFF', email: 'staff@test.local' };

  let prisma: {
    notification: {
      count: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      create: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let service: NotificationsService;

  beforeEach(() => {
    prisma = {
      notification: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 2 }),
        create: jest.fn(),
      },
      $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    service = new NotificationsService(prisma as unknown as PrismaService);
  });

  it('scopes notifications differently for OWNER vs STAFF', async () => {
    await service.list(owner, {});
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { orgId, OR: [{ userId: null }, { userId: owner.id }] },
    });

    await service.list(staff, { unread: true });
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { orgId, userId: staff.id, readAt: null },
    });
  });

  it('returns 404 when marking another org or invisible notification read', async () => {
    prisma.notification.findFirst.mockResolvedValueOnce(null);
    await expect(service.markRead(staff, 'notif-99')).rejects.toThrow(NotFoundException);
  });

  it('swallows unique constraint P2002 in createDeduplicated', async () => {
    const p2002 = new Prisma.PrismaClientKnownRequestError('Duplicate', {
      code: 'P2002',
      clientVersion: '6.19.3',
    });
    prisma.notification.create.mockRejectedValueOnce(p2002);

    const res = await service.createDeduplicated({
      orgId,
      type: 'SYSTEM',
      title: 'T',
      body: 'B',
      dedupeKey: 'dup:1',
    });
    expect(res).toEqual({ created: false });
  });
});
