import { Prisma } from '@prisma/client';
import type { SmsProvider } from '../../adapters/sms/sms.provider';
import type { PrismaService } from '../../prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import type { NotificationsService } from '../notifications/notifications.service';
import { JobsController } from './jobs.controller';
import { RemindersModule } from './reminders.module';
import { RemindersService } from './reminders.service';

describe('RemindersService & RemindersModule', () => {
  let prisma: {
    organization: { findMany: jest.Mock };
    expense: { findMany: jest.Mock };
    supplierInvite: { findMany: jest.Mock; update: jest.Mock };
    supplier: { update: jest.Mock };
    $transaction: jest.Mock;
  };
  let notifications: { createDeduplicated: jest.Mock };
  let sms: { send: jest.Mock };
  let audit: { log: jest.Mock };
  let service: RemindersService;

  beforeEach(() => {
    prisma = {
      organization: { findMany: jest.fn() },
      expense: { findMany: jest.fn() },
      supplierInvite: { findMany: jest.fn(), update: jest.fn().mockResolvedValue({}) },
      supplier: { update: jest.fn().mockResolvedValue({}) },
      $transaction: jest.fn(),
    };
    prisma.$transaction.mockImplementation(
      async (cb: (tx: unknown) => Promise<unknown>) => cb(prisma),
    );
    notifications = {
      createDeduplicated: jest.fn().mockResolvedValue({ created: true }),
    };
    sms = {
      send: jest.fn().mockResolvedValue({ delivered: true, driver: 'console' }),
    };
    audit = { log: jest.fn().mockResolvedValue(undefined) };

    service = new RemindersService(
      prisma as unknown as PrismaService,
      notifications as unknown as NotificationsService,
      sms as unknown as SmsProvider,
      audit as unknown as AuditService,
    );
  });

  it('creates one notification when stale job runs twice (deduped) and continues when one org fails', async () => {
    const now = new Date('2026-12-10T05:00:00.000Z');
    prisma.organization.findMany.mockResolvedValue([
      { id: 'org-fail', corporateTaxRate: new Prisma.Decimal('0.30') },
      { id: 'org-ok', corporateTaxRate: new Prisma.Decimal('0.30') },
    ]);
    prisma.expense.findMany
      .mockRejectedValueOnce(new Error('DB transient error'))
      .mockResolvedValueOnce([
        {
          id: 'exp-1',
          amount: new Prisma.Decimal('1000.00'),
          docStatus: 'AT_RISK',
          createdAt: new Date('2026-12-01T00:00:00.000Z'),
        },
      ]);

    const first = await service.runStaleAtRiskJob(now);
    expect(first).toBe(1);

    // Second run with dedupe returning created: false
    prisma.expense.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 'exp-1',
          amount: new Prisma.Decimal('1000.00'),
          docStatus: 'AT_RISK',
          createdAt: new Date('2026-12-01T00:00:00.000Z'),
        },
      ]);
    notifications.createDeduplicated.mockResolvedValueOnce({ created: false });

    const second = await service.runStaleAtRiskJob(now);
    expect(second).toBe(0);
  });

  it('sends 3rd reminder and flips supplier to UNRESPONSIVE', async () => {
    const now = new Date('2026-12-10T05:00:00.000Z');
    prisma.organization.findMany.mockResolvedValue([{ id: 'org-1', name: 'Demo Ltd' }]);
    prisma.supplierInvite.findMany.mockResolvedValueOnce([
      {
        id: 'inv-1',
        supplierId: 'sup-1',
        openedAt: null,
        createdAt: new Date('2026-12-01T00:00:00Z'),
        remindersSent: 2,
        revokedAt: null,
        expiresAt: new Date('2026-12-20T00:00:00Z'),
        supplier: {
          id: 'sup-1',
          name: 'Wanjiku',
          phone: '+254712345678',
          status: 'PENDING',
          lastReminderAt: new Date('2026-12-06T00:00:00Z'),
        },
      },
    ]);

    const res = await service.runInviteRemindersJob(now);
    expect(res).toEqual({ remindersSent: 1, unresponsiveCount: 1 });
    expect(prisma.supplier.update).toHaveBeenCalledWith({
      where: { id: 'sup-1' },
      data: { lastReminderAt: now, status: 'UNRESPONSIVE' },
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REMINDER_SENT' }),
      prisma,
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'SUPPLIER_UNRESPONSIVE' }),
      prisma,
    );
  });

  it('omits JobsController when demoJobsEnabled is false and registers it when true', () => {
    const disabled = RemindersModule.register(false);
    expect(disabled.controllers).toEqual([]);

    const enabled = RemindersModule.register(true);
    expect(enabled.controllers).toEqual([JobsController]);
  });
});
