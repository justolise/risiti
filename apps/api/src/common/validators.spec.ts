import { KRA_PIN_RE, MPESA_CODE_RE, normaliseKenyanPhone, normaliseKraPin } from './validators';

describe('validators', () => {
  describe('KRA_PIN_RE & normaliseKraPin', () => {
    it('accepts uppercase and lowercase KRA PINs for individuals (A) and companies (P)', () => {
      expect(KRA_PIN_RE.test('A012345678Z')).toBe(true);
      expect(KRA_PIN_RE.test('p051234567z')).toBe(true);
      expect(normaliseKraPin(' p051234567z ')).toBe('P051234567Z');
    });

    it('rejects malformed KRA PINs', () => {
      expect(KRA_PIN_RE.test('B012345678Z')).toBe(false);
      expect(KRA_PIN_RE.test('A01234567Z')).toBe(false);
      expect(KRA_PIN_RE.test('A0123456789Z')).toBe(false);
      expect(KRA_PIN_RE.test('A0123456781')).toBe(false);
      expect(() => normaliseKraPin('invalid')).toThrow(
        'That KRA PIN looks wrong. It should be a letter, 9 digits, and a letter.',
      );
    });
  });

  describe('normaliseKenyanPhone', () => {
    it.each([
      ['0712345678', '+254712345678'],
      ['0112345678', '+254112345678'],
      ['712345678', '+254712345678'],
      ['112345678', '+254112345678'],
      ['+254712345678', '+254712345678'],
      ['254712345678', '+254712345678'],
      ['+254 712-345 678', '+254712345678'],
      ['0712 345 678', '+254712345678'],
    ])('normalises %s to %s', (input, expected) => {
      expect(normaliseKenyanPhone(input)).toBe(expected);
    });

    it.each(['', '0812345678', '071234567', '07123456789', '+12025550123', 'abc'])(
      'rejects invalid phone %s',
      (input) => {
        expect(() => normaliseKenyanPhone(input)).toThrow();
      },
    );
  });

  describe('MPESA_CODE_RE', () => {
    it('matches 10-character uppercase alphanumeric codes only', () => {
      expect(MPESA_CODE_RE.test('SJK48A9B2C')).toBe(true);
      expect(MPESA_CODE_RE.test('sjk48a9b2c')).toBe(false);
      expect(MPESA_CODE_RE.test('SJK48A9B2')).toBe(false);
      expect(MPESA_CODE_RE.test('SJK48A9B2CD')).toBe(false);
    });
  });
});
