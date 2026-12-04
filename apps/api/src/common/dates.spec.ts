import {
  isOlderThanDays,
  monthBuckets,
  nairobiMonthRange,
  previousPeriod,
  toNairobiDateString,
  validateDateRange,
} from './dates';

describe('dates (Africa/Nairobi UTC+3)', () => {
  it('handles month boundary at 23:30 UTC (already next day in Nairobi)', () => {
    // 2026-03-31 23:30 UTC = 2026-04-01 02:30 EAT
    const instant = new Date('2026-03-31T23:30:00.000Z');
    expect(toNairobiDateString(instant)).toBe('2026-04-01');

    const range = nairobiMonthRange(instant);
    expect(range.key).toBe('2026-04');
    expect(range.label).toBe('Apr 2026');
    expect(range.from).toBe('2026-04-01');
    expect(range.to).toBe('2026-04-30');
    expect(range.startUtc.toISOString()).toBe('2026-03-31T21:00:00.000Z');
    expect(range.endUtc.toISOString()).toBe('2026-04-30T20:59:59.999Z');
  });

  it('handles year rollover for previousPeriod and monthBuckets', () => {
    expect(previousPeriod('2026-01-01', '2026-01-31')).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
    });

    // 2025-12-31 22:00 UTC = 2026-01-01 01:00 EAT
    const janNairobi = new Date('2025-12-31T22:00:00.000Z');
    const buckets = monthBuckets(4, janNairobi);
    expect(buckets.map((b) => b.label)).toEqual([
      'Oct 2025',
      'Nov 2025',
      'Dec 2025',
      'Jan 2026',
    ]);
  });

  it('validates date ranges and rejects inverted or >366 day spans', () => {
    expect(validateDateRange('2026-01-01', '2026-12-31').days).toBe(365);
    expect(() => validateDateRange('2026-05-02', '2026-05-01')).toThrow(/Start date/);
    expect(() => validateDateRange('2025-01-01', '2026-02-01')).toThrow(/366/);
  });

  it('computes isOlderThanDays with exact 24h day boundary', () => {
    const now = new Date('2026-12-10T08:00:00.000Z');
    expect(isOlderThanDays(new Date('2026-12-03T08:00:00.000Z'), 7, now)).toBe(true);
    expect(isOlderThanDays(new Date('2026-12-03T08:00:01.000Z'), 7, now)).toBe(false);
  });
});
