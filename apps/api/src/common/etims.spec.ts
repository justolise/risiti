import { validateInvoiceNo } from './etims';

describe('validateInvoiceNo', () => {
  it('normalises and accepts valid invoice numbers', () => {
    expect(validateInvoiceNo('  inv-2026-0042 ')).toBe('INV-2026-0042');
    expect(validateInvoiceNo('SCU001/2026/981')).toBe('SCU001/2026/981');
  });

  it('rejects empty, too short, or invalid invoice formats', () => {
    expect(() => validateInvoiceNo('')).toThrow();
    expect(() => validateInvoiceNo('123')).toThrow();
    expect(() => validateInvoiceNo('INV 2026')).toThrow();
    expect(() => validateInvoiceNo('-INV2026')).toThrow();
  });
});
