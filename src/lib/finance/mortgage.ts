/**
 * Mortgage mathematics for standard amortizing (annuity) loans, with optional
 * interest-only periods and zero-interest loans.
 *
 * Monthly payment (annuity formula):
 *
 *     M = P × r × (1 + r)^n / ((1 + r)^n − 1)
 *
 *   P = principal, r = periodic (monthly) rate, n = number of payments.
 *   When r = 0 the formula is 0/0, so the payment is P / n.
 *
 * Periodic rate conventions differ by country, so both are supported:
 *   - 'nominal_monthly' (default; US/UK/TR practice): r = annualRate / 12
 *   - 'effective_annual' (quoted as an effective annual rate):
 *       r = (1 + annualRate)^(1/12) − 1
 *
 * Amounts are not rounded inside the schedule. The final payment absorbs any
 * residual (well below one millionth of a cent) so the balance ends at exactly 0.
 */
import { D, Decimal, ONE, TWELVE, ZERO, type Numeric } from './decimal';

export type RateConvention = 'nominal_monthly' | 'effective_annual';

export interface LoanTerms {
  readonly principal: Numeric;
  /** Annual interest rate as a decimal fraction (0.045 = 4.5%). */
  readonly annualRate: Numeric;
  /** Total loan term in months, including any interest-only months. */
  readonly termMonths: number;
  /** Months at the start of the loan during which only interest is paid. */
  readonly interestOnlyMonths?: number;
  readonly rateConvention?: RateConvention;
}

export interface AmortizationRow {
  /** 1-based payment number. */
  readonly period: number;
  readonly payment: Decimal;
  readonly interest: Decimal;
  readonly principal: Decimal;
  /** Balance outstanding after this payment. */
  readonly balance: Decimal;
}

export interface LoanYearSummary {
  readonly year: number;
  readonly payment: Decimal;
  readonly interest: Decimal;
  readonly principal: Decimal;
  readonly endingBalance: Decimal;
}

export class LoanTermsError extends RangeError {}

export function periodicRate(annualRate: Numeric, convention: RateConvention = 'nominal_monthly'): Decimal {
  const annual = D(annualRate);
  if (convention === 'effective_annual') {
    return ONE.plus(annual).pow(ONE.dividedBy(TWELVE)).minus(ONE);
  }
  return annual.dividedBy(TWELVE);
}

/** Level payment that fully amortizes `principal` over `payments` periods at `rate` per period. */
export function annuityPayment(principal: Numeric, rate: Numeric, payments: number): Decimal {
  if (!Number.isInteger(payments) || payments < 1) {
    throw new LoanTermsError('Number of payments must be a positive integer');
  }
  const p = D(principal);
  const r = D(rate);
  if (r.isZero()) return p.dividedBy(payments);
  if (r.lessThanOrEqualTo(-1)) throw new LoanTermsError('Periodic rate must be greater than -100%');
  const growth = ONE.plus(r).pow(payments);
  return p.times(r).times(growth).dividedBy(growth.minus(ONE));
}

function validate(terms: LoanTerms): void {
  const io = terms.interestOnlyMonths ?? 0;
  if (D(terms.principal).isNegative()) throw new LoanTermsError('Principal cannot be negative');
  if (!Number.isInteger(terms.termMonths) || terms.termMonths < 1) {
    throw new LoanTermsError('Term must be a positive whole number of months');
  }
  if (!Number.isInteger(io) || io < 0 || io > terms.termMonths) {
    throw new LoanTermsError('Interest-only months must be between 0 and the loan term');
  }
  if (D(terms.annualRate).lessThanOrEqualTo(-1)) {
    throw new LoanTermsError('Interest rate must be greater than -100%');
  }
}

/**
 * Monthly payment during the amortizing phase. For a loan that is interest-only
 * for its whole term this is the interest payment (the principal is repaid as
 * a balloon with the final payment).
 */
export function monthlyPayment(terms: LoanTerms): Decimal {
  validate(terms);
  const r = periodicRate(terms.annualRate, terms.rateConvention);
  const io = terms.interestOnlyMonths ?? 0;
  const amortizingMonths = terms.termMonths - io;
  if (amortizingMonths === 0) return D(terms.principal).times(r);
  return annuityPayment(terms.principal, r, amortizingMonths);
}

export function amortizationSchedule(terms: LoanTerms): AmortizationRow[] {
  validate(terms);
  const r = periodicRate(terms.annualRate, terms.rateConvention);
  const io = terms.interestOnlyMonths ?? 0;
  const amortizingMonths = terms.termMonths - io;
  const level = amortizingMonths > 0 ? annuityPayment(terms.principal, r, amortizingMonths) : ZERO;

  const rows: AmortizationRow[] = [];
  let balance = D(terms.principal);
  for (let period = 1; period <= terms.termMonths; period++) {
    const interest = balance.times(r);
    const isLast = period === terms.termMonths;
    let principalPaid: Decimal;
    if (isLast) {
      principalPaid = balance; // final payment clears the balance exactly (balloon for IO loans)
    } else if (period <= io) {
      principalPaid = ZERO;
    } else {
      principalPaid = level.minus(interest);
    }
    balance = balance.minus(principalPaid);
    rows.push({
      period,
      payment: interest.plus(principalPaid),
      interest,
      principal: principalPaid,
      balance: isLast ? ZERO : balance,
    });
  }
  return rows;
}

/** Balance outstanding after `paymentsMade` payments (0 after the final payment). */
export function remainingBalance(schedule: readonly AmortizationRow[], paymentsMade: number, principal: Numeric): Decimal {
  if (paymentsMade <= 0) return D(principal);
  if (schedule.length === 0) return ZERO;
  const row = schedule[Math.min(paymentsMade, schedule.length) - 1];
  return row ? row.balance : ZERO;
}

/** Totals for loan year `year` (1-based: months 12·(year−1)+1 … 12·year). Zero after the loan ends. */
export function loanYearSummary(schedule: readonly AmortizationRow[], year: number, principal: Numeric): LoanYearSummary {
  const start = (year - 1) * 12;
  const rows = schedule.slice(start, start + 12);
  let payment = ZERO;
  let interest = ZERO;
  let principalPaid = ZERO;
  for (const row of rows) {
    payment = payment.plus(row.payment);
    interest = interest.plus(row.interest);
    principalPaid = principalPaid.plus(row.principal);
  }
  return {
    year,
    payment,
    interest,
    principal: principalPaid,
    endingBalance: remainingBalance(schedule, year * 12, principal),
  };
}

export function totalInterest(schedule: readonly AmortizationRow[]): Decimal {
  return schedule.reduce<Decimal>((acc, row) => acc.plus(row.interest), ZERO);
}
