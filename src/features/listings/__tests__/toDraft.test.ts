import { draftToRecord, validateDraft } from '@/features/analysis/draft';
import { analyzeInvestment } from '@/lib/finance';

import { SOFIA_DEMO_LISTINGS } from '../demo/sofia';
import { draftFromListing, withEstimates } from '../toDraft';

const listing = SOFIA_DEMO_LISTINGS.find((l) => l.externalId === 'sofia-001')!;

describe('starting an analysis from a listing', () => {
  it('copies the price, currency, location and size, tagged as listing data', () => {
    const d = draftFromListing(listing, 'TRY');
    expect(d.purchasePrice).toBe('129000');
    expect(d.currency).toBe('EUR');
    expect(d.reportingCurrency).toBe('TRY');
    expect(d.country).toBe('BG');
    expect(d.city).toBe('Sofia');
    expect(d.neighborhood).toBe('Mladost 1');
    expect(d.areaSqm).toBe('64');
    expect(d.rooms).toBe('2');
    expect(d.buildingYear).toBe('2009');
    expect(d.priceKind).toBe('asking');
    expect(d.provenance).toEqual({ purchasePrice: 'listing', areaSqm: 'listing', vacancyRate: 'assumption' });
    expect(d.listingOrigin).toEqual({
      kind: 'demo',
      sourceId: 'demo',
      sourceName: 'PROPORA demo listings',
      listingId: 'demo:sofia-001',
      url: undefined,
      retrievedAt: '2026-12-01T09:00:00Z',
    });
    expect(d.isDemo).toBeUndefined();
  });

  it('leaves the rent for the user: it is not in the listing', () => {
    const d = draftFromListing(listing, 'EUR');
    expect(d.monthlyRent).toBeUndefined();
    const v = validateDraft(d);
    expect(v.valid).toBe(false);
    if (!v.valid) expect(Object.keys(v.errors)).toEqual(['monthlyRent']);
  });

  it('gives a complete analysis once the user adds the rent, and keeps the listing link when saved', () => {
    const d = { ...draftFromListing(listing, 'EUR'), monthlyRent: '650' };
    const v = validateDraft(d);
    expect(v.valid).toBe(true);
    if (!v.valid) return;
    const result = analyzeInvestment(v.inputs);
    expect(result.metrics.grossRentalYield.ok).toBe(true);
    const record = draftToRecord(d, v.inputs, 'fallback');
    expect(record.name).toBe(listing.title);
    expect(record.listingOrigin?.listingId).toBe('demo:sofia-001');
    expect(record.provenance.purchasePrice).toBe('listing');
  });

  it('does not tag a missing area as listing data', () => {
    const noArea = { ...listing, areaSqm: undefined };
    expect(draftFromListing(noArea, 'EUR').provenance.areaSqm).toBeUndefined();
  });
});

describe('adding the user’s estimates to a listing', () => {
  const base = draftFromListing(listing, 'EUR');

  it('tags rent, running costs and purchase costs as estimates and keeps listing data as it was', () => {
    const d = withEstimates(base, { monthlyRent: '650', annualExpenses: '900', purchaseCostRate: '0.03' });
    expect(d.provenance).toEqual({
      purchasePrice: 'listing',
      areaSqm: 'listing',
      vacancyRate: 'assumption',
      monthlyRent: 'estimate',
      operatingExpenses: 'estimate',
      acquisitionCosts: 'estimate',
    });
    expect(d.purchasePrice).toBe('129000');
    const v = validateDraft(d);
    expect(v.valid).toBe(true);
    if (!v.valid) return;
    expect(v.inputs.operatingExpenses?.otherOperatingExpenses).toEqual({ kind: 'fixed', amount: '900' });
    expect(v.inputs.acquisition?.otherAcquisitionCosts).toEqual({ kind: 'percent', rate: '0.03', base: 'purchase_price' });
    // 650 × 12 / 129,000
    expect(analyzeInvestment(v.inputs).metrics.grossRentalYield).toMatchObject({ ok: true });
    const yieldValue = analyzeInvestment(v.inputs).metrics.grossRentalYield;
    if (yieldValue.ok) expect(yieldValue.value.toFixed(6)).toBe('0.060465');
  });

  it('adds nothing for estimates left empty', () => {
    const d = withEstimates(base, { monthlyRent: '650' });
    expect(d.provenance.operatingExpenses).toBeUndefined();
    expect(d.provenance.acquisitionCosts).toBeUndefined();
    const v = validateDraft(d);
    expect(v.valid).toBe(true);
    if (v.valid) {
      expect(v.inputs.operatingExpenses).toBeUndefined();
      expect(v.inputs.acquisition).toBeUndefined();
    }
  });
});
