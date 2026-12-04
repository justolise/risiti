import { LiveKraAdapterStub, MockKraAdapter } from './kra.adapter';

describe('MockKraAdapter', () => {
  const adapter = new MockKraAdapter('test');

  it('returns PIN_MISMATCH when supplier PIN fails format validation', async () => {
    const res = await adapter.verifyInvoice({
      supplierPin: 'INVALID',
      invoiceNo: 'INV-2026-001',
      amount: '5000.00',
    });
    expect(res.status).toBe('PIN_MISMATCH');
  });

  it('returns NOT_FOUND when invoice number ends in 0', async () => {
    const res = await adapter.verifyInvoice({
      supplierPin: 'A012345678Z',
      invoiceNo: 'INV-2026-010',
      amount: '5000.00',
    });
    expect(res.status).toBe('NOT_FOUND');
  });

  it('returns AMOUNT_MISMATCH when invoice number ends in 9', async () => {
    const res = await adapter.verifyInvoice({
      supplierPin: 'A012345678Z',
      invoiceNo: 'INV-2026-019',
      amount: '5000.00',
    });
    expect(res.status).toBe('AMOUNT_MISMATCH');
  });

  it('returns VERIFIED for all other valid inputs', async () => {
    const res = await adapter.verifyInvoice({
      supplierPin: 'P051234567Z',
      invoiceNo: 'INV-2026-015',
      amount: '5000.00',
    });
    expect(res.status).toBe('VERIFIED');
    expect(res.checkedAt).toBeInstanceOf(Date);
  });

  it('validates PIN format in verifyPin', async () => {
    expect((await adapter.verifyPin('invalid')).valid).toBe(false);
    const valid = await adapter.verifyPin('a012345678z');
    expect(valid.valid).toBe(true);
    expect(valid.registeredName).toContain('A012345678Z');
  });
});

describe('LiveKraAdapterStub', () => {
  it('throws NotImplementedException', async () => {
    const stub = new LiveKraAdapterStub();
    await expect(
      stub.verifyInvoice({
        supplierPin: 'P051234567Z',
        invoiceNo: 'INV-1001',
        amount: '100.00',
      }),
    ).rejects.toThrow();
    await expect(stub.verifyPin('P051234567Z')).rejects.toThrow();
  });
});
