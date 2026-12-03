import {
  computeDocStatus,
  hasActiveVoucherStatus,
  hasRecordedPaymentProof,
} from './doc-status';

describe('doc-status', () => {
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

  describe('Day 3 payment proof and voucher rules', () => {
    it('requires at least one RECORDED payment plus either an mpesaReceipt or a PAYMENT_PROOF attachment', () => {
      expect(
        hasRecordedPaymentProof({ recordedPayments: [], hasPaymentProofAttachment: true }),
      ).toBe(false);
      expect(
        hasRecordedPaymentProof({
          recordedPayments: [{ mpesaReceipt: null }],
          hasPaymentProofAttachment: false,
        }),
      ).toBe(false);
      expect(
        hasRecordedPaymentProof({
          recordedPayments: [{ mpesaReceipt: 'SJK48A9B2C' }],
          hasPaymentProofAttachment: false,
        }),
      ).toBe(true);
      expect(
        hasRecordedPaymentProof({
          recordedPayments: [{ mpesaReceipt: null }],
          hasPaymentProofAttachment: true,
        }),
      ).toBe(true);
    });

    it('counts ISSUED and ACCEPTED vouchers as active, and ignores VOIDED vouchers', () => {
      expect(hasActiveVoucherStatus([])).toBe(false);
      expect(hasActiveVoucherStatus([{ status: 'VOIDED' }])).toBe(false);
      expect(hasActiveVoucherStatus([{ status: 'ISSUED' }])).toBe(true);
      expect(hasActiveVoucherStatus([{ status: 'VOIDED' }, { status: 'ACCEPTED' }])).toBe(true);
    });
  });
});
