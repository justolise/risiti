export const NAIROBI_TIMEZONE = 'Africa/Nairobi';
const NAIROBI_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export interface NairobiMonthRange {
  year: number;
  month: number;
  key: string;
  label: string;
  from: string;
  to: string;
  startUtc: Date;
  endUtc: Date;
}

export interface PeriodRange {
  from: string;
  to: string;
}

export interface MonthBucket {
  key: string;
  label: string;
  year: number;
  month: number;
  from: string;
  to: string;
  startUtc: Date;
  endUtc: Date;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Returns YYYY-MM-DD in Africa/Nairobi (UTC+3, no DST).
 */
export function toNairobiDateString(date: Date): string {
  const shifted = new Date(date.getTime() + NAIROBI_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Parses YYYY-MM-DD into a UTC midnight Date, validating calendar bounds.
 */
export function parseIsoDateOnly(yyyyMmDd: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(yyyyMmDd.trim());
  if (!match) {
    throw new Error(`Invalid date "${yyyyMmDd}". Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date "${yyyyMmDd}".`);
  }
  return dt;
}

/**
 * Validates a date range (from <= to, inclusive span <= maxDays).
 */
export function validateDateRange(
  fromStr: string,
  toStr: string,
  maxDays = 366,
): { from: string; to: string; fromUtcDate: Date; toUtcDate: Date; days: number } {
  const fromUtcDate = parseIsoDateOnly(fromStr);
  const toUtcDate = parseIsoDateOnly(toStr);
  if (fromUtcDate.getTime() > toUtcDate.getTime()) {
    throw new Error('Start date ("from") cannot be after end date ("to").');
  }
  const days = Math.round((toUtcDate.getTime() - fromUtcDate.getTime()) / DAY_MS) + 1;
  if (days > maxDays) {
    throw new Error(`Date range cannot exceed ${maxDays} days.`);
  }
  return {
    from: fromStr.trim(),
    to: toStr.trim(),
    fromUtcDate,
    toUtcDate,
    days,
  };
}

/**
 * Returns the full Nairobi calendar month containing `date`.
 */
export function nairobiMonthRange(date: Date = new Date()): NairobiMonthRange {
  const ymd = toNairobiDateString(date);
  const year = Number(ymd.slice(0, 4));
  const month = Number(ymd.slice(5, 7));
  return buildMonthRange(year, month);
}

function buildMonthRange(year: number, month: number): NairobiMonthRange {
  const lastDay = daysInMonth(year, month);
  const key = `${year}-${pad2(month)}`;
  const from = `${key}-01`;
  const to = `${key}-${pad2(lastDay)}`;
  const label = `${MONTH_NAMES[month - 1]} ${year}`;
  const startUtc = new Date(Date.UTC(year, month - 1, 1) - NAIROBI_OFFSET_MS);
  const endUtc = new Date(Date.UTC(year, month - 1, lastDay, 23, 59, 59, 999) - NAIROBI_OFFSET_MS);
  return { year, month, key, label, from, to, startUtc, endUtc };
}

/**
 * Returns the equal-length calendar period immediately preceding [from, to].
 */
export function previousPeriod(fromStr: string, toStr: string): PeriodRange {
  const fromDt = parseIsoDateOnly(fromStr);
  const toDt = parseIsoDateOnly(toStr);
  if (fromDt.getTime() > toDt.getTime()) {
    throw new Error('Start date cannot be after end date.');
  }
  const spanDays = Math.round((toDt.getTime() - fromDt.getTime()) / DAY_MS) + 1;
  const prevTo = new Date(fromDt.getTime() - DAY_MS);
  const prevFrom = new Date(prevTo.getTime() - (spanDays - 1) * DAY_MS);
  return {
    from: prevFrom.toISOString().slice(0, 10),
    to: prevTo.toISOString().slice(0, 10),
  };
}

/**
 * Returns `count` chronological monthly buckets ending with `now`'s Nairobi month.
 */
export function monthBuckets(count: number, now: Date = new Date()): MonthBucket[] {
  if (!Number.isInteger(count) || count < 1 || count > 24) {
    throw new Error('Month count must be an integer between 1 and 24.');
  }
  const current = nairobiMonthRange(now);
  const buckets: MonthBucket[] = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const zeroBased = current.year * 12 + (current.month - 1) - offset;
    const year = Math.floor(zeroBased / 12);
    const month = (zeroBased % 12) + 1;
    const range = buildMonthRange(year, month);
    buckets.push({
      key: range.key,
      label: range.label,
      year: range.year,
      month: range.month,
      from: range.from,
      to: range.to,
      startUtc: range.startUtc,
      endUtc: range.endUtc,
    });
  }
  return buckets;
}

/**
 * True when `date` is at least `days` whole 24h days before `now`.
 */
export function isOlderThanDays(date: Date, days: number, now: Date = new Date()): boolean {
  return now.getTime() - date.getTime() >= days * DAY_MS;
}

/**
 * Computes non-negative whole calendar days elapsed from an expense `@db.Date` to `now` in Nairobi.
 */
export function ageDaysFromDate(expenseDate: Date, now: Date = new Date()): number {
  const expenseDayStr = expenseDate.toISOString().slice(0, 10);
  const todayStr = toNairobiDateString(now);
  const expDt = parseIsoDateOnly(expenseDayStr);
  const todayDt = parseIsoDateOnly(todayStr);
  return Math.max(0, Math.round((todayDt.getTime() - expDt.getTime()) / DAY_MS));
}
