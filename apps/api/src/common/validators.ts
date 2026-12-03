import { KRA_PIN_ERROR_MESSAGE, KRA_PIN_REGEX, MPESA_CODE_REGEX } from '@risiti/shared';

export const KRA_PIN_RE = KRA_PIN_REGEX;
export const KRA_PIN_ERROR_MSG = KRA_PIN_ERROR_MESSAGE;
export const MPESA_CODE_RE = MPESA_CODE_REGEX;

const KENYAN_LOCAL_9_RE = /^[17][0-9]{8}$/;

export function normaliseKenyanPhone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-()]/g, '');
  if (!cleaned) {
    throw new Error('Phone number is required');
  }

  let subscriber: string;
  if (cleaned.startsWith('+254')) {
    subscriber = cleaned.slice(4);
  } else if (cleaned.startsWith('254')) {
    subscriber = cleaned.slice(3);
  } else if (cleaned.startsWith('0')) {
    subscriber = cleaned.slice(1);
  } else {
    subscriber = cleaned;
  }

  if (!KENYAN_LOCAL_9_RE.test(subscriber)) {
    throw new Error('Enter a valid Kenyan phone number (e.g. 0712345678 or +254712345678)');
  }

  return `+254${subscriber}`;
}

export function normaliseKraPin(raw: string): string {
  const pin = raw.trim().toUpperCase();
  if (!KRA_PIN_RE.test(pin)) {
    throw new Error(KRA_PIN_ERROR_MSG);
  }
  return pin;
}
