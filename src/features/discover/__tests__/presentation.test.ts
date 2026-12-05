/**
 * Discover's wording of preferences and listings, and the moment from the
 * brief: the app opens on the saved preferences, the user says
 * "otoparklıları öne al", and the same list is re-ranked with the change
 * marked on its chip.
 */
import { executePlan } from '@/features/assistant/execute';
import { interpretLocally } from '@/features/assistant/interpret';
import {
  caveat,
  changedPreferences,
  compactPriceRange,
  matchReason,
  preferenceChips,
  roomLayout,
} from '@/features/discover/presentation';
import { SOFIA_DEMO_LISTINGS } from '@/features/listings/demo/sofia';
import { filterListings, parkingStatus } from '@/features/listings/filter';
import { isSamplePreferences, preferencesFromProfile, SAMPLE_PREFERENCES } from '@/features/listings/store';
import type { Listing } from '@/features/listings/types';

const listing = (n: string): Listing => {
  const l = SOFIA_DEMO_LISTINGS.find((x) => x.id === `demo:sofia-${n}`);
  if (!l) throw new Error(n);
  return l;
};

describe('preference chips', () => {
  it('words the sample preferences the way a Turkish investor says them', () => {
    expect(preferenceChips(SAMPLE_PREFERENCES, 'tr').map((c) => c.label)).toEqual(['Daire', '100–150 bin €', '1+1 / 2+1', 'Kiralık yatırım']);
    expect(preferenceChips({ ...SAMPLE_PREFERENCES, parking: 'preferred' }, 'tr').map((c) => c.label)).toContain('Otopark tercihi');
    expect(preferenceChips({ ...SAMPLE_PREFERENCES, parking: 'required' }, 'tr').map((c) => c.label)).toContain('Otopark şart');
  });

  it('keeps the Turkish room count in English when the user asked in it', () => {
    expect(preferenceChips(SAMPLE_PREFERENCES, 'en').map((c) => c.label)).toEqual(['Apartment', '€100k–150k', '1+1 / 2+1', 'To rent out']);
    const plain = { ...SAMPLE_PREFERENCES, roomRequest: undefined };
    expect(preferenceChips(plain, 'en').find((c) => c.field === 'bedrooms')?.label).toBe('1 or 2 bedrooms');
  });

  it('writes price ranges compactly', () => {
    expect(compactPriceRange('100000', '165000', 'EUR', 'tr')).toBe('100–165 bin €');
    expect(compactPriceRange(undefined, '150000', 'EUR', 'tr')).toBe('150 bin €’ya kadar');
    expect(compactPriceRange('950000', '1200000', 'EUR', 'tr')).toBe('950 bin – 1,2 milyon €');
    expect(compactPriceRange('100000', undefined, 'EUR', 'en')).toBe('From €100k');
    expect(compactPriceRange('950000', '1200000', 'EUR', 'en')).toBe('€950k–1.2M');
  });

  it('marks only the preferences a change touched', () => {
    expect(changedPreferences(SAMPLE_PREFERENCES, { ...SAMPLE_PREFERENCES, parking: 'preferred' })).toEqual(['parking']);
    expect(changedPreferences(SAMPLE_PREFERENCES, { ...SAMPLE_PREFERENCES, maxPrice: '165000' })).toEqual(['price']);
    expect(changedPreferences(SAMPLE_PREFERENCES, SAMPLE_PREFERENCES)).toEqual([]);
  });
});

describe('listing cards', () => {
  it('gives the layout in the user’s convention, beside the source’s own words', () => {
    // Bulgarian "двустаен" (two rooms, the living room counted) is a Turkish 1+1.
    expect(listing('001').roomDescription).toBe('двустаен');
    expect(roomLayout(listing('001'), 'tr')).toBe('1+1');
    expect(roomLayout(listing('014'), 'tr')).toBe('Stüdyo');
    expect(roomLayout(listing('002'), 'en')).toBe('2 bedrooms');
  });

  it('states one reason from the data, preferring what was asked last', () => {
    const prefs = { ...SAMPLE_PREFERENCES, parking: 'preferred' as const };
    expect(matchReason(listing('002'), prefs)).toEqual({ kind: 'parking', parking: 'garage' });
    // No confirmed parking: the reason falls back to the budget, and the card says parking is not stated.
    const noParking = listing('009');
    expect(parkingStatus(noParking)).toBe('unknown');
    expect(matchReason(noParking, prefs)).toEqual({ kind: 'under_budget', headroom: '14000', currency: 'EUR' });
    expect(caveat(noParking, prefs, matchReason(noParking, prefs))).toEqual({ parking: 'unknown' });
    // Near the metro, with a location: the distance; without one, no distance is invented.
    const metro = { ...SAMPLE_PREFERENCES, sort: 'metro_distance' as const };
    expect(matchReason(listing('001'), metro)?.kind).toBe('metro');
    expect(matchReason(noParking, metro)?.kind).toBe('under_budget');
    expect(caveat(noParking, metro, matchReason(noParking, metro))).toEqual({ metroUnknown: true });
    // Sorted by the metro with parking preferred: the distance explains the order, the parking is still stated.
    const both = { ...prefs, sort: 'metro_distance' as const };
    const garage = listing('002');
    expect(matchReason(garage, both)?.kind).toBe('metro');
    expect(caveat(garage, both, matchReason(garage, both))).toEqual({ parking: 'confirmed' });
  });

  it('gives no reason when the preferences say nothing the listing can be checked against', () => {
    const none = { ...SAMPLE_PREFERENCES, propertyType: undefined, minPrice: undefined, maxPrice: undefined, bedrooms: [], roomRequest: undefined };
    expect(matchReason(listing('001'), none)).toBeUndefined();
  });
});

describe('saved preferences', () => {
  it('starts from the profile only with what the profile states', () => {
    const profile = { objectives: ['rental_income'] as const, targetCountries: ['BG'], propertyTypes: ['apartment'] as const, budget: '100k_250k' as const };
    expect(preferencesFromProfile({ ...profile, objectives: [...profile.objectives], propertyTypes: [...profile.propertyTypes] }, 'EUR')).toMatchObject({
      market: 'sofia',
      propertyType: 'apartment',
      minPrice: '100000',
      maxPrice: '250000',
      purpose: 'rental',
    });
    // A budget in another currency is not turned into euros.
    const inLira = preferencesFromProfile({ objectives: [], targetCountries: [], propertyTypes: [], budget: '100k_250k' }, 'TRY');
    expect(inLira.minPrice).toBeUndefined();
    expect(inLira.maxPrice).toBeUndefined();
  });

  it('knows when the sample preferences are still on screen', () => {
    expect(isSamplePreferences(SAMPLE_PREFERENCES)).toBe(true);
    expect(isSamplePreferences({ ...SAMPLE_PREFERENCES, parking: 'preferred' })).toBe(false);
  });
});

describe('“otoparklıları öne al” on the saved preferences', () => {
  const before = filterListings(SOFIA_DEMO_LISTINGS, SAMPLE_PREFERENCES, []).items;

  it('opens on a listing in Sofia that fits the preferences', () => {
    const first = before[0]!;
    expect(first.city).toBe('Sofia');
    expect(first.propertyType).toBe('apartment');
    expect(Number(first.price)).toBeGreaterThanOrEqual(100000);
    expect(Number(first.price)).toBeLessThanOrEqual(150000);
    expect(['1', '2']).toContain(String(first.bedrooms));
  });

  it('is a change to the current search: parking preferred, everything else kept', () => {
    const plan = interpretLocally('otoparklıları öne al', { criteria: SAMPLE_PREFERENCES, resultCount: 10, hasSelection: false, hasSearch: true });
    expect(plan.actions).toEqual([{ type: 'update_criteria', mode: 'refine', patch: { parking: 'preferred' } }]);
    const result = executePlan({
      plan,
      criteria: SAMPLE_PREFERENCES,
      hasSearch: true,
      visibleIds: before.slice(0, 10).map((l) => l.id),
      selectedId: undefined,
      listings: SOFIA_DEMO_LISTINGS,
      rates: [],
    });
    expect(changedPreferences(SAMPLE_PREFERENCES, result.criteria)).toEqual(['parking']);
    // The same listings, re-ranked: confirmed parking first, none dropped.
    expect(result.results.map((l) => l.id).sort()).toEqual(before.map((l) => l.id).sort());
    const ranks = result.results.map((l) => ({ confirmed: 0, unknown: 1, none: 2 })[parkingStatus(l)]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(parkingStatus(result.results[0]!)).toBe('confirmed');
  });

  it('reads the English and other Turkish forms the same way, and "without parking" as no condition', () => {
    const ctx = { criteria: SAMPLE_PREFERENCES, resultCount: 10, hasSelection: false, hasSearch: true };
    expect(interpretLocally('Put the ones with parking first', ctx).actions).toEqual([
      { type: 'update_criteria', mode: 'refine', patch: { parking: 'preferred' } },
    ]);
    expect(interpretLocally('Otoparkı olanları önce göster', ctx).actions[0]).toEqual({ type: 'update_criteria', mode: 'refine', patch: { parking: 'preferred' } });
    expect(interpretLocally('Otopark şart', ctx).actions[0]).toEqual({ type: 'update_criteria', mode: 'refine', patch: { parking: 'required' } });
  });

  it('names only what changed when a request restates the saved preferences', () => {
    const plan = interpretLocally('Sofya’da 100 ile 150 bin euro arası 1+1 veya 2+1 daire, otopark şart', {
      criteria: SAMPLE_PREFERENCES,
      resultCount: 10,
      hasSelection: false,
      hasSearch: true,
    });
    const result = executePlan({ plan, criteria: SAMPLE_PREFERENCES, hasSearch: true, visibleIds: [], selectedId: undefined, listings: SOFIA_DEMO_LISTINGS, rates: [] });
    const search = result.outcomes.find((o) => o.kind === 'search');
    const changed = search && 'changed' in search ? search.changed : [];
    // The user's own wording of the room count is kept, but the reply does not name it.
    expect(changed.filter((k) => k !== 'roomRequest')).toEqual(['parking']);
  });
});
