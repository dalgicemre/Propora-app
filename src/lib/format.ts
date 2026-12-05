/**
 * Locale-aware presentation of engine values. Amounts are rounded to the
 * currency's minor unit (or a compact form) only here, at the edge.
 */
import { D, minorUnits, type Decimal, type Metric, type Numeric } from '@/lib/finance';

export interface MoneyFormatOptions {
  readonly compact?: boolean;
  /** Show a + sign for positive values (cash flow deltas). */
  readonly signed?: boolean;
  /** Drop the minor unit for large headline figures. */
  readonly wholeUnits?: boolean;
}

const cache = new Map<string, Intl.NumberFormat>();

function formatter(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let f = cache.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(locale, options);
    } catch {
      f = new Intl.NumberFormat('en', options);
    }
    cache.set(key, f);
  }
  return f;
}

/** Languages that write the currency sign after the amount, as listings and people do: "150.000 €" in Turkish. */
const SIGN_AFTER = new Set(['tr']);

export function formatMoney(amount: Numeric, currency: string, locale: string, options: MoneyFormatOptions = {}): string {
  const digits = options.wholeUnits || options.compact ? 0 : minorUnits(currency);
  const value = D(amount).toDecimalPlaces(digits, 4).toNumber();
  const f = formatter(locale, {
    style: 'currency',
    currency,
    notation: options.compact ? 'compact' : 'standard',
    maximumFractionDigits: options.compact ? 1 : digits,
    minimumFractionDigits: options.compact ? 0 : digits,
    signDisplay: options.signed ? 'exceptZero' : 'auto',
  });
  if (!SIGN_AFTER.has(locale.split('-')[0]!.toLowerCase())) return f.format(value);
  const parts = f.formatToParts(value);
  const sign = parts.find((p) => p.type === 'currency')?.value;
  const number = parts
    .filter((p) => p.type !== 'currency')
    .map((p) => p.value)
    .join('')
    .trim();
  return sign ? `${number}\u00A0${sign}` : number;
}

/** Format a decimal fraction as a percentage: 0.0625 → "6.25%". */
export function formatPercent(fraction: Numeric, locale: string, decimals = 2, signed = false): string {
  return formatter(locale, {
    style: 'percent',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    signDisplay: signed ? 'exceptZero' : 'auto',
  }).format(D(fraction).toDecimalPlaces(decimals + 2, 4).toNumber());
}

export function formatNumber(value: Numeric, locale: string, decimals = 0): string {
  return formatter(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(
    D(value).toDecimalPlaces(decimals, 4).toNumber(),
  );
}

/** Ratio such as DSCR or equity multiple: 1.2345 → "1.23×". */
export function formatMultiple(value: Numeric, locale: string): string {
  return `${formatNumber(value, locale, 2)}×`;
}

/** Format an available metric with `fn`, or return null so the UI can explain why it is unavailable. */
export function formatMetric<T>(metric: Metric<T>, fn: (value: T) => string): string | null {
  return metric.ok ? fn(metric.value) : null;
}

/** Decimal and group separators for the locale, used to parse typed numbers. */
export function separators(locale: string): { decimal: string; group: string } {
  const parts = formatter(locale, { minimumFractionDigits: 1 }).formatToParts(12345.6);
  return {
    decimal: parts.find((p) => p.type === 'decimal')?.value ?? '.',
    group: parts.find((p) => p.type === 'group')?.value ?? ',',
  };
}

/**
 * Parse a user-typed number in the given locale ("1.234,56" in tr-TR,
 * "1,234.56" in en-US). Returns null for anything that is not a number.
 * Spaces and non-breaking spaces are ignored.
 */
export function parseLocaleNumber(input: string, locale: string): string | null {
  const { decimal, group } = separators(locale);
  let s = input.trim().replace(/[\s  ]/g, '');
  if (s === '') return null;
  if (group !== decimal) s = s.split(group).join('');
  if (decimal !== '.') s = s.replace(decimal, '.');
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(s)) return null;
  return s.endsWith('.') ? s.slice(0, -1) : s;
}

/** Percent typed as "6.5" → fraction "0.065". */
export function percentInputToFraction(input: string, locale: string): string | null {
  const n = parseLocaleNumber(input, locale);
  return n === null ? null : D(n).dividedBy(100).toString();
}

export function fractionToPercentInput(fraction: Numeric | undefined, locale: string, decimals = 2): string {
  if (fraction === undefined) return '';
  const pct = D(fraction).times(100).toDecimalPlaces(decimals, 4);
  return formatter(locale, { maximumFractionDigits: decimals, useGrouping: false }).format(pct.toNumber());
}

export function amountToInput(amount: Numeric | undefined, locale: string): string {
  if (amount === undefined) return '';
  return formatter(locale, { maximumFractionDigits: 4, useGrouping: false }).format(D(amount).toNumber());
}

export function isDecimal(value: unknown): value is Decimal {
  return typeof value === 'object' && value !== null && 'toDecimalPlaces' in value;
}
