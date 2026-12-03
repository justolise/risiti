import crypto from 'node:crypto';

/**
 * Generates a URL-safe cryptographically random opaque token.
 */
export function generateToken(bytes = 32): string {
  if (!Number.isInteger(bytes) || bytes < 16) {
    throw new Error('Token byte length must be an integer >= 16');
  }
  return crypto.randomBytes(bytes).toString('base64url');
}

/**
 * Computes a deterministic SHA-256 hex digest of a raw token for database lookup.
 */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

/**
 * Constant-time comparison between two token or digest strings.
 */
export function timingSafeCompareToken(a: string, b: string): boolean {
  if (!a || !b) {
    return false;
  }
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}
