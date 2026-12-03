import crypto from 'node:crypto';

/**
 * Generates a zero-padded numeric one-time passcode using a CSPRNG.
 */
export function generateOtp(digits = 6): string {
  if (!Number.isInteger(digits) || digits < 4 || digits > 10) {
    throw new Error('OTP length must be an integer between 4 and 10');
  }
  const max = 10 ** digits;
  return crypto.randomInt(0, max).toString().padStart(digits, '0');
}

/**
 * Hashes an OTP code with a unique random salt via scrypt (`salt:hexDigest`).
 */
export function hashOtp(code: string, salt?: string): string {
  const normalized = code.trim();
  if (!normalized) {
    throw new Error('OTP code cannot be empty');
  }
  const resolvedSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(normalized, resolvedSalt, 32).toString('hex');
  return `${resolvedSalt}:${derived}`;
}

/**
 * Verifies a candidate OTP code against a stored `salt:hexDigest` hash in constant time.
 */
export function verifyOtp(code: string, storedHash: string): boolean {
  const normalized = code.trim();
  if (!normalized || !storedHash) {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex || !/^[0-9a-f]+$/i.test(expectedHex)) {
    return false;
  }
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (expectedBuf.length !== 32) {
    return false;
  }
  const actualBuf = crypto.scryptSync(normalized, salt, 32);
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}
