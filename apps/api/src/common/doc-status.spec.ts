import { computeDocStatus } from './doc-status';

describe('computeDocStatus', () => {
  it('returns COMPLIANT whenever etimsVerifiedAt is set, even if other docs are missing', () => {
    expect(
      computeDocStatus({
        etimsVerifiedAt: new Date('2026-01-15T10:00:00Z'),
        hasPaymentProof: false,
        hasVoucher: false,
        supplierHasIdentity: false,
      }),
    ).toBe('COMPLIANT');
  });

  it('returns SUPPORTED when no eTIMS invoice exists but payment proof, voucher, and supplier identity all exist', () => {
    expect(
      computeDocStatus({
        etimsVerifiedAt: null,
        hasPaymentProof: true,
        hasVoucher: true,
        supplierHasIdentity: true,
      }),
    ).toBe('SUPPORTED');
  });

  it.each([
    { hasPaymentProof: false, hasVoucher: true, supplierHasIdentity: true },
    { hasPaymentProof: true, hasVoucher: false, supplierHasIdentity: true },
    { hasPaymentProof: true, hasVoucher: true, supplierHasIdentity: false },
    { hasPaymentProof: false, hasVoucher: false, supplierHasIdentity: false },
  ])('returns AT_RISK when any required supporting piece is missing: %j', (flags) => {
    expect(computeDocStatus({ etimsVerifiedAt: null, ...flags })).toBe('AT_RISK');
  });
});
