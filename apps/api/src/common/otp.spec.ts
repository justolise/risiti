import { generateOtp, hashOtp, verifyOtp } from './otp';

describe('otp helpers', () => {
  it('generates 6-digit zero-padded OTP codes', () => {
    for (let i = 0; i < 20; i += 1) {
      const code = generateOtp();
      expect(code).toMatch(/^[0-9]{6}$/);
    }
  });

  it('hashes OTP with unique salt and verifies roundtrip', () => {
    const code = '048291';
    const hashA = hashOtp(code);
    const hashB = hashOtp(code);

    expect(hashA).not.toBe(hashB);
    expect(verifyOtp(code, hashA)).toBe(true);
    expect(verifyOtp(' 048291 ', hashA)).toBe(true);
    expect(verifyOtp('048292', hashA)).toBe(false);
  });

  it('returns false on malformed stored hashes', () => {
    expect(verifyOtp('123456', '')).toBe(false);
    expect(verifyOtp('123456', 'no-colon')).toBe(false);
    expect(verifyOtp('123456', 'salt:not-hex')).toBe(false);
    expect(verifyOtp('123456', 'salt:abcd')).toBe(false);
  });
});
