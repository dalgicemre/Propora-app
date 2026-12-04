import { analyzeInvestment, projectHorizons, projectInvestment, realRate } from '../analysis';
import { D } from '../decimal';
import type { InvestmentInputs } from '../inputs';
import { npv } from '../irr';
import { CASH_PURCHASE, LEVERAGED_PURCHASE } from './fixtures';
import { expectClose, reasonOf, valueOf } from './helpers';

describe('analyzeInvestment — all-cash worked example', () => {
  const a = analyzeInvestment(CASH_PURCHASE);

  it('computes total acquisition cost', () => {
    expect(a.acquisition.items.purchaseTaxes.toString()).toBe('8000');
    expect(a.acquisition.items.agentCommission.toString()).toBe('4000');
    expect(a.acquisition.transactionCosts.toString()).toBe('13500');
    expect(a.acquisition.initialCapex.toString()).toBe('8000');
    expect(a.acquisition.totalAcquisitionCost.toString()).toBe('221500');
  });

  it('computes income, operating expenses and NOI', () => {
    const y = a.firstYear;
    expect(y.scheduledRent.toString()).toBe('12000');
    expect(y.vacancyLoss.toString()).toBe('600');
    expect(y.effectiveRent.toString()).toBe('11400');
    expect(y.expenseItems.propertyTax.toString()).toBe('400');
    expect(y.expenseItems.managementFee.toString()).toBe('912');
    expect(y.operatingExpenses.toString()).toBe('2912');
    expect(y.noi.toString()).toBe('8488');
  });

  it('computes the headline metrics', () => {
    const m = a.metrics;
    expectClose(valueOf(m.grossRentalYield), '0.06', 20);
    expectClose(valueOf(m.netRentalYield), '0.0383205417607223', 15);
    expectClose(valueOf(m.capRate), '0.04244', 20);
    expectClose(valueOf(m.cashOnCash), '0.0383205417607223', 15);
    expectClose(valueOf(m.paybackYears), '26.0956644674835', 12);
    expect(valueOf(m.pricePerSqm).toString()).toBe('2500');
    expectClose(valueOf(m.breakEvenOccupancy), '0.181159420289855', 14);
    expectClose(valueOf(m.returnOnEquity), '0.04244', 20);
  });

  it('explains metrics that do not apply', () => {
    expect(reasonOf(a.metrics.debtServiceCoverage)).toBe('no_debt');
    expect(reasonOf(a.metrics.loanToValue)).toBe('no_debt');
    expect(a.financing).toBeNull();
  });

  it('flags value-based metrics that fell back to the purchase price', () => {
    expect(a.valueBasis).toBe('purchase_price');
    expect(a.metrics.capRate.ok && a.metrics.capRate.notes).toContain('basis_purchase_price');
  });

  it('uses the market value when provided', () => {
    const withValue = analyzeInvestment({ ...CASH_PURCHASE, currentMarketValue: 212_200 });
    expect(withValue.valueBasis).toBe('market_value');
    expectClose(valueOf(withValue.metrics.capRate), D(withValue.firstYear.noi).dividedBy(212_200), 20);
    // Property tax is a % of value, so it follows the market value.
    expectClose(withValue.firstYear.expenseItems.propertyTax, '424.4', 20);
  });

  it('initial cash invested equals total acquisition cost without a loan', () => {
    expect(a.initialCashInvested.toString()).toBe('221500');
    expect(a.monthlyCashFlow.toString()).toBe(D(8488).dividedBy(12).toString());
  });
});

describe('analyzeInvestment — leveraged worked example', () => {
  const a = analyzeInvestment(LEVERAGED_PURCHASE);

  it('computes the loan and financing fees', () => {
    const f = a.financing!;
    expect(f.loanAmount.toString()).toBe('150000');
    expect(f.downPayment.toString()).toBe('50000');
    expect(f.fees.toString()).toBe('1500');
    expectClose(f.monthlyPayment, '876.885062261970', 9);
    expectClose(f.firstYearDebtService, '10522.620747143641', 8);
    expectClose(f.firstYearInterest.plus(f.firstYearPrincipal), f.firstYearDebtService, 20);
  });

  it('initial cash = down payment + acquisition costs + capex + fees', () => {
    expect(a.initialCashInvested.toString()).toBe('73000');
  });

  it('computes negative cash flow and the leveraged metrics', () => {
    expectClose(a.firstYear.cashFlow, '-2034.620747143641', 8);
    expectClose(valueOf(a.metrics.cashOnCash), '-0.0278715170841592', 12);
    expectClose(valueOf(a.metrics.debtServiceCoverage), '0.806643155157337', 12);
    expectClose(valueOf(a.metrics.loanToValue), '0.75', 20);
    expectClose(valueOf(a.metrics.breakEvenOccupancy), '1.134295357531127', 12);
  });

  it('leaves unleveraged metrics unchanged', () => {
    expect(a.firstYear.noi.toString()).toBe('8488');
    expectClose(valueOf(a.metrics.netRentalYield), '0.0383205417607223', 15);
  });
});

describe('analyzeInvestment — edge cases', () => {
  it('handles zero rent', () => {
    const a = analyzeInvestment({ ...CASH_PURCHASE, monthlyRent: 0 });
    expect(valueOf(a.metrics.grossRentalYield).isZero()).toBe(true);
    expect(a.firstYear.noi.isNegative()).toBe(true);
    expect(reasonOf(a.metrics.paybackYears)).toBe('non_positive_noi');
    expect(reasonOf(a.metrics.breakEvenOccupancy)).toBe('non_positive_denominator');
  });

  it('handles 100% vacancy', () => {
    const a = analyzeInvestment({ ...CASH_PURCHASE, vacancyRate: 1 });
    expect(a.firstYear.effectiveRent.isZero()).toBe(true);
    expect(a.firstYear.expenseItems.managementFee.isZero()).toBe(true);
    expect(reasonOf(a.metrics.paybackYears)).toBe('non_positive_noi');
  });

  it('handles missing optional inputs as zero without crashing', () => {
    const a = analyzeInvestment({ currency: 'USD', purchasePrice: 100_000, monthlyRent: 800 });
    expect(a.acquisition.totalAcquisitionCost.toString()).toBe('100000');
    expect(a.firstYear.noi.toString()).toBe('9600');
    expect(reasonOf(a.metrics.pricePerSqm)).toBe('missing_input');
  });

  it('handles extreme values without losing precision', () => {
    const a = analyzeInvestment({
      currency: 'JPY',
      purchasePrice: '987654321987654',
      monthlyRent: '4115226341615.225',
    });
    expect(a.firstYear.scheduledRent.toString()).toBe('49382716099382.7');
    expectClose(valueOf(a.metrics.grossRentalYield), '0.05', 15);
    const tiny = analyzeInvestment({ currency: 'EUR', purchasePrice: '0.01', monthlyRent: '0.0001' });
    expectClose(valueOf(tiny.metrics.grossRentalYield), '0.12', 20);
  });

  it('treats a fully financed purchase as having no cash-on-cash return', () => {
    const a = analyzeInvestment({
      currency: 'EUR',
      purchasePrice: 100_000,
      monthlyRent: 1_000,
      financing: { loanAmount: { kind: 'fixed', amount: 100_000 }, annualInterestRate: '0.04', termYears: 20 },
    });
    expect(a.initialCashInvested.isZero()).toBe(true);
    expect(reasonOf(a.metrics.cashOnCash)).toBe('non_positive_denominator');
  });

  it('supports a zero-interest loan', () => {
    const a = analyzeInvestment({
      currency: 'EUR',
      purchasePrice: 120_000,
      monthlyRent: 700,
      financing: { loanAmount: { kind: 'fixed', amount: 60_000 }, annualInterestRate: 0, termYears: 10 },
    });
    expect(a.financing!.monthlyPayment.toString()).toBe('500');
    expect(a.financing!.totalInterest.isZero()).toBe(true);
    expect(a.firstYear.cashFlow.toString()).toBe('2400');
  });

  it('deducts a capex reserve from cash flow but not from NOI', () => {
    const a = analyzeInvestment({ ...CASH_PURCHASE, capexReserve: { kind: 'percent', rate: '0.05', base: 'scheduled_rent' } });
    expect(a.firstYear.noi.toString()).toBe('8488');
    expect(a.firstYear.capexReserve.toString()).toBe('600');
    expect(a.firstYear.cashFlow.toString()).toBe('7888');
  });
});

describe('projectInvestment', () => {
  const simple: InvestmentInputs = { currency: 'EUR', purchasePrice: 100_000, monthlyRent: 1_000 };

  it('one-year hold with no growth returns rent yield as IRR', () => {
    const p = projectInvestment(simple, 1);
    expect(p.nominal.cashFlows.map(String)).toEqual(['-100000', '112000']);
    expectClose(valueOf(p.nominal.irr), '0.12', 10);
    expectClose(valueOf(p.equityMultiple), '1.12', 20);
    expect(p.totalProfit.toString()).toBe('12000');
  });

  it('grows rent, expenses and value', () => {
    const p = projectInvestment(
      {
        ...simple,
        operatingExpenses: { maintenance: { kind: 'fixed', amount: 1_000 } },
        assumptions: { rentGrowthRate: '0.03', expenseGrowthRate: '0.02', appreciationRate: '0.04' },
      },
      3,
    );
    expectClose(p.years[2]!.scheduledRent, D(12_000).times(D('1.03').pow(2)), 20);
    expectClose(p.years[2]!.operatingExpenses, D(1_000).times(D('1.02').pow(2)), 20);
    expectClose(p.exit.salePrice, D(100_000).times(D('1.04').pow(3)), 20);
    expectClose(npv(valueOf(p.nominal.irr), p.nominal.cashFlows), 0, 5);
  });

  it('repays the outstanding loan and selling costs at exit', () => {
    const p = projectInvestment(
      { ...LEVERAGED_PURCHASE, assumptions: { sellingCosts: { kind: 'percent', rate: '0.03', base: 'sale_price' } } },
      10,
    );
    const balance = p.years[9]!.closingLoanBalance;
    expect(balance.greaterThan(0)).toBe(true);
    expect(p.exit.loanRepayment.equals(balance)).toBe(true);
    expect(p.exit.sellingCosts.toString()).toBe('6000');
    expectClose(p.exit.netSaleProceeds, D(200_000).minus(6_000).minus(balance), 20);
    expectClose(p.cumulativeCashFlow[10]!, p.totalProfit, 20);
    expect(p.cumulativeCashFlow[0]!.toString()).toBe('-73000');
  });

  it('notes when the loan is repaid inside the projection', () => {
    const p = projectInvestment(LEVERAGED_PURCHASE, 30);
    expect(p.notes).toContain('loan_repaid_during_projection');
    expect(p.years[29]!.debtService.isZero()).toBe(true);
    expect(p.exit.loanRepayment.isZero()).toBe(true);
  });

  it('separates nominal and inflation-adjusted returns', () => {
    const p = projectInvestment({ ...simple, assumptions: { inflationRate: '0.02' } }, 1);
    expectClose(valueOf(p.real.irr), realRate(D('0.12'), D('0.02')), 10);
    expectClose(valueOf(p.real.irr), '0.0980392156862745', 10);
  });

  it('separates currency-adjusted returns', () => {
    const p = projectInvestment(
      { ...simple, currencyContext: { reportingCurrency: 'USD', fxRate: '1.1', annualFxChangeRate: '-0.1' } },
      1,
    );
    const fx = valueOf(p.currencyAdjusted);
    expect(fx.currency).toBe('USD');
    expect(fx.cashFlows.map(String)).toEqual(['-110000', '110880']);
    expectClose(valueOf(fx.irr), '0.008', 10);
  });

  it('never fabricates an exchange rate', () => {
    const p = projectInvestment({ ...simple, currencyContext: { reportingCurrency: 'TRY' } }, 5);
    expect(reasonOf(p.currencyAdjusted)).toBe('missing_fx_rate');
  });

  it('reuses nominal flows when reporting in the property currency', () => {
    const p = projectInvestment({ ...simple, currencyContext: { reportingCurrency: 'EUR' } }, 2);
    expect(valueOf(p.currencyAdjusted).cashFlows).toEqual(p.nominal.cashFlows);
  });

  it('requires a discount rate for NPV', () => {
    expect(reasonOf(projectInvestment(simple, 5).npv)).toBe('missing_input');
    const p = projectInvestment({ ...simple, assumptions: { discountRate: '0.12' } }, 1);
    expectClose(valueOf(p.npv), 0, 20);
  });

  it('reports an unavailable IRR when there is no return at all', () => {
    const p = projectInvestment(
      { currency: 'EUR', purchasePrice: 100_000, monthlyRent: 0, assumptions: { appreciationRate: '-0.99' } },
      5,
    );
    expect(p.nominal.irr.ok).toBe(true); // tiny positive exit value still yields an IRR
    const nothing = projectInvestment({
      currency: 'EUR',
      purchasePrice: 100_000,
      monthlyRent: 0,
      assumptions: { sellingCosts: { kind: 'fixed', amount: 100_000 } },
    }, 3);
    expect(reasonOf(nothing.nominal.irr)).toBe('no_sign_change');
  });

  it('rejects an invalid holding period', () => {
    expect(() => projectInvestment(simple, 0)).toThrow(RangeError);
    expect(() => projectInvestment(simple, 2.5)).toThrow(RangeError);
  });

  it('produces the standard horizons', () => {
    const horizons = projectHorizons(LEVERAGED_PURCHASE);
    expect([...horizons.keys()]).toEqual([1, 5, 10, 20, 30]);
    for (const [h, p] of horizons) expect(p.years).toHaveLength(h);
  });

  it('uses the holding period from assumptions by default', () => {
    expect(projectInvestment({ ...simple, assumptions: { holdingPeriodYears: 7 } }).years).toHaveLength(7);
    expect(projectInvestment(simple).years).toHaveLength(10);
  });
});
