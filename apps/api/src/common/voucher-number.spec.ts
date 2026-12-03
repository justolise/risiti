import { formatVoucherNumber } from './voucher-number';

describe('formatVoucherNumber', () => {
  it('pads sequence numbers up to 5 digits', () => {
    expect(formatVoucherNumber(2026, 1)).toBe('PV-2026-00001');
    expect(formatVoucherNumber(2026, 42)).toBe('PV-2026-00042');
    expect(formatVoucherNumber(2026, 99999)).toBe('PV-2026-99999');
  });

  it('does not truncate sequence numbers greater than 99999', () => {
    expect(formatVoucherNumber(2026, 100000)).toBe('PV-2026-100000');
    expect(formatVoucherNumber(2027, 1234567)).toBe('PV-2027-1234567');
  });

  it('rejects invalid year or non-positive sequence', () => {
    expect(() => formatVoucherNumber(2026, 0)).toThrow();
    expect(() => formatVoucherNumber(2026, -1)).toThrow();
    expect(() => formatVoucherNumber(99, 1)).toThrow();
  });
});
