import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../prisma/prisma.service';
import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  const orgId = '11111111-1111-4111-8111-111111111111';

  let prisma: {
    organization: { findUnique: jest.Mock };
    expense: { findMany: jest.Mock };
  };
  let service: DashboardService;

  beforeEach(() => {
    prisma = {
      organization: {
        findUnique: jest.fn().mockResolvedValue({
          corporateTaxRate: new Prisma.Decimal('0.3000'),
        }),
      },
      expense: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    service = new DashboardService(prisma as unknown as PrismaService);
  });

  it('scopes summary queries to orgId and deletedAt: null and calculates period deltas', async () => {
    prisma.expense.findMany
      .mockResolvedValueOnce([
        {
          amount: new Prisma.Decimal('10000.00'),
          docStatus: 'COMPLIANT',
          supplierId: 's1',
          supplier: { status: 'COMPLIANT' },
        },
        {
          amount: new Prisma.Decimal('5000.00'),
          docStatus: 'SUPPORTED',
          supplierId: 's2',
          supplier: { status: 'PENDING' },
        },
        {
          amount: new Prisma.Decimal('5000.00'),
          docStatus: 'AT_RISK',
          supplierId: 's3',
          supplier: { status: 'INFORMAL' },
        },
      ])
      .mockResolvedValueOnce([
        {
          amount: new Prisma.Decimal('10000.00'),
          docStatus: 'AT_RISK',
        },
      ]);

    const res = await service.getSummary(orgId, {
      from: '2026-12-01',
      to: '2026-12-31',
    });

    for (const call of prisma.expense.findMany.mock.calls) {
      expect(call[0].where.orgId).toBe(orgId);
      expect(call[0].where.deletedAt).toBeNull();
    }

    expect(res.total).toBe('20000.00');
    expect(res.compliantPct).toBe('50.00');
    expect(res.exposureAtRisk).toBe('1500.00');
    expect(res.exposureDefensible).toBe('1500.00');
    expect(res.suppliersNeedingOnboarding).toBe(2);
    expect(res.previous.exposureAtRisk).toBe('3000.00');
    expect(res.deltas.exposureAtRiskPct).toBe('-50.0');
  });

  it('fills missing months with zeros in trend', async () => {
    prisma.expense.findMany.mockResolvedValueOnce([]);
    const trend = await service.getTrend(orgId, 3);
    expect(trend).toHaveLength(3);
    expect(trend[0]).toMatchObject({
      atRiskExposure: '0.00',
      defensibleExposure: '0.00',
      totalSpend: '0.00',
      compliantPct: '0.00',
    });
  });

  it('sorts top-risk suppliers by atRiskAmount desc with compliantShare', async () => {
    prisma.expense.findMany.mockResolvedValueOnce([
      {
        supplierId: 's1',
        amount: new Prisma.Decimal('1000.00'),
        docStatus: 'AT_RISK',
        supplier: { name: 'Alpha' },
      },
      {
        supplierId: 's2',
        amount: new Prisma.Decimal('5000.00'),
        docStatus: 'AT_RISK',
        supplier: { name: 'Beta' },
      },
      {
        supplierId: 's2',
        amount: new Prisma.Decimal('5000.00'),
        docStatus: 'COMPLIANT',
        supplier: { name: 'Beta' },
      },
    ]);

    const top = await service.getTopRiskSuppliers(orgId, {
      from: '2026-12-01',
      to: '2026-12-31',
      limit: 5,
    });

    expect(top).toEqual([
      {
        supplierId: 's2',
        name: 'Beta',
        atRiskAmount: '5000.00',
        totalSpend: '10000.00',
        compliantShare: '0.5000',
      },
      {
        supplierId: 's1',
        name: 'Alpha',
        atRiskAmount: '1000.00',
        totalSpend: '1000.00',
        compliantShare: '0.0000',
      },
    ]);
  });

  it('derives action queue nextAction in strict compliance order', async () => {
    const baseDate = new Date('2026-11-01T00:00:00Z');
    prisma.expense.findMany.mockResolvedValueOnce([
      {
        id: 'e1',
        date: baseDate,
        description: 'Missing ID',
        amount: new Prisma.Decimal('1000.00'),
        supplierId: 's1',
        supplier: { name: 'Sup1', kraPin: null, nationalId: null },
        attachments: [],
        payments: [],
        vouchers: [],
      },
      {
        id: 'e2',
        date: baseDate,
        description: 'Missing payment',
        amount: new Prisma.Decimal('2000.00'),
        supplierId: 's2',
        supplier: { name: 'Sup2', kraPin: 'A012345678Z', nationalId: null },
        attachments: [],
        payments: [],
        vouchers: [],
      },
      {
        id: 'e3',
        date: baseDate,
        description: 'Missing voucher',
        amount: new Prisma.Decimal('3000.00'),
        supplierId: 's3',
        supplier: { name: 'Sup3', kraPin: 'A012345678Z', nationalId: null },
        attachments: [{ id: 'a1' }],
        payments: [{ mpesaReceipt: null }],
        vouchers: [],
      },
      {
        id: 'e4',
        date: baseDate,
        description: 'Needs eTIMS only',
        amount: new Prisma.Decimal('4000.00'),
        supplierId: 's4',
        supplier: { name: 'Sup4', kraPin: 'A012345678Z', nationalId: null },
        attachments: [{ id: 'a2' }],
        payments: [{ mpesaReceipt: 'ABC1234567' }],
        vouchers: [{ status: 'ISSUED' }],
      },
    ]);

    const queue = await service.getActionQueue(orgId, 10);
    expect(queue.map((q) => q.nextAction)).toEqual([
      'Add supplier ID or KRA PIN',
      'Record payment',
      'Issue voucher',
      'Add eTIMS invoice',
    ]);
  });
});
