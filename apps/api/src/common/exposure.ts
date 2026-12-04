import Decimal from 'decimal.js';
import type { DashboardExposureMetrics, DocStatus } from '@risiti/shared';

export interface ExposureInputRow {
  amount: Decimal | string | number;
  docStatus: DocStatus;
}

function money2(value: Decimal): string {
  return value.toFixed(2, Decimal.ROUND_HALF_UP);
}

/**
 * Calculates total value, status breakdown, compliant %, and estimated tax exposures
 * using exact decimal arithmetic (ROUND_HALF_UP to 2 decimal places).
 */
export function calcExposure(
  rows: ReadonlyArray<ExposureInputRow>,
  taxRate: Decimal | string | number,
): DashboardExposureMetrics {
  const rate = new Decimal(taxRate);
  if (rate.isNegative() || rate.gt(1)) {
    throw new Error('Tax rate must be between 0 and 1');
  }

  let total = new Decimal(0);
  let compliantValue = new Decimal(0);
  let supportedValue = new Decimal(0);
  let atRiskValue = new Decimal(0);

  for (const row of rows) {
    const amt = new Decimal(row.amount);
    total = total.plus(amt);
    if (row.docStatus === 'COMPLIANT') {
      compliantValue = compliantValue.plus(amt);
    } else if (row.docStatus === 'SUPPORTED') {
      supportedValue = supportedValue.plus(amt);
    } else {
      atRiskValue = atRiskValue.plus(amt);
    }
  }

  const compliantPct = total.isZero()
    ? '0.00'
    : compliantValue.div(total).mul(100).toFixed(2, Decimal.ROUND_HALF_UP);

  const exposureAtRisk = atRiskValue.mul(rate);
  const exposureDefensible = supportedValue.mul(rate);

  return {
    total: money2(total),
    compliantValue: money2(compliantValue),
    supportedValue: money2(supportedValue),
    atRiskValue: money2(atRiskValue),
    compliantPct,
    exposureAtRisk: money2(exposureAtRisk),
    exposureDefensible: money2(exposureDefensible),
  };
}
