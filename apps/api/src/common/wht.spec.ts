import Decimal from 'decimal.js';
import { calcWht } from './wht';

describe('calcWht', () => {
  it('applies WHT only when gross >= threshold (including exact boundary)', () => {
    const below = calcWht('999.99', '0.05', '1000.00');
    expect(below.gross.toFixed(2)).toBe('999.99');
    expect(below.wht.toFixed(2)).toBe('0.00');
    expect(below.net.toFixed(2)).toBe('999.99');

    const exact = calcWht('1000.00', '0.05', '1000.00');
    expect(exact.gross.toFixed(2)).toBe('1000.00');
    expect(exact.wht.toFixed(2)).toBe('50.00');
    expect(exact.net.toFixed(2)).toBe('950.00');

    const above = calcWht('1000.01', '0.05', '1000.00');
    expect(above.wht.toFixed(2)).toBe('50.00');
    expect(above.net.toFixed(2)).toBe('950.01');
  });

  it('returns wht 0 when rate is 0', () => {
    const res = calcWht('25000.00', 0, 0);
    expect(res.gross.toFixed(2)).toBe('25000.00');
    expect(res.wht.toFixed(2)).toBe('0.00');
    expect(res.net.toFixed(2)).toBe('25000.00');
  });

  it('rounds half up to 2 decimal places (12345.675 -> 12345.68, 100.50 * 0.05 -> 5.03)', () => {
    const roundedGross = calcWht('12345.675', '0.10', '0');
    expect(roundedGross.gross.toFixed(2)).toBe('12345.68');
    expect(roundedGross.wht.toFixed(2)).toBe('1234.57');
    expect(roundedGross.net.toFixed(2)).toBe('11111.11');

    const halfCentWht = calcWht('100.50', '0.05', '0');
    expect(halfCentWht.wht.toFixed(2)).toBe('5.03');
    expect(halfCentWht.net.toFixed(2)).toBe('95.47');
  });

  it('handles large amounts and string, number, and Decimal inputs identically', () => {
    const fromStrings = calcWht('99999999.99', '0.10', '0');
    const fromNumbers = calcWht(99999999.99, 0.1, 0);
    const fromDecimals = calcWht(
      new Decimal('99999999.99'),
      new Decimal('0.10'),
      new Decimal('0'),
    );

    expect(fromStrings.wht.toFixed(2)).toBe('10000000.00');
    expect(fromStrings.net.toFixed(2)).toBe('89999999.99');
    expect(fromNumbers.wht.toFixed(2)).toBe(fromStrings.wht.toFixed(2));
    expect(fromDecimals.net.toFixed(2)).toBe(fromStrings.net.toFixed(2));
  });
});
