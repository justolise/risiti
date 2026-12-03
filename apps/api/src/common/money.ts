import Decimal from 'decimal.js';

export const MAX_AMOUNT = new Decimal('99999999.99');
const AMOUNT_FORMAT_RE = /^\d+(?:\.\d{1,2})?$/;

export function parseAmount(input: string): Decimal {
  if (typeof input !== 'string') {
    throw new Error('Amount must be a decimal string');
  }
  const trimmed = input.trim();
  if (!AMOUNT_FORMAT_RE.test(trimmed)) {
    throw new Error('Amount must be a positive number with at most 2 decimal places');
  }

  const value = new Decimal(trimmed);
  if (!value.isFinite() || value.lte(0)) {
    throw new Error('Amount must be greater than zero');
  }
  if (value.gt(MAX_AMOUNT)) {
    throw new Error('Amount cannot exceed 99,999,999.99');
  }
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function roundMoney(value: Decimal.Value): Decimal {
  return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function toMoneyString(value: Decimal.Value): string {
  return roundMoney(value).toFixed(2);
}

export function sumMoney(values: ReadonlyArray<Decimal.Value>): Decimal {
  return values.reduce<Decimal>((acc, item) => acc.plus(new Decimal(item)), new Decimal(0)).toDecimalPlaces(
    2,
    Decimal.ROUND_HALF_UP,
  );
}

export function formatKesAmount(value: Decimal.Value): string {
  const fixed = toMoneyString(value);
  const [intPart, decPart] = fixed.split('.');
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `KES ${withCommas}.${decPart}`;
}
