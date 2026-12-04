/**
 * Currency handling: ISO 4217 minor units, presentation rounding and explicit
 * FX conversion. The engine never fetches or invents exchange rates: every
 * conversion uses a rate supplied by the caller, with its date and source, so
 * reports can show exactly which rate was used.
 */
import { D, Decimal, type Numeric } from './decimal';
import { ok, unavailable, type Metric } from './result';

/** ISO 4217 alphabetic code, e.g. "EUR", "TRY", "AED". */
export type CurrencyCode = string;

/**
 * ISO 4217 minor units for currencies that do not use 2 decimals.
 * Every currency not listed here uses 2.
 */
const MINOR_UNIT_EXCEPTIONS: Readonly<Record<string, number>> = {
  BHD: 3,
  BIF: 0,
  CLP: 0,
  DJF: 0,
  GNF: 0,
  IQD: 3,
  ISK: 0,
  JOD: 3,
  JPY: 0,
  KMF: 0,
  KRW: 0,
  KWD: 3,
  LYD: 3,
  OMR: 3,
  PYG: 0,
  RWF: 0,
  TND: 3,
  UGX: 0,
  UYI: 0,
  VND: 0,
  VUV: 0,
  XAF: 0,
  XOF: 0,
  XPF: 0,
};

export function isCurrencyCode(code: string): boolean {
  return /^[A-Z]{3}$/.test(code);
}

export function minorUnits(currency: CurrencyCode): number {
  return MINOR_UNIT_EXCEPTIONS[currency.toUpperCase()] ?? 2;
}

/**
 * Round an amount for presentation or storage in the currency's minor unit,
 * using commercial rounding (half away from zero), which is what users expect
 * to see on statements. Internal calculations are never rounded.
 */
export function roundMoney(amount: Numeric, currency: CurrencyCode): Decimal {
  return D(amount).toDecimalPlaces(minorUnits(currency), Decimal.ROUND_HALF_UP);
}

export interface FxRate {
  /** 1 unit of `base` equals `rate` units of `quote`. */
  readonly base: CurrencyCode;
  readonly quote: CurrencyCode;
  readonly rate: Numeric;
  /** ISO 8601 date the rate applies to. */
  readonly asOf: string;
  /** Where the rate came from: entered by the user, or a named data provider. */
  readonly source: 'user' | 'provider';
  readonly providerName?: string;
}

/**
 * Units of `to` per 1 unit of `from`, from a direct or inverse quote.
 * Returns `missing_fx_rate` instead of guessing when no rate is available.
 */
export function fxRateBetween(
  from: CurrencyCode,
  to: CurrencyCode,
  rates: readonly FxRate[],
): Metric<Decimal> {
  const f = from.toUpperCase();
  const t = to.toUpperCase();
  if (f === t) return ok(D(1));
  for (const r of rates) {
    const rate = D(r.rate);
    if (rate.lessThanOrEqualTo(0)) continue;
    if (r.base.toUpperCase() === f && r.quote.toUpperCase() === t) return ok(rate);
    if (r.base.toUpperCase() === t && r.quote.toUpperCase() === f) return ok(D(1).dividedBy(rate));
  }
  return unavailable('missing_fx_rate', `${f}/${t}`);
}

export function convert(
  amount: Numeric,
  from: CurrencyCode,
  to: CurrencyCode,
  rates: readonly FxRate[],
): Metric<Decimal> {
  const rate = fxRateBetween(from, to, rates);
  return rate.ok ? ok(D(amount).times(rate.value)) : rate;
}
