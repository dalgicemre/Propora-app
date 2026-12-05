import { analyzeInvestment, projectInvestment } from '../analysis';
import { PRIORITY_PRESETS, scoreComparison, type ComparisonCandidate } from '../comparison';
import { assessDataQuality } from '../dataQuality';
import { D } from '../decimal';
import { validateInvestmentInputs, type InvestmentInputs } from '../inputs';
import { assessRiskFlags } from '../risk';
import { applyScenario, DEFAULT_SCENARIO_SHIFTS, runScenarios } from '../scenarios';
import { CASH_PURCHASE, LEVERAGED_PURCHASE } from './fixtures';
import { expectClose, valueOf } from './helpers';

const growing: InvestmentInputs = {
  ...LEVERAGED_PURCHASE,
  financing: { ...LEVERAGED_PURCHASE.financing!, rateType: 'variable' },
  assumptions: { rentGrowthRate: '0.03', expenseGrowthRate: '0.02', appreciationRate: '0.03' },
};

describe('scenarios', () => {
  it('orders pessimistic < base < optimistic', () => {
    const s = runScenarios(growing, 10);
    const p = valueOf(s.pessimistic.nominal.irr);
    const b = valueOf(s.base.nominal.irr);
    const o = valueOf(s.optimistic.nominal.irr);
    expect(p.lessThan(b)).toBe(true);
    expect(b.lessThan(o)).toBe(true);
  });

  it('base scenario equals the unshifted projection', () => {
    const s = runScenarios(growing, 10);
    expect(valueOf(s.base.nominal.irr).equals(valueOf(projectInvestment(growing, 10).nominal.irr))).toBe(true);
  });

  it('clamps vacancy to 0–100%', () => {
    expect(String(applyScenario({ ...CASH_PURCHASE, vacancyRate: '0.98' }, DEFAULT_SCENARIO_SHIFTS.pessimistic).vacancyRate)).toBe('1');
    expect(String(applyScenario({ ...CASH_PURCHASE, vacancyRate: '0.01' }, DEFAULT_SCENARIO_SHIFTS.optimistic).vacancyRate)).toBe('0');
  });

  it('stresses variable-rate loans only, never below zero', () => {
    const fixed = applyScenario(LEVERAGED_PURCHASE, DEFAULT_SCENARIO_SHIFTS.pessimistic);
    expect(String(fixed.financing!.annualInterestRate)).toBe('0.05');
    const variable = applyScenario(growing, DEFAULT_SCENARIO_SHIFTS.pessimistic);
    expect(String(variable.financing!.annualInterestRate)).toBe('0.06');
    const nearZero = applyScenario(
      { ...growing, financing: { ...growing.financing!, annualInterestRate: '0.002' } },
      DEFAULT_SCENARIO_SHIFTS.optimistic,
    );
    expect(String(nearZero.financing!.annualInterestRate)).toBe('0');
  });

  it('keeps growth rates above -100%', () => {
    const shifted = applyScenario(
      { ...CASH_PURCHASE, assumptions: { appreciationRate: '-0.985' } },
      DEFAULT_SCENARIO_SHIFTS.pessimistic,
    );
    expect(String(shifted.assumptions!.appreciationRate)).toBe('-0.99');
  });
});

describe('data quality', () => {
  it('scores a minimal analysis as incomplete', () => {
    const q = assessDataQuality({ inputs: { currency: 'EUR', purchasePrice: 1, monthlyRent: 1 } });
    expectClose(q.completeness, D(6).dividedBy(13), 20);
    expectClose(q.reliability, '0.6', 20);
    expect(q.missing).toContain('operatingExpenses');
  });

  it('scores confirmed, complete data as fully reliable', () => {
    const q = assessDataQuality({
      inputs: { ...LEVERAGED_PURCHASE, currentMarketValue: 210_000 },
      provenance: {
        purchasePrice: 'confirmed',
        monthlyRent: 'confirmed',
        acquisitionCosts: 'confirmed',
        operatingExpenses: 'confirmed',
        vacancyRate: 'confirmed',
        currentMarketValue: 'confirmed',
        areaSqm: 'confirmed',
        financing: 'confirmed',
      },
    });
    expect(q.completeness.toString()).toBe('1');
    expect(q.reliability.toString()).toBe('1');
  });

  it('weights assumptions lower than facts', () => {
    const facts = assessDataQuality({ inputs: CASH_PURCHASE, provenance: { monthlyRent: 'confirmed' } });
    const guesses = assessDataQuality({ inputs: CASH_PURCHASE, provenance: { monthlyRent: 'assumption' } });
    expect(guesses.reliability.lessThan(facts.reliability)).toBe(true);
  });

  it('ranks listing data below confirmed facts and above estimates', () => {
    const rel = (p: 'confirmed' | 'listing' | 'estimate') =>
      assessDataQuality({ inputs: CASH_PURCHASE, provenance: { purchasePrice: p, monthlyRent: p } }).reliability;
    expect(rel('listing').lessThan(rel('confirmed'))).toBe(true);
    expect(rel('listing').greaterThan(rel('estimate'))).toBe(true);
  });

  it('expects financing data only for leveraged purchases', () => {
    const q = assessDataQuality({ inputs: CASH_PURCHASE, expectsFinancing: true });
    expect(q.missing).toContain('financing');
  });
});

describe('comparison scoring', () => {
  const candidate = (id: string, inputs: InvestmentInputs): ComparisonCandidate => ({
    id,
    analysis: analyzeInvestment(inputs),
    projection: projectInvestment(inputs, 10),
    dataQuality: assessDataQuality({ inputs }),
  });
  const a = candidate('a', CASH_PURCHASE);
  const b = candidate('b', { ...CASH_PURCHASE, monthlyRent: 1_200 });

  it('scores the better candidate 100 and the worse 0 on a single criterion', () => {
    const [sa, sb] = scoreComparison([a, b], { netYield: 1 });
    expect(sa!.score!.toString()).toBe('0');
    expect(sb!.score!.toString()).toBe('100');
    expect(sb!.rank).toBe(1);
  });

  it('respects lower-is-better criteria', () => {
    const cheap = candidate('cheap', { ...CASH_PURCHASE, purchasePrice: 150_000 });
    const [sa, sc] = scoreComparison([a, cheap], { purchasePrice: 1 });
    expect(sc!.score!.toString()).toBe('100');
    expect(sa!.score!.toString()).toBe('0');
  });

  it('gives equal candidates a neutral 50', () => {
    const [s1, s2] = scoreComparison([a, candidate('a2', CASH_PURCHASE)], { grossYield: 1 });
    expect(s1!.score!.toString()).toBe('50');
    expect(s2!.score!.toString()).toBe('50');
  });

  it('excludes missing data from the average and reports coverage', () => {
    const noArea = candidate('noArea', { ...CASH_PURCHASE, areaSqm: undefined, monthlyRent: 1_200 });
    const [sa, sn] = scoreComparison([a, noArea], { pricePerSqm: 1, netYield: 1 });
    expect(sn!.coverage.toString()).toBe('0.5');
    expect(sn!.breakdown.find((x) => x.criterion === 'pricePerSqm')!.normalized).toBeNull();
    expect(sa!.coverage.toString()).toBe('1');
  });

  it('ranks unscorable candidates last', () => {
    const scores = scoreComparison([a, b], { pricePerSqm: 0 });
    expect(scores.every((s) => s.score === null)).toBe(true);
  });

  it('converts money criteria with the candidate money factor', () => {
    // Same property priced in a currency worth half as much: 200,000 units × 0.5 = 100,000.
    const foreign = { ...candidate('foreign', { ...CASH_PURCHASE, currency: 'XXX' }), moneyFactor: D('0.5') };
    const [sa, sf] = scoreComparison([a, foreign], { purchasePrice: 1 });
    expect(sf!.breakdown[0]!.value!.equals(D(CASH_PURCHASE.purchasePrice).times('0.5'))).toBe(true);
    expect(sf!.score!.toString()).toBe('100');
    expect(sa!.score!.toString()).toBe('0');
  });

  it('treats money criteria as missing when no exchange rate exists, but keeps ratios', () => {
    const unconvertible = { ...candidate('u', { ...CASH_PURCHASE, monthlyRent: 1_200 }), moneyFactor: null };
    const [, su] = scoreComparison([a, unconvertible], { purchasePrice: 1, netYield: 1 });
    expect(su!.breakdown.find((x) => x.criterion === 'purchasePrice')!.value).toBeNull();
    expect(su!.breakdown.find((x) => x.criterion === 'netYield')!.value).not.toBeNull();
    expect(su!.coverage.toString()).toBe('0.5');
  });

  it('accepts every preset', () => {
    for (const weights of Object.values(PRIORITY_PRESETS)) {
      const scores = scoreComparison([a, b], weights);
      expect(scores.map((s) => s.rank).sort()).toEqual([1, 2]);
    }
  });
});

describe('risk flags', () => {
  it('raises documented flags for the leveraged example', () => {
    const analysis = analyzeInvestment(LEVERAGED_PURCHASE);
    const codes = assessRiskFlags({
      analysis,
      projection: projectInvestment(LEVERAGED_PURCHASE, 10),
      dataQuality: assessDataQuality({ inputs: { currency: 'EUR', purchasePrice: 1, monthlyRent: 1 } }),
      vacancyRate: D('0.2'),
      reportingCurrency: 'TRY',
      rentProvenance: 'estimate',
      priceKind: 'asking',
    }).map((f) => f.code);
    expect(codes).toEqual(
      expect.arrayContaining([
        'negative_cash_flow',
        'dscr_below_one',
        'high_break_even_occupancy',
        'long_payback',
        'high_vacancy_assumption',
        'currency_mismatch',
        'low_data_completeness',
        'rent_not_confirmed',
        'price_is_asking',
      ]),
    );
  });

  it('raises no flags for a comfortable cash purchase', () => {
    const strong: InvestmentInputs = { currency: 'EUR', purchasePrice: 100_000, monthlyRent: 1_000 };
    expect(assessRiskFlags({ analysis: analyzeInvestment(strong), projection: projectInvestment(strong, 5) })).toEqual([]);
  });

  it('flags thin coverage, high LTV and missing payback', () => {
    const thin: InvestmentInputs = {
      currency: 'EUR',
      purchasePrice: 100_000,
      monthlyRent: 600,
      financing: { loanAmount: { kind: 'percent', rate: '0.9', base: 'purchase_price' }, annualInterestRate: '0.06', termYears: 30 },
    };
    const codes = assessRiskFlags({ analysis: analyzeInvestment(thin) }).map((f) => f.code);
    expect(codes).toEqual(expect.arrayContaining(['dscr_thin', 'high_ltv']));
    const noIncome = assessRiskFlags({
      analysis: analyzeInvestment({ ...thin, financing: null, monthlyRent: 0 }),
      projection: projectInvestment({ ...thin, financing: null, monthlyRent: 0, assumptions: { sellingCosts: { kind: 'fixed', amount: 200_000 } } }, 2),
    }).map((f) => f.code);
    expect(noIncome).toEqual(expect.arrayContaining(['no_payback', 'irr_unavailable', 'negative_exit_equity']));
  });
});

describe('input validation', () => {
  it('accepts the worked examples', () => {
    expect(validateInvestmentInputs(LEVERAGED_PURCHASE).valid).toBe(true);
  });

  it('reports machine-readable issues', () => {
    const result = validateInvestmentInputs({
      currency: 'euro',
      purchasePrice: -5,
      monthlyRent: 'abc',
      vacancyRate: 1.5,
      financing: { loanAmount: { kind: 'fixed', amount: 1 }, annualInterestRate: 0.05, termYears: 10, interestOnlyYears: 11 },
      acquisition: { purchaseTaxes: { kind: 'percent', rate: 0.04, base: 'sale_price' } },
    });
    expect(result.valid).toBe(false);
    if (result.valid) return;
    const byPath = Object.fromEntries(result.issues.map((i) => [i.path, i.code]));
    expect(byPath.currency).toBe('invalid_currency');
    expect(byPath.purchasePrice).toBe('must_be_positive');
    expect(byPath.monthlyRent).toBe('not_a_number');
    expect(byPath.vacancyRate).toBe('must_be_between_0_and_1');
    expect(byPath['financing.interestOnlyYears']).toBe('interest_only_exceeds_term');
    expect(byPath['acquisition.purchaseTaxes']).toBe('invalid_cost_base');
  });

  it('reports missing values as required', () => {
    const result = validateInvestmentInputs({
      currency: 'EUR',
      monthlyRent: '',
      financing: { loanAmount: { kind: 'fixed', amount: 1 }, termYears: 10 },
    });
    expect(result.valid).toBe(false);
    if (result.valid) return;
    const byPath = Object.fromEntries(result.issues.map((i) => [i.path, i.code]));
    expect(byPath.purchasePrice).toBe('required');
    expect(byPath.monthlyRent).toBe('required');
    expect(byPath['financing.annualInterestRate']).toBe('required');
  });
});
