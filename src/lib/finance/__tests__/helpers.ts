import { D, type Decimal, type Numeric } from '../decimal';
import type { Metric } from '../result';

/** Assert |actual − expected| ≤ 10^−decimals. */
export function expectClose(actual: Decimal | number, expected: Numeric, decimals = 6): void {
  const diff = D(actual).minus(D(expected)).abs();
  const tolerance = D(10).pow(-decimals);
  if (diff.greaterThan(tolerance)) {
    throw new Error(`Expected ${D(expected).toString()} ± ${tolerance.toString()}, received ${D(actual).toString()}`);
  }
}

export function valueOf<T>(metric: Metric<T>): T {
  if (!metric.ok) throw new Error(`Metric unavailable: ${metric.reason} ${metric.detail ?? ''}`);
  return metric.value;
}

export function reasonOf<T>(metric: Metric<T>): string {
  if (metric.ok) throw new Error('Expected metric to be unavailable');
  return metric.reason;
}
