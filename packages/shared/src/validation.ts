export const KRA_PIN_REGEX = /^[AP][0-9]{9}[A-Z]$/i;
export const KRA_PIN_ERROR_MESSAGE =
  'That KRA PIN looks wrong. It should be a letter, 9 digits, and a letter.';
export const MPESA_CODE_REGEX = /^[A-Z0-9]{10}$/;

export const FULL_NAME_MIN_LENGTH = 2;
export const FULL_NAME_MAX_LENGTH = 100;
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 100;
export const BUSINESS_NAME_MIN_LENGTH = 2;
export const BUSINESS_NAME_MAX_LENGTH = 120;

export function isValidKraPin(pin: string): boolean {
  return KRA_PIN_REGEX.test(pin.trim());
}

export function normalizeKraPin(pin?: string): string | undefined {
  const trimmed = pin?.trim();
  return trimmed ? trimmed.toUpperCase() : undefined;
}

export function normalizeEmail(email: string): string {
  return email.toLowerCase().trim();
}
