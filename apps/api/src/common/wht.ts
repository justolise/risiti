import Decimal from 'decimal.js';

export interface WhtCalculation {
  gross: Decimal;
  wht: Decimal;
  net: Decimal;
}

export function calcWht(
  amount: Decimal.Value,
  rate: Decimal.Value,
  thresholdKes: Decimal.Value = 0,
): WhtCalculation {
  const gross = new Decimal(amount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const rateDec = new Decimal(rate);
  const threshold = new Decimal(thresholdKes).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  if (gross.lt(0) || rateDec.lt(0) || rateDec.gt(1) || threshold.lt(0)) {
    throw new Error('Invalid WHT calculation parameters');
  }

  const wht =
    rateDec.gt(0) && gross.gte(threshold)
      ? gross.times(rateDec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      : new Decimal(0).toDecimalPlaces(2);

  const net = gross.minus(wht).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  return { gross, wht, net };
}
