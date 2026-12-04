import { analyzeInvestment, D, type FxRate } from '@/lib/finance';

import { draftCosts, draftFromAnalysis, draftToRecord, newDraft, validateDraft, withUserFxRate, type AnalysisDraft } from '../draft';

const base = (): AnalysisDraft => ({
  ...newDraft({ currency: 'EUR', reportingCurrency: 'EUR' }),
  name: 'Test flat',
  purchasePrice: '200000',
  monthlyRent: '1000',
});

describe('analysis draft', () => {
  it('starts with growth and vacancy marked as assumptions', () => {
    const d = newDraft({ currency: 'EUR', reportingCurrency: 'TRY', country: 'PT' });
    expect(d.provenance.vacancyRate).toBe('assumption');
    expect(d.assumptions.appreciationRate).toBe('0.02');
    expect(d.useLoan).toBe(false);
    expect(d.country).toBe('PT');
  });

  it('reports required fields by input path', () => {
    const result = validateDraft({ ...base(), purchasePrice: undefined, monthlyRent: undefined });
    expect(result.valid).toBe(false);
    if (result.valid) return;
    expect(result.errors.purchasePrice).toBe('required');
    expect(result.errors.monthlyRent).toBe('required');
  });

  it('turns a valid draft into engine inputs that analyze deterministically', () => {
    const d = base();
    const result = validateDraft({
      ...d,
      acquisition: { ...d.acquisition, purchaseTaxes: { mode: 'percent', value: '0.06', base: 'purchase_price' } },
    });
    expect(result.valid).toBe(true);
    if (!result.valid) return;
    const a = analyzeInvestment(result.inputs);
    // 200,000 price + 6% transfer tax.
    expect(a.acquisition.totalAcquisitionCost.equals(D('212000'))).toBe(true);
  });

  it('includes financing only when a loan is used', () => {
    const d = base();
    const noLoan = validateDraft(d);
    expect(noLoan.valid && noLoan.inputs.financing).toBeFalsy();
    const withLoan = validateDraft({ ...d, useLoan: true, loan: { ...d.loan, rate: '0.04' } });
    expect(withLoan.valid).toBe(true);
    if (withLoan.valid) expect(withLoan.inputs.financing?.termYears).toBe(25);
  });

  it('flags a loan without a rate', () => {
    const result = validateDraft({ ...base(), useLoan: true });
    expect(result.valid).toBe(false);
  });

  it('collects costs for templates in engine format', () => {
    const d = base();
    const costs = draftCosts({ ...d, operating: { ...d.operating, insurance: { mode: 'fixed', value: '300', base: 'effective_rent' } } });
    expect(costs.operatingExpenses.insurance).toEqual({ kind: 'fixed', amount: '300' });
  });

  it('round-trips through a saved record', () => {
    const d = { ...base(), city: 'Porto', country: 'PT' };
    const result = validateDraft(d);
    if (!result.valid) throw new Error('expected valid');
    const record = draftToRecord(d, result.inputs, 'Fallback');
    const saved = { ...record, id: 'a1', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };
    const back = draftFromAnalysis(saved, 'EUR');
    expect(back.name).toBe('Test flat');
    expect(back.city).toBe('Porto');
    expect(back.purchasePrice).toBe('200000');
  });

  describe('withUserFxRate', () => {
    const rates: FxRate[] = [{ base: 'EUR', quote: 'TRY', rate: '49', asOf: '2026-11-30', source: 'user' }];

    it('fills the rate from the user rates for a cross-currency draft', () => {
      const d = { ...base(), reportingCurrency: 'TRY' };
      expect(withUserFxRate(d, rates).fxRate).toBe('49');
    });

    it('never invents a rate', () => {
      const d = { ...base(), reportingCurrency: 'USD' };
      expect(withUserFxRate(d, rates).fxRate).toBeUndefined();
    });

    it('keeps a rate the user typed', () => {
      const d = { ...base(), reportingCurrency: 'TRY', fxRate: '48.5' };
      expect(withUserFxRate(d, rates).fxRate).toBe('48.5');
    });
  });
});
