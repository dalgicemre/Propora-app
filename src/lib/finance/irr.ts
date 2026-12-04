/**
 * Net present value and internal rate of return.
 *
 * NPV(r) = Σ CF_i / (1 + r)^t_i, where t_i is the time of cash flow i in
 * periods (integers for regular flows, fractional years for dated flows).
 *
 * The IRR is the rate r > −100% at which NPV(r) = 0. It is solved
 * numerically, never by generative AI, in three steps:
 *
 *  1. Reject flows that never change sign (no IRR exists).
 *  2. Scan NPV over a log-spaced grid of rates from −99.99% to +10,000% to
 *     locate every sign change. Signs are evaluated in a scaled form that
 *     cannot overflow.
 *  3. If exactly one root is bracketed, refine it by bisection in decimal
 *     arithmetic to 1e-12. If several roots exist the IRR is ambiguous and
 *     the result is `multiple_solutions` rather than an arbitrary pick.
 *
 * By Descartes' rule of signs, cash flows with a single sign change
 * ("conventional": invest first, receive later) have exactly one IRR.
 */
import { D, Decimal, ONE, ZERO, type Numeric } from './decimal';
import { ok, unavailable, type Metric, type MetricNote } from './result';

export interface TimedCashFlow {
  /** Time in periods from the first flow (t = 0). */
  readonly t: number;
  readonly amount: Numeric;
}

export interface DatedCashFlow {
  /** ISO 8601 date (YYYY-MM-DD) or Date. */
  readonly date: string | Date;
  readonly amount: Numeric;
}

const MIN_RATE = -0.9999;
const MAX_RATE = 100; // +10,000% per period
const GRID_STEP = 0.005; // step in ln(1 + r)
const TOLERANCE = new Decimal('1e-12');
const MAX_BISECTIONS = 200;

/** NPV of regular period cash flows; flow i is at t = i (the first is undiscounted). */
export function npv(rate: Numeric, cashFlows: readonly Numeric[]): Decimal {
  return timedNpv(rate, cashFlows.map((amount, t) => ({ t, amount })));
}

export function timedNpv(rate: Numeric, flows: readonly TimedCashFlow[]): Decimal {
  const base = ONE.plus(D(rate));
  if (base.lessThanOrEqualTo(0)) throw new RangeError('Rate must be greater than -100%');
  return flows.reduce<Decimal>((acc, f) => acc.plus(D(f.amount).dividedBy(base.pow(f.t))), ZERO);
}

/**
 * Sign of NPV(r) in double precision, scaled so that no term overflows and the
 * dominant term never underflows: for r ≥ 0 all terms are multiplied by
 * (1 + r)^tMin, for r < 0 by (1 + r)^tMax. Both factors are positive, so the
 * sign is unchanged. An exact zero is re-checked in decimal arithmetic.
 */
function npvSign(
  rate: number,
  approx: readonly { t: number; amount: number }[],
  exact: readonly { t: number; amount: Decimal }[],
  tMin: number,
  tMax: number,
): number {
  const lnBase = Math.log1p(rate);
  let total = 0;
  for (const f of approx) {
    const exponent = rate >= 0 ? -(f.t - tMin) * lnBase : (tMax - f.t) * lnBase;
    total += f.amount * Math.exp(exponent);
  }
  if (total === 0) return decimalNpvSign(D(rate), exact);
  return Math.sign(total);
}

function decimalNpvSign(rate: Decimal, flows: readonly { t: number; amount: Decimal }[]): number {
  const base = ONE.plus(rate);
  let total = ZERO;
  for (const f of flows) total = total.plus(f.amount.dividedBy(base.pow(f.t)));
  return total.isZero() ? 0 : total.isNegative() ? -1 : 1;
}

function countSignChanges(amounts: readonly Decimal[]): number {
  let changes = 0;
  let previous = 0;
  for (const a of amounts) {
    const s = a.isZero() ? 0 : a.isNegative() ? -1 : 1;
    if (s === 0) continue;
    if (previous !== 0 && s !== previous) changes++;
    previous = s;
  }
  return changes;
}

/** Rate of return for flows at arbitrary times (in periods). */
export function solveRate(flows: readonly TimedCashFlow[]): Metric<Decimal> {
  if (flows.length < 2) return unavailable('missing_input', 'At least two cash flows are required');
  if (flows.some((f) => !Number.isFinite(f.t) || f.t < 0)) {
    return unavailable('invalid_input', 'Cash flow times must be finite and non-negative');
  }
  // Zero flows contribute nothing; sorting by time makes sign counting meaningful.
  const exact = flows
    .map((f) => ({ t: f.t, amount: D(f.amount) }))
    .filter((f) => !f.amount.isZero())
    .sort((x, y) => x.t - y.t);
  const signChanges = countSignChanges(exact.map((f) => f.amount));
  if (signChanges === 0) return unavailable('no_sign_change');

  const approx = exact.map((f) => ({ t: f.t, amount: f.amount.toNumber() }));
  const tMin = approx[0]!.t;
  const tMax = approx[approx.length - 1]!.t;
  const sign = (rate: number) => npvSign(rate, approx, exact, tMin, tMax);

  // Grid scan in u = ln(1 + r).
  const brackets: [number, number][] = [];
  const uMin = Math.log1p(MIN_RATE);
  const uMax = Math.log1p(MAX_RATE);
  let prevRate = MIN_RATE;
  let prevSign = sign(prevRate);
  for (let u = uMin + GRID_STEP; u <= uMax + 1e-12; u += GRID_STEP) {
    const rate = Math.expm1(u);
    const s = sign(rate);
    if (s === 0) {
      brackets.push([rate, rate]);
    } else if (prevSign !== 0 && s !== prevSign) {
      brackets.push([prevRate, rate]);
    }
    prevRate = rate;
    prevSign = s;
  }

  if (brackets.length === 0) {
    return unavailable('no_solution', 'No rate between -99.99% and +10,000% sets NPV to zero');
  }
  if (brackets.length > 1) {
    const approxRoots = brackets.map(([a, b]) => ((a + b) / 2).toFixed(4)).join(', ');
    return unavailable('multiple_solutions', `NPV is zero near rates: ${approxRoots}`);
  }

  const [a, b] = brackets[0]!;
  const notes: MetricNote[] = signChanges > 1 ? ['non_conventional_cash_flows'] : [];
  if (a === b) return ok(D(a), notes);

  let lo = D(a);
  let hi = D(b);
  const loSign = decimalNpvSign(lo, exact);
  for (let i = 0; i < MAX_BISECTIONS && hi.minus(lo).greaterThan(TOLERANCE); i++) {
    const mid = lo.plus(hi).dividedBy(2);
    const s = decimalNpvSign(mid, exact);
    if (s === 0) return ok(mid, notes);
    if (s === loSign) lo = mid;
    else hi = mid;
  }
  return ok(lo.plus(hi).dividedBy(2), notes);
}

/** IRR of regular period cash flows (rate per period). */
export function irr(cashFlows: readonly Numeric[]): Metric<Decimal> {
  return solveRate(cashFlows.map((amount, t) => ({ t, amount })));
}

const MS_PER_DAY = 86_400_000;

function toUtcDay(date: string | Date): number {
  const d = typeof date === 'string' ? new Date(`${date.slice(0, 10)}T00:00:00Z`) : date;
  const ms = d.getTime();
  if (Number.isNaN(ms)) throw new RangeError(`Invalid date: ${String(date)}`);
  return Math.floor(ms / MS_PER_DAY);
}

function toYearFractions(flows: readonly DatedCashFlow[]): TimedCashFlow[] | null {
  if (flows.length === 0) return [];
  let days: number[];
  try {
    days = flows.map((f) => toUtcDay(f.date));
  } catch {
    return null;
  }
  const first = Math.min(...days);
  return flows.map((f, i) => ({ t: (days[i]! - first) / 365, amount: f.amount }));
}

/** NPV of dated cash flows using an Actual/365 day count (same convention as spreadsheet XNPV). */
export function xnpv(rate: Numeric, flows: readonly DatedCashFlow[]): Metric<Decimal> {
  const timed = toYearFractions(flows);
  if (timed === null) return unavailable('invalid_input', 'Invalid date');
  return ok(timedNpv(rate, timed));
}

/** Annualized IRR of irregularly timed cash flows (Actual/365, like spreadsheet XIRR). */
export function xirr(flows: readonly DatedCashFlow[]): Metric<Decimal> {
  const timed = toYearFractions(flows);
  if (timed === null) return unavailable('invalid_input', 'Invalid date');
  return solveRate(timed);
}

/** Convert a per-period rate to an effective annual rate: (1 + r)^periodsPerYear − 1. */
export function annualizeRate(periodicRate: Numeric, periodsPerYear: number): Decimal {
  return ONE.plus(D(periodicRate)).pow(periodsPerYear).minus(ONE);
}
