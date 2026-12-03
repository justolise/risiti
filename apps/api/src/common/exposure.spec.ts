import Decimal from 'decimal.js';
import { calcExposure } from './exposure';

describe('calcExposure', () => {
  it('returns zeroes when expense list is empty', () => {
    expect(calcExposure([], '0.30')).toEqual({
      total: '0.00',
      compliantValue: '0.00',
      supportedValue: '0.00',
      atRiskValue: '0.00',
      compliantPct: '0.00',
      exposureAtRisk: '0.00',
      exposureDefensible: '0.00',
    });
  });

  it('returns zero exposure and 100% compliant when all expenses are COMPLIANT', () => {
    expect(
      calcExposure(
        [
          { amount: '10000.00', docStatus: 'COMPLIANT' },
          { amount: new Decimal('5000.50'), docStatus: 'COMPLIANT' },
        ],
        '0.30',
      ),
    ).toEqual({
      total: '15000.50',
      compliantValue: '15000.50',
      supportedValue: '0.00',
      atRiskValue: '0.00',
      compliantPct: '100.00',
      exposureAtRisk: '0.00',
      exposureDefensible: '0.00',
    });
  });

  it('splits mixed expenses accurately into compliant, defensible, and at-risk', () => {
    expect(
      calcExposure(
        [
          { amount: '5000.00', docStatus: 'COMPLIANT' },
          { amount: '3000.00', docStatus: 'SUPPORTED' },
          { amount: '2000.00', docStatus: 'AT_RISK' },
        ],
        '0.30',
      ),
    ).toEqual({
      total: '10000.00',
      compliantValue: '5000.00',
      supportedValue: '3000.00',
      atRiskValue: '2000.00',
      compliantPct: '50.00',
      exposureAtRisk: '600.00',
      exposureDefensible: '900.00',
    });
  });

  it('handles tax rate 0 and tax rate 1', () => {
    const rows = [
      { amount: '1234.56', docStatus: 'AT_RISK' as const },
      { amount: '1000.00', docStatus: 'SUPPORTED' as const },
    ];
    expect(calcExposure(rows, '0')).toMatchObject({
      exposureAtRisk: '0.00',
      exposureDefensible: '0.00',
    });
    expect(calcExposure(rows, '1')).toMatchObject({
      exposureAtRisk: '1234.56',
      exposureDefensible: '1000.00',
    });
  });

  it('handles large totals and ROUND_HALF_UP rounding', () => {
    const res = calcExposure(
      [
        { amount: '99999999.99', docStatus: 'AT_RISK' },
        { amount: '10.05', docStatus: 'SUPPORTED' },
      ],
      '0.30',
    );
    expect(res.total).toBe('100000010.04');
    expect(res.exposureAtRisk).toBe('30000000.00');
    expect(res.exposureDefensible).toBe('3.02'); // 10.05 * 0.30 = 3.015 -> 3.02
  });
});
