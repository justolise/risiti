import { generateToken, hashToken, timingSafeCompareToken } from './token';

describe('token helpers', () => {
  it('generates URL-safe opaque tokens with distinct values', () => {
    const a = generateToken();
    const b = generateToken();

    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(40);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('rejects byte lengths below 16', () => {
    expect(() => generateToken(8)).toThrow(/16/);
  });

  it('hashes deterministically to 64 hex chars and does not expose input', () => {
    const raw = 'sample-secret-token-value';
    const digest = hashToken(raw);

    expect(digest).toHaveLength(64);
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    expect(digest).not.toContain(raw);
    expect(hashToken(raw)).toBe(digest);
  });

  it('compares tokens in constant time', () => {
    const raw = generateToken();
    expect(timingSafeCompareToken(raw, raw)).toBe(true);
    expect(timingSafeCompareToken(raw, `${raw}x`)).toBe(false);
    expect(timingSafeCompareToken(raw, `${raw.slice(0, -1)}A`)).toBe(false);
    expect(timingSafeCompareToken('', raw)).toBe(false);
  });
});
