const NAIROBI_OFFSET_MS = 3 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function nairobiNowParts(): { year: number; month: number; day: number; ymd: string } {
  const shifted = new Date(Date.now() + NAIROBI_OFFSET_MS);
  const ymd = shifted.toISOString().slice(0, 10);
  return {
    year: Number(ymd.slice(0, 4)),
    month: Number(ymd.slice(5, 7)),
    day: Number(ymd.slice(8, 10)),
    ymd,
  };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function monthRangeForOffset(offsetMonths: number): { from: string; to: string } {
  const now = nairobiNowParts();
  const idx = now.year * 12 + (now.month - 1) + offsetMonths;
  const year = Math.floor(idx / 12);
  const month = (idx % 12) + 1;
  const lastDay = daysInMonth(year, month);
  const prefix = `${year}-${pad2(month)}`;
  return {
    from: `${prefix}-01`,
    to: `${prefix}-${pad2(lastDay)}`,
  };
}

export function getThisMonthRange(): { from: string; to: string } {
  return monthRangeForOffset(0);
}

export function getLastMonthRange(): { from: string; to: string } {
  return monthRangeForOffset(-1);
}

export function getLast3MonthsRange(): { from: string; to: string } {
  const start = monthRangeForOffset(-2);
  const end = monthRangeForOffset(0);
  return { from: start.from, to: end.to };
}

export function formatRelativeTime(isoDate: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(isoDate).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}
