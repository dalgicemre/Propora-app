import { D } from '../decimal';
import {
  amortizationSchedule,
  annuityPayment,
  loanYearSummary,
  LoanTermsError,
  monthlyPayment,
  periodicRate,
  remainingBalance,
  totalInterest,
} from '../mortgage';
import { expectClose } from './helpers';

/** Independent closed-form balance after k payments: B_k = P(1+r)^k − M((1+r)^k − 1)/r. */
function closedFormBalance(P: number, r: number, M: number, k: number): number {
  const g = Math.pow(1 + r, k);
  return P * g - (M * (g - 1)) / r;
}

describe('monthly payment', () => {
  it('matches the reference annuity value (200,000 at 6% over 30 years)', () => {
    const m = monthlyPayment({ principal: 200_000, annualRate: '0.06', termMonths: 360 });
    expectClose(m, '1199.101050', 6);
  });

  it('handles zero-interest loans as principal / n', () => {
    const m = monthlyPayment({ principal: 120_000, annualRate: 0, termMonths: 120 });
    expect(m.toString()).toBe('1000');
  });

  it('supports effective annual rate quotes', () => {
    const r = periodicRate('0.06', 'effective_annual');
    expectClose(r.plus(1).pow(12), '1.06', 20);
    const nominal = monthlyPayment({ principal: 100_000, annualRate: '0.06', termMonths: 240 });
    const effective = monthlyPayment({
      principal: 100_000,
      annualRate: '0.06',
      termMonths: 240,
      rateConvention: 'effective_annual',
    });
    expect(effective.lessThan(nominal)).toBe(true);
  });

  it('returns the interest payment for a fully interest-only loan', () => {
    const m = monthlyPayment({ principal: 100_000, annualRate: '0.06', termMonths: 60, interestOnlyMonths: 60 });
    expect(m.toString()).toBe('500');
  });

  it('rejects invalid terms', () => {
    expect(() => monthlyPayment({ principal: -1, annualRate: 0.05, termMonths: 12 })).toThrow(LoanTermsError);
    expect(() => monthlyPayment({ principal: 1, annualRate: 0.05, termMonths: 0 })).toThrow(LoanTermsError);
    expect(() => monthlyPayment({ principal: 1, annualRate: 0.05, termMonths: 12.5 })).toThrow(LoanTermsError);
    expect(() => monthlyPayment({ principal: 1, annualRate: 0.05, termMonths: 12, interestOnlyMonths: 13 })).toThrow(
      LoanTermsError,
    );
    expect(() => monthlyPayment({ principal: 1, annualRate: -1, termMonths: 12 })).toThrow(LoanTermsError);
    expect(() => annuityPayment(1, 0.01, 0)).toThrow(LoanTermsError);
    expect(() => annuityPayment(1, -1, 10)).toThrow(LoanTermsError);
  });
});

describe('amortization schedule', () => {
  const terms = { principal: 200_000, annualRate: '0.06', termMonths: 360 } as const;
  const schedule = amortizationSchedule(terms);

  it('has one row per payment and ends at exactly zero', () => {
    expect(schedule).toHaveLength(360);
    expect(schedule[359]!.balance.isZero()).toBe(true);
  });

  it('splits each payment into interest and principal', () => {
    const first = schedule[0]!;
    expectClose(first.interest, 1000, 10); // 200,000 × 0.5%
    expectClose(first.principal, '199.101050', 6);
    for (const row of schedule) expectClose(row.payment, row.interest.plus(row.principal), 20);
  });

  it('matches the closed-form remaining balance', () => {
    const M = monthlyPayment(terms).toNumber();
    for (const k of [1, 12, 60, 120, 240, 359]) {
      expectClose(remainingBalance(schedule, k, 200_000), closedFormBalance(200_000, 0.005, M, k), 4);
    }
    expect(remainingBalance(schedule, 0, 200_000).toString()).toBe('200000');
    expect(remainingBalance(schedule, 999, 200_000).isZero()).toBe(true);
  });

  it('repays exactly the principal and totals interest', () => {
    const principal = schedule.reduce((acc, r) => acc.plus(r.principal), D(0));
    expectClose(principal, 200_000, 18);
    expectClose(totalInterest(schedule), '231676.378', 3);
  });

  it('summarizes loan years', () => {
    const y1 = loanYearSummary(schedule, 1, 200_000);
    expectClose(y1.payment, D('1199.101050').times(12), 4);
    expectClose(y1.endingBalance, '197543.98', 2);
    const after = loanYearSummary(schedule, 31, 200_000);
    expect(after.payment.isZero()).toBe(true);
    expect(after.endingBalance.isZero()).toBe(true);
  });

  it('handles interest-only periods followed by amortization', () => {
    const io = amortizationSchedule({ principal: 100_000, annualRate: '0.06', termMonths: 120, interestOnlyMonths: 12 });
    for (const row of io.slice(0, 12)) {
      expect(row.principal.isZero()).toBe(true);
      expect(row.payment.toString()).toBe('500');
    }
    expectClose(io[12]!.payment, annuityPayment(100_000, '0.005', 108), 18);
    expect(io[119]!.balance.isZero()).toBe(true);
  });

  it('repays a fully interest-only loan as a balloon', () => {
    const io = amortizationSchedule({ principal: 50_000, annualRate: '0.12', termMonths: 12, interestOnlyMonths: 12 });
    expect(io[10]!.payment.toString()).toBe('500');
    expect(io[11]!.payment.toString()).toBe('50500');
  });

  it('amortizes zero-interest loans evenly', () => {
    const zero = amortizationSchedule({ principal: 1200, annualRate: 0, termMonths: 12 });
    expect(zero.every((r) => r.payment.toString() === '100' && r.interest.isZero())).toBe(true);
    expect(totalInterest(zero).isZero()).toBe(true);
  });

  it('handles a zero principal', () => {
    const none = amortizationSchedule({ principal: 0, annualRate: '0.05', termMonths: 12 });
    expect(none.every((r) => r.payment.isZero())).toBe(true);
  });
});
