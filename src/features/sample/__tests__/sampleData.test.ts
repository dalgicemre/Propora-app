import { summarizePortfolio } from '@/domain/portfolio';
import { analyzeInvestment } from '@/lib/finance';

import { isSampleId, sampleData, sampleFxRates } from '../sampleData';

const TODAY = '2026-12-04';

describe('sample data', () => {
  const data = sampleData(TODAY);

  it('labels every record as sample data', () => {
    for (const p of data.properties) {
      expect(isSampleId(p.id)).toBe(true);
      expect(p.isDemo).toBe(true);
    }
    for (const a of data.analyses) {
      expect(isSampleId(a.id)).toBe(true);
      expect(a.isDemo).toBe(true);
    }
    for (const v of data.valuations) expect(isSampleId(v.propertyId)).toBe(true);
  });

  it('is deterministic for a given day', () => {
    expect(sampleData(TODAY)).toEqual(data);
  });

  it('contains analyses the engine accepts', () => {
    for (const a of data.analyses) expect(() => analyzeInvestment(a.inputs)).not.toThrow();
  });

  it('never supplies a rate for a currency the user owns property in', () => {
    const rates = sampleFxRates('TRY', new Set(['EUR']));
    expect(rates.some((r) => r.base === 'EUR' || r.quote === 'EUR')).toBe(false);
    expect(rates.every((r) => r.providerName === 'sample')).toBe(true);
  });

  it('summarizes into a portfolio with sample rates', () => {
    const summary = summarizePortfolio({
      properties: data.properties,
      valuations: data.valuations,
      fxRates: sampleFxRates('EUR', new Set()),
      reportingCurrency: 'EUR',
      today: TODAY,
    });
    expect(summary.propertyCount).toBe(data.properties.length);
    expect(summary.unconvertedCurrencies).toEqual([]);
  });
});
