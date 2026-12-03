import { randomBytes } from 'node:crypto';
import { decryptField, encryptField, maskId, maskPhone } from './crypto';

describe('crypto', () => {
  const key = randomBytes(32).toString('base64');

  it('encrypts and decrypts national ID values with AES-256-GCM', () => {
    const plaintext = '28451903';
    const encryptedA = encryptField(plaintext, key);
    const encryptedB = encryptField(plaintext, key);

    expect(encryptedA).not.toContain(plaintext);
    expect(encryptedA).not.toBe(encryptedB);
    expect(decryptField(encryptedA, key)).toBe(plaintext);
    expect(decryptField(encryptedB, key)).toBe(plaintext);
  });

  it('detects tampering with ciphertext, IV, or auth tag', () => {
    const encrypted = encryptField('28451903', key);
    const parts = encrypted.split(':');
    const tamperedCipher = Buffer.from(parts[3], 'base64');
    tamperedCipher[0] ^= 0xff;
    const tampered = [parts[0], parts[1], parts[2], tamperedCipher.toString('base64')].join(':');

    expect(() => decryptField(tampered, key)).toThrow();
    expect(() => decryptField('bad-format', key)).toThrow();
  });

  it('rejects decryption with the wrong key or invalid key length', () => {
    const encrypted = encryptField('28451903', key);
    const otherKey = randomBytes(32).toString('base64');
    expect(() => decryptField(encrypted, otherKey)).toThrow();
    expect(() => encryptField('28451903', 'short')).toThrow();
  });

  it('masks phones and national IDs for list responses', () => {
    expect(maskPhone('+254712345678')).toBe('+254712***678');
    expect(maskId('28451903')).toBe('****1903');
    expect(maskId('1234')).toBe('****');
  });
});
