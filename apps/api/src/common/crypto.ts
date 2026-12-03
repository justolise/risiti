import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const VERSION_PREFIX = 'v1';

function resolveKey(keyBase64?: string): Buffer {
  const raw = keyBase64 ?? process.env.FIELD_ENCRYPTION_KEY;
  if (!raw) {
    throw new Error('FIELD_ENCRYPTION_KEY is not configured');
  }
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32) {
    throw new Error('FIELD_ENCRYPTION_KEY must decode to 32 bytes');
  }
  return key;
}

export function encryptField(plaintext: string, keyBase64?: string): string {
  const key = resolveKey(keyBase64);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VERSION_PREFIX}:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptField(ciphertext: string, keyBase64?: string): string {
  const key = resolveKey(keyBase64);
  const parts = ciphertext.split(':');
  if (parts.length !== 4 || parts[0] !== VERSION_PREFIX) {
    throw new Error('Invalid encrypted payload format');
  }
  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const encrypted = Buffer.from(parts[3], 'base64');
  if (iv.length !== IV_BYTES || tag.length !== 16) {
    throw new Error('Invalid encrypted payload parameters');
  }

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

export function maskPhone(phone: string): string {
  const trimmed = phone.trim();
  if (trimmed.length <= 7) {
    return '*'.repeat(trimmed.length);
  }
  const prefix = trimmed.slice(0, 7);
  const suffix = trimmed.slice(-3);
  const hiddenCount = Math.max(3, trimmed.length - prefix.length - suffix.length);
  return `${prefix}${'*'.repeat(hiddenCount)}${suffix}`;
}

export function maskId(id: string): string {
  const trimmed = id.trim();
  if (trimmed.length <= 4) {
    return '*'.repeat(Math.max(4, trimmed.length));
  }
  return `${'*'.repeat(trimmed.length - 4)}${trimmed.slice(-4)}`;
}
