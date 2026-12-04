export const ETIMS_INVOICE_RE = /^[A-Z0-9][A-Z0-9/-]{3,39}$/;

/**
 * Normalises and validates an eTIMS invoice/control-unit number.
 */
export function validateInvoiceNo(raw: string): string {
  const normalized = raw.trim().toUpperCase();
  if (!ETIMS_INVOICE_RE.test(normalized)) {
    throw new Error(
      'Enter a valid eTIMS invoice number (4-40 characters: letters, numbers, hyphens, or slashes)',
    );
  }
  return normalized;
}
