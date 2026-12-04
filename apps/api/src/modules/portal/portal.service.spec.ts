import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import type { SmsProvider } from '../../adapters/sms/sms.provider';
import { encryptField } from '../../common/crypto';
import { hashOtp } from '../../common/otp';
import type { PrismaService } from '../../prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import type { ExpensesService } from '../expenses/expenses.service';
import type { StorageService } from '../storage/storage.interface';
import type { VouchersService } from '../vouchers/vouchers.service';
import type { PortalContext } from './portal-token.guard';
import { PortalService } from './portal.service';

describe('PortalService', () => {
  const testKey = randomBytes(32).toString('base64');
  const orgId = '11111111-1111-4111-8111-111111111111';
  const supplierId = '22222222-2222-4222-8222-222222222222';
  const inviteId = '33333333-3333-4333-8333-333333333333';
  const voucherId = '44444444-4444-4444-8444-444444444444';
  const expenseId = '55555555-5555-4555-8555-555555555555';
  const ctx: PortalContext = { inviteId, supplierId, orgId };

  let prisma: {
    supplier: { findFirst: jest.Mock; update: jest.Mock };
    supplierInvite: { findFirst: jest.Mock };
    attachment: { findMany: jest.Mock; create: jest.Mock };
    voucher: { findMany: jest.Mock; findFirst: jest.Mock; update: jest.Mock };
    voucherOtp: { findFirst: jest.Mock; updateMany: jest.Mock; create: jest.Mock; update: jest.Mock };
    expense: { findMany: jest.Mock };
    $transaction: jest.Mock;
  };
  let storage: jest.Mocked<StorageService>;
  let sms: { send: jest.Mock };
  let expensesService: {
    recomputeStatusesForSupplier: jest.Mock;
    recomputeExpenseStatus: jest.Mock;
    verifyAndLinkEtims: jest.Mock;
  };
  let vouchersService: { regeneratePdf: jest.Mock };
  let audit: { log: jest.Mock };
  let service: PortalService;

  beforeAll(() => {
    process.env.FIELD_ENCRYPTION_KEY = testKey;
  });

  beforeEach(() => {
    prisma = {
      supplier: { findFirst: jest.fn(), update: jest.fn() },
      supplierInvite: { findFirst: jest.fn() },
      attachment: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() },
      voucher: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn(), update: jest.fn() },
      voucherOtp: {
        findFirst: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn().mockResolvedValue({ id: 'otp-1' }),
        update: jest.fn(),
      },
      expense: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    };
    storage = {
      driver: 'local',
      put: jest.fn().mockResolvedValue(undefined),
      getSignedUrl: jest.fn(),
      delete: jest.fn(),
    };
    sms = {
      send: jest.fn().mockResolvedValue({ delivered: true, driver: 'console' }),
    };
    expensesService = {
      recomputeStatusesForSupplier: jest.fn().mockResolvedValue(undefined),
      recomputeExpenseStatus: jest.fn().mockResolvedValue('SUPPORTED'),
      verifyAndLinkEtims: jest.fn().mockResolvedValue({}),
    };
    vouchersService = {
      regeneratePdf: jest.fn().mockResolvedValue({}),
    };
    audit = { log: jest.fn().mockResolvedValue(undefined) };

    service = new PortalService(
      prisma as unknown as PrismaService,
      storage,
      sms as unknown as SmsProvider,
      expensesService as unknown as ExpensesService,
      vouchersService as unknown as VouchersService,
      audit as unknown as AuditService,
    );
  });

  it('masks nationalId and phone in getPortalData', async () => {
    prisma.supplier.findFirst.mockResolvedValue({
      id: supplierId,
      orgId,
      name: 'Wanjiku Timber',
      phone: '+254712345678',
      email: 'wanjiku@example.com',
      kraPin: 'A012345678Z',
      nationalId: encryptField('28451903', testKey),
      etimsReady: false,
      consentAt: null,
      status: 'PENDING',
      org: { name: 'Demo Events Ltd' },
    });
    prisma.supplierInvite.findFirst.mockResolvedValue({
      expiresAt: new Date('2026-12-17T00:00:00Z'),
      openedAt: new Date('2026-12-03T10:00:00Z'),
    });

    const data = await service.getPortalData(ctx);
    expect(data.organization.name).toBe('Demo Events Ltd');
    expect(data.supplier.nationalIdMasked).toBe('****1903');
    expect(data.supplier.hasNationalId).toBe(true);
    expect(data.supplier.phone).toBe('+254712***678');
  });

  it('issues 6-digit OTP via SMS and includes devOtp in non-production console mode', async () => {
    prisma.voucher.findFirst.mockResolvedValue({
      id: voucherId,
      number: 'VCH-2026-0001',
      status: 'ISSUED',
      netPayable: new Prisma.Decimal('4750.00'),
    });
    prisma.supplier.findFirst.mockResolvedValue({
      id: supplierId,
      phone: '+254712345678',
    });

    const res = await service.requestVoucherOtp(ctx, voucherId, '127.0.0.1');

    expect(res.voucherId).toBe(voucherId);
    expect(res.devOtp).toMatch(/^[0-9]{6}$/);
    expect(prisma.voucherOtp.create).toHaveBeenCalled();
    expect(sms.send).toHaveBeenCalledWith(
      '+254712345678',
      expect.stringContaining('VCH-2026-0001'),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'voucher_otp.requested', entityId: voucherId }),
      prisma,
    );
  });

  it('omits devOtp in production when DEMO_MODE=false and returns devOtp in production when DEMO_MODE=true', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevDemoMode = process.env.DEMO_MODE;
    try {
      prisma.voucher.findFirst.mockResolvedValue({
        id: voucherId,
        number: 'VCH-2026-0001',
        status: 'ISSUED',
        netPayable: new Prisma.Decimal('4750.00'),
      });
      prisma.supplier.findFirst.mockResolvedValue({
        id: supplierId,
        phone: '+254712345678',
      });

      process.env.NODE_ENV = 'production';
      process.env.DEMO_MODE = 'false';
      const prodRes = await service.requestVoucherOtp(ctx, voucherId, '127.0.0.1');
      expect(prodRes.devOtp).toBeUndefined();

      process.env.DEMO_MODE = 'true';
      const demoProdRes = await service.requestVoucherOtp(ctx, voucherId, '127.0.0.1');
      expect(demoProdRes.devOtp).toMatch(/^[0-9]{6}$/);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      process.env.DEMO_MODE = prevDemoMode;
    }
  });

  it('rejects wrong OTP codes, increments attempts, and blocks at 5 failed attempts', async () => {
    const validHash = hashOtp('123456');
    prisma.voucher.findFirst.mockResolvedValue({
      id: voucherId,
      expenseId,
      number: 'VCH-2026-0001',
      status: 'ISSUED',
      expense: { description: 'Timber delivery', date: new Date('2026-12-01') },
    });
    prisma.voucherOtp.findFirst.mockResolvedValue({
      id: 'otp-1',
      voucherId,
      supplierId,
      codeHash: validHash,
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 4,
      usedAt: null,
    });
    prisma.voucherOtp.update.mockResolvedValue({ attempts: 5 });

    await expect(
      service.acceptVoucher(ctx, voucherId, { code: '999999', acceptedByName: 'Wanjiku' }, '10.0.0.1'),
    ).rejects.toThrow(BadRequestException);

    expect(prisma.voucherOtp.update).toHaveBeenCalledWith({
      where: { id: 'otp-1' },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });

    prisma.voucherOtp.findFirst.mockResolvedValueOnce({
      id: 'otp-1',
      voucherId,
      supplierId,
      codeHash: validHash,
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 5,
      usedAt: null,
    });
    await expect(
      service.acceptVoucher(ctx, voucherId, { code: '123456', acceptedByName: 'Wanjiku' }, '10.0.0.1'),
    ).rejects.toThrow(/Too many incorrect code attempts/);
  });

  it('accepts voucher on valid OTP, regenerates PDF, and recomputes expense status', async () => {
    const validHash = hashOtp('654321');
    const acceptedAt = new Date('2026-12-03T12:00:00Z');
    prisma.voucher.findFirst.mockResolvedValue({
      id: voucherId,
      expenseId,
      number: 'VCH-2026-0001',
      status: 'ISSUED',
      expense: { description: 'Timber delivery', date: new Date('2026-12-01') },
    });
    prisma.voucherOtp.findFirst.mockResolvedValue({
      id: 'otp-1',
      voucherId,
      supplierId,
      codeHash: validHash,
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
      usedAt: null,
    });
    prisma.voucher.update.mockResolvedValue({
      id: voucherId,
      number: 'VCH-2026-0001',
      status: 'ACCEPTED',
      grossAmount: new Prisma.Decimal('5000.00'),
      whtRate: new Prisma.Decimal('0.0500'),
      whtAmount: new Prisma.Decimal('250.00'),
      netPayable: new Prisma.Decimal('4750.00'),
      issuedAt: new Date('2026-12-01T08:00:00Z'),
      acceptedAt,
      acceptedByName: 'Jane Wanjiku',
      expense: { description: 'Timber delivery', date: new Date('2026-12-01') },
    });

    const result = await service.acceptVoucher(
      ctx,
      voucherId,
      { code: '654321', acceptedByName: 'Jane Wanjiku' },
      '197.232.1.1',
    );

    expect(result.voucher.status).toBe('ACCEPTED');
    expect(result.voucher.acceptedByName).toBe('Jane Wanjiku');
    expect(vouchersService.regeneratePdf).toHaveBeenCalledWith(orgId, voucherId);
    expect(expensesService.recomputeExpenseStatus).toHaveBeenCalledWith(expenseId, orgId);
  });

  it('scopes submitEtims strictly to ctx.supplierId and ctx.orgId', async () => {
    await service.submitEtims(ctx, { expenseId, invoiceNo: 'INV-2026-001' }, '127.0.0.1');

    expect(expensesService.verifyAndLinkEtims).toHaveBeenCalledWith({
      orgId,
      expenseId,
      invoiceNo: 'INV-2026-001',
      actorType: 'SUPPLIER',
      actorId: supplierId,
      expectedSupplierId: supplierId,
      ip: '127.0.0.1',
    });
  });

  it('throws 404 when getPortalData finds no active supplier', async () => {
    prisma.supplier.findFirst.mockResolvedValue(null);
    prisma.supplierInvite.findFirst.mockResolvedValue(null);

    await expect(service.getPortalData(ctx)).rejects.toThrow(NotFoundException);
  });
});
