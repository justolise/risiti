export function formatVoucherNumber(year: number, seq: number): string {
  if (!Number.isInteger(year) || year < 1900 || year > 9999) {
    throw new Error('Voucher year must be a 4-digit integer');
  }
  if (!Number.isInteger(seq) || seq < 1) {
    throw new Error('Voucher sequence must be a positive integer');
  }
  return `PV-${year}-${String(seq).padStart(5, '0')}`;
}
