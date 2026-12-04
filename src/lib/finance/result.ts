/**
 * Every metric either has a value or is explicitly unavailable with a
 * machine-readable reason. The UI never shows "NaN", "Infinity" or a silently
 * clamped number: it shows "Not available" plus the localized reason.
 */
import type { Decimal } from './decimal';

export type UnavailableReason =
  /** A required input was not provided. */
  | 'missing_input'
  /** An input is outside its valid domain (e.g. negative price). */
  | 'invalid_input'
  /** The denominator of a ratio is zero. */
  | 'zero_denominator'
  /** The denominator is zero or negative, so the ratio has no meaning. */
  | 'non_positive_denominator'
  /** NOI is zero or negative: the investment never pays back from operations. */
  | 'non_positive_noi'
  /** The metric only exists for leveraged investments. */
  | 'no_debt'
  /** Cash flows never change sign: no rate of return can be computed. */
  | 'no_sign_change'
  /** Cash flows admit more than one rate of return: the IRR is ambiguous. */
  | 'multiple_solutions'
  /** No rate in the searched range solves the equation. */
  | 'no_solution'
  /** A currency conversion rate is required but was not supplied. */
  | 'missing_fx_rate';

/** Informational qualifiers attached to an available value. */
export type MetricNote =
  /** Market value was not provided; purchase price was used instead. */
  | 'basis_purchase_price'
  /** Cash flows change sign more than once; a unique IRR was still found. */
  | 'non_conventional_cash_flows'
  /** The loan is repaid before the end of the projection. */
  | 'loan_repaid_during_projection'
  /** Initial cash invested is zero or negative (fully financed). */
  | 'fully_financed';

export type Metric<T = Decimal> =
  | { readonly ok: true; readonly value: T; readonly notes?: readonly MetricNote[] }
  | { readonly ok: false; readonly reason: UnavailableReason; readonly detail?: string };

export function ok<T>(value: T, notes?: readonly MetricNote[]): Metric<T> {
  return notes && notes.length > 0 ? { ok: true, value, notes } : { ok: true, value };
}

export function unavailable<T = Decimal>(reason: UnavailableReason, detail?: string): Metric<T> {
  return detail === undefined ? { ok: false, reason } : { ok: false, reason, detail };
}

export function mapMetric<T, U>(metric: Metric<T>, fn: (value: T) => U): Metric<U> {
  return metric.ok ? ok(fn(metric.value), metric.notes) : metric;
}

/** The value, or `fallback` if unavailable. Use only where a default is financially meaningful. */
export function valueOr<T>(metric: Metric<T>, fallback: T): T {
  return metric.ok ? metric.value : fallback;
}
