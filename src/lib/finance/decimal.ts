/**
 * Decimal arithmetic for every currency amount and rate in the engine.
 *
 * JavaScript numbers are binary floating point (0.1 + 0.2 !== 0.3), which
 * produces visible cent errors once amounts are summed over 30-year
 * projections. Every monetary computation therefore goes through this
 * dedicated decimal.js constructor. It is a *clone*, so its configuration
 * cannot be changed by other code that imports decimal.js.
 *
 * - precision 34 significant digits (the IEEE 754 decimal128 precision)
 * - ROUND_HALF_EVEN for intermediate results (no systematic bias)
 * - presentation rounding is done separately, per currency (see currency.ts)
 */
import DecimalJs from 'decimal.js';

export const Decimal = DecimalJs.clone({
  precision: 34,
  rounding: DecimalJs.ROUND_HALF_EVEN,
  toExpNeg: -40,
  toExpPos: 40,
});

// Value and type share the name, like a class: `new Decimal(1)` and `x: Decimal`.
// eslint-disable-next-line @typescript-eslint/no-redeclare
export type Decimal = DecimalJs;

/** Anything the engine accepts as a number: a string is preferred for user input. */
export type Numeric = string | number | DecimalJs;

export const ZERO = new Decimal(0);
export const ONE = new Decimal(1);
export const TWELVE = new Decimal(12);
export const HUNDRED = new Decimal(100);

/** Convert to Decimal. Throws on NaN/Infinity/unparseable input: callers validate first. */
export function D(value: Numeric): Decimal {
  const d = new Decimal(value);
  if (!d.isFinite()) {
    throw new RangeError(`Non-finite numeric value: ${String(value)}`);
  }
  return d;
}

/** True when the value can be converted to a finite Decimal. */
export function isFiniteNumeric(value: unknown): value is Numeric {
  if (value instanceof DecimalJs) return value.isFinite();
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value === 'string') {
    if (value.trim() === '') return false;
    try {
      return new Decimal(value).isFinite();
    } catch {
      return false;
    }
  }
  return false;
}

export function sum(values: readonly Numeric[]): Decimal {
  return values.reduce<Decimal>((acc, v) => acc.plus(D(v)), ZERO);
}

export function max(a: Decimal, b: Decimal): Decimal {
  return a.greaterThan(b) ? a : b;
}

export function min(a: Decimal, b: Decimal): Decimal {
  return a.lessThan(b) ? a : b;
}

/** (1 + rate)^periods, valid for any rate > -1 and real-valued periods. */
export function growthFactor(rate: Numeric, periods: Numeric): Decimal {
  return ONE.plus(D(rate)).pow(D(periods));
}
