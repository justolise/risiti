import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';
import { ReportsService } from './reports.service';

describe('ReportsService', () => {
  const orgId = '11111111-1111-4111-8111-111111111111';
  const userId = '22222222-2222-4222-8222-222222222222';

  let prisma: {
    organization: { findUnique: jest.Mock };
    expense: { findMany: jest.Mock };
  };
  let audit: { log: jest.Mock };
  let service: ReportsService;

  beforeEach(() => {
    prisma = {
      organization: {
        findUnique: jest.fn().mockResolvedValue({
          corporateTaxRate: new Prisma.Decimal('0.3000'),
        }),
      },
      expense: { findMany: jest.fn() },
    };
    audit = { log: jest.fn().mockResolvedValue(undefined) };
    service = new ReportsService(
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
    );
  });

  it('builds UTF-8 BOM CSV with totals row, protects against formula injection, and logs audit', async () => {
    prisma.expense.findMany.mockResolvedValueOnce([
      {
        date: new Date('2026-12-01T00:00:00Z'),
        category: 'Materials',
        description: '=SUM(A1:A2)',
        amount: new Prisma.Decimal('1000.00'),
        docStatus: 'AT_RISK',
        etimsInvoiceNo: null,
        supplier: { name: 'Wanjiku Timber', kraPin: null },
        vouchers: [{ number: 'PV-2026-00001' }],
        payments: [{ mpesaReceipt: 'QK12345678' }],
      },
    ]);

    const res = await service.generateExposureReport({
      orgId,
      userId,
      from: '2026-12-01',
      to: '2026-12-31',
      format: 'csv',
      ip: '127.0.0.1',
    });

    expect(res.format).toBe('csv');
    if (res.format === 'csv') {
      const text = res.buffer.toString('utf8');
      expect(text.startsWith('\uFEFF')).toBe(true);
      expect(text).toContain("'=SUM(A1:A2)");
      expect(text).toContain(',TOTAL,,,1 expenses,1000.00,,300.00,,,');
      expect(res.fileName).toBe('risiti-exposure-2026-12-01-2026-12-31.csv');
    }

    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'REPORT_EXPORTED', orgId, actorId: userId }),
    );
  });

  it('throws 400 when rows exceed 10,000', async () => {
    const huge = Array.from({ length: 10_001 }, () => ({}));
    prisma.expense.findMany.mockResolvedValueOnce(huge);

    await expect(
      service.generateExposureReport({
        orgId,
        userId,
        from: '2026-12-01',
        to: '2026-12-31',
        format: 'json',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
