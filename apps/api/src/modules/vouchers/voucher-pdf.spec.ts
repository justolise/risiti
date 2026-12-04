import { generateVoucherPdf } from './voucher-pdf';

describe('generateVoucherPdf', () => {
  it('returns a valid PDF buffer and never prints a supplier national ID', async () => {
    const buffer = await generateVoucherPdf({
      orgName: 'Demo Events Ltd',
      voucherNumber: 'PV-2026-00001',
      issuedAt: new Date('2026-06-01T10:00:00Z'),
      supplierName: 'Kamau Timber',
      supplierPhone: '+254712345678',
      supplierKraPin: null,
      supplierHasNationalId: true,
      expenseDescription: 'Roofing timber',
      expenseCategory: 'Materials',
      expenseDate: new Date('2026-06-01T00:00:00Z'),
      grossAmount: '12500.00',
      whtRate: '0.0000',
      whtAmount: '0.00',
      netPayable: '12500.00',
      payments: [
        {
          method: 'MPESA_MANUAL',
          mpesaReceipt: 'SJK48A9B2C',
          paidAt: new Date('2026-06-01T10:00:00Z'),
          amount: '12500.00',
        },
      ],
      acceptedAt: null,
      acceptedByName: null,
    });

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.subarray(0, 4).toString('ascii')).toBe('%PDF');
    expect(buffer.length).toBeGreaterThan(500);
    expect(buffer.toString('latin1')).not.toContain('28451903');
  });
});
