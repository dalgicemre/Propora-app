import { TEST_PLACE as SOFIA } from '@/features/listings/places';
import type { FxRate } from '@/lib/finance';

import { SOFIA_DEMO_LISTINGS } from '../demo/sofia';
import { filterListings, hasConfirmedParking, pricePerSqm } from '../filter';
import { parseListingQuery } from '../query';
import { defaultFilters } from '../store';
import type { Listing, ListingFilters } from '../types';

const pilot: ListingFilters = {
  ...defaultFilters(SOFIA),
  propertyType: 'apartment',
  minPrice: '100000',
  maxPrice: '150000',
  bedrooms: ['1', '2'],
  parking: 'required',
};

const ids = (items: readonly Listing[]) => items.map((l) => l.externalId);

describe('listing filters', () => {
  it('finds only apartments in budget, with one or two bedrooms and confirmed parking', () => {
    const { items, missingRates } = filterListings(SOFIA_DEMO_LISTINGS, pilot, []);
    expect(missingRates).toEqual([]);
    expect(items.length).toBeGreaterThanOrEqual(3);
    for (const l of items) {
      expect(l.propertyType).toBe('apartment');
      expect(Number(l.price)).toBeGreaterThanOrEqual(100000);
      expect(Number(l.price)).toBeLessThanOrEqual(150000);
      expect([1, 2]).toContain(l.bedrooms);
      expect(hasConfirmedParking(l)).toBe(true);
    }
    // Cheapest first by default.
    expect(items.map((l) => Number(l.price))).toEqual([...items.map((l) => Number(l.price))].sort((a, b) => a - b));
  });

  it('leaves out listings that do not state parking when parking is required', () => {
    const { items } = filterListings(SOFIA_DEMO_LISTINGS, pilot, []);
    expect(ids(items)).not.toContain('sofia-008'); // parking not stated
    expect(ids(items)).not.toContain('sofia-009'); // parking not stated
    expect(ids(items)).not.toContain('sofia-010'); // no parking
    const anyParking = filterListings(SOFIA_DEMO_LISTINGS, { ...pilot, parking: 'any' }, []);
    expect(ids(anyParking.items)).toEqual(expect.arrayContaining(['sofia-008', 'sofia-009', 'sofia-010']));
  });

  it('keeps the price limits inclusive', () => {
    const exact = filterListings(SOFIA_DEMO_LISTINGS, { ...pilot, minPrice: '129000', maxPrice: '129000' }, []);
    expect(ids(exact.items)).toEqual(['sofia-001']);
  });

  it('matches the pilot search typed in plain language', () => {
    const q = parseListingQuery('Apartments for sale in Sofia, €100,000–€150,000, with one or two bedrooms and parking.');
    const typed = filterListings(SOFIA_DEMO_LISTINGS, { ...defaultFilters(SOFIA), ...q.filters }, []);
    expect(ids(typed.items)).toEqual(ids(filterListings(SOFIA_DEMO_LISTINGS, pilot, []).items));
  });

  it('treats 4+ as four bedrooms or more, and leaves out listings without a bedroom count', () => {
    const { items } = filterListings(SOFIA_DEMO_LISTINGS, { ...defaultFilters(SOFIA), bedrooms: ['4+'] }, []);
    expect(items.length).toBeGreaterThan(0);
    for (const l of items) expect(l.bedrooms).toBeGreaterThanOrEqual(4);
    const anyBedrooms = filterListings(SOFIA_DEMO_LISTINGS, { ...defaultFilters(SOFIA), bedrooms: ['1'] }, []);
    expect(ids(anyBedrooms.items)).not.toContain('sofia-023'); // office, no bedrooms stated
  });

  it('converts a price range in another currency with the user’s own rate', () => {
    const rates: FxRate[] = [{ base: 'EUR', quote: 'USD', rate: '1.10', asOf: '2026-12-01', source: 'user' }];
    const usd = filterListings(SOFIA_DEMO_LISTINGS, { ...pilot, currency: 'USD', minPrice: '110000', maxPrice: '165000' }, rates);
    expect(ids(usd.items)).toEqual(ids(filterListings(SOFIA_DEMO_LISTINGS, pilot, []).items));
  });

  it('never compares prices at a guessed rate', () => {
    const r = filterListings(SOFIA_DEMO_LISTINGS, { ...pilot, currency: 'GBP' }, []);
    expect(r.items).toEqual([]);
    expect(r.missingRates).toEqual(['EUR/GBP']);
    // Without a price range there is nothing to compare, so listings are shown in their own currency.
    const noRange = filterListings(SOFIA_DEMO_LISTINGS, { ...pilot, currency: 'GBP', minPrice: undefined, maxPrice: undefined }, []);
    expect(noRange.items.length).toBeGreaterThan(0);
    expect(noRange.missingRates).toEqual([]);
  });

  it('ignores empty or invalid price limits', () => {
    const r = filterListings(SOFIA_DEMO_LISTINGS, { ...defaultFilters(SOFIA), minPrice: '', maxPrice: 'abc' }, []);
    expect(r.items).toHaveLength(SOFIA_DEMO_LISTINGS.length);
  });

  it('sorts by price per m² and by newest', () => {
    const byArea = filterListings(SOFIA_DEMO_LISTINGS, { ...defaultFilters(SOFIA), propertyType: 'apartment', sort: 'price_per_sqm' }, []);
    const values = byArea.items.map((l) => pricePerSqm(l)!.toNumber());
    expect(values).toEqual([...values].sort((a, b) => a - b));
    const newest = filterListings(SOFIA_DEMO_LISTINGS, { ...defaultFilters(SOFIA), sort: 'newest' }, []);
    const dates = newest.items.map((l) => l.listedOn ?? '');
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('only returns listings from the selected market', () => {
    expect(filterListings(SOFIA_DEMO_LISTINGS, { ...pilot, place: { city: 'Lisbon', country: 'PT' } }, []).items).toEqual([]);
  });
});
