import Decimal from 'decimal.js';
import { formatKesAmount, parseAmount, roundMoney, sumMoney, toMoneyString } from './money';

describe('money', () => {
  describe('parseAmount', () => {
    it('parses valid positive amounts up to 99,999,999.99 with at most 2 decimals', () => {
      expect(parseAmount('0.01').toFixed(2)).toBe('0.01');
      expect(parseAmount('1250').toFixed(2)).toBe('1250.00');
      expect(parseAmount(' 450.5 ').toFixed(2)).toBe('450.50');
      expect(parseAmount('99999999.99').toFixed(2)).toBe('99999999.99');
    });

    it('rejects zero, negative, over-max, >2 decimals, and non-numeric strings', () => {
      expect(() => parseAmount('0')).toThrow();
      expect(() => parseAmount('0.00')).toThrow();
      expect(() => parseAmount('-10')).toThrow();
      expect(() => parseAmount('100000000.00')).toThrow();
      expect(() => parseAmount('99999999.999')).toThrow();
      expect(() => parseAmount('10.123')).toThrow();
      expect(() => parseAmount('1,200.00')).toThrow();
      expect(() => parseAmount('1e3')).toThrow();
      expect(() => parseAmount('')).toThrow();
    });
  });

  describe('rounding and formatting helpers', () => {
    it('uses half-up rounding to 2 decimal places without floating-point drift', () => {
      expect(roundMoney('10.005').toFixed(2)).toBe('10.01');
      expect(roundMoney('10.004').toFixed(2)).toBe('10.00');
      expect(toMoneyString(new Decimal('0.1').plus('0.2'))).toBe('0.30');
    });

    it('sums decimal amounts accurately and formats KES strings', () => {
      const total = sumMoney(['0.10', '0.20', '1250.75']);
      expect(total.toFixed(2)).toBe('1251.05');
      expect(formatKesAmount(total)).toBe('KES 1,251.05');
    });
  });
});
