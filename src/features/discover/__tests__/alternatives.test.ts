import { TEST_PLACE as SOFIA } from '@/features/listings/places';
import { suggestExpansion } from '@/features/discover/expansion';
import { isSeen, seenIdsOf, unseenBatch } from '@/features/discover/seen';
import { similarHomes } from '@/features/discover/similar';
import { dedupeListings } from '@/features/listings/dedupe';
import { SOFIA_DEMO_LISTINGS } from '@/features/listings/demo/sofia';
import { SOFIA_DEMO_AGENCY_LISTINGS } from '@/features/listings/demo/sofiaAgency';
import { filterListings } from '@/features/listings/filter';
import { defaultFilters } from '@/features/listings/store';
import type { Listing, ListingFilters } from '@/features/listings/types';

/** The acceptance search: Sofia, up to €150,000, 1+1 or 2+1 to rent out, parking preferred. */
const SEARCH: ListingFilters = {
  ...defaultFilters(SOFIA),
  propertyType: 'apartment',
  maxPrice: '150000',
  bedrooms: ['1', '2'],
  roomRequest: { text: '1+1 veya 2+1', convention: 'tr_plus' },
  parking: 'preferred',
  purpose: 'rental',
};

/** The made-up listings of both demo agencies, as a search would show them. */
const all: readonly Listing[] = dedupeListings([...SOFIA_DEMO_LISTINGS, ...SOFIA_DEMO_AGENCY_LISTINGS]);
const matches: readonly Listing[] = filterListings(all, SEARCH, []).items;
const byId = (id: string) => all.find((l) => l.id === id)!;

describe('similar homes', () => {
  it('puts a home in the same neighbourhood at a similar price and size first, and says how it differs', () => {
    const [first] = similarHomes(byId('demo:sofia-001'), matches);
    expect(first?.listing.id).toBe('demo-agency:agency-101');
    expect(first?.place).toEqual({ kind: 'same_neighborhood' });
    expect(first?.facts).toEqual([{ kind: 'cheaper', amount: '8000', currency: 'EUR' }]);
  });

  it('only returns homes of the current search, so the budget ceiling holds, and never the home itself', () => {
    for (const ref of matches) {
      const similar = similarHomes(ref, matches);
      expect(similar.map((s) => s.listing.id)).not.toContain(ref.id);
      for (const s of similar) {
        expect(Number(s.listing.price)).toBeLessThanOrEqual(150_000);
        expect(['1', '2']).toContain(String(s.listing.bedrooms));
      }
    }
  });

  it('ranks closer places, prices and sizes first', () => {
    const similar = similarHomes(byId('demo:sofia-007'), matches);
    const scores = similar.map((s) => s.score);
    expect([...scores].sort((a, b) => a - b)).toEqual(scores);
    // Mladost 1, 700 m away, same price and size: the closest.
    expect(similar[0]).toMatchObject({ listing: { id: 'demo-agency:agency-101' }, place: { kind: 'distance', meters: 700 }, facts: [{ kind: 'alike', same: false }] });
  });

  it('names a trade-off: smaller but cheaper, larger but dearer', () => {
    const cheap = similarHomes(byId('demo:sofia-003'), matches).find((s) => s.listing.id === 'demo:sofia-018');
    expect(cheap?.facts).toEqual([
      { kind: 'smaller', sqm: 6 },
      { kind: 'cheaper', amount: '12500', currency: 'EUR' },
    ]);
    const big = similarHomes(byId('demo:sofia-018'), matches).find((s) => s.listing.id === 'demo:sofia-003');
    expect(big?.facts).toEqual([
      { kind: 'larger', sqm: 6 },
      { kind: 'pricier', amount: '12500', currency: 'EUR' },
    ]);
  });

  it('leaves out other agencies’ copies of the same home', () => {
    const druzhba = byId('demo-agency:agency-002');
    expect(druzhba.alsoListedAt?.map((c) => c.id)).toEqual(['demo:sofia-002']);
    expect(similarHomes(druzhba, [...matches, byId('demo:sofia-003')]).map((s) => s.listing.id)).not.toContain('demo:sofia-002');
  });
});

describe('homes not seen yet', () => {
  it('skips what was shown, in the search order', () => {
    const seen = new Set(seenIdsOf(matches.slice(0, 10)));
    const next = unseenBatch(matches, seen, 10);
    expect(next.map((l) => l.id)).toEqual(matches.slice(10).map((l) => l.id));
    expect(next.every((l) => !isSeen(l, seen))).toBe(true);
    expect(unseenBatch(matches, new Set([...seen, ...seenIdsOf(next)]), 10)).toEqual([]);
  });

  it('counts a home as seen when another agency’s listing of it was shown', () => {
    expect(isSeen(byId('demo-agency:agency-002'), new Set(['demo:sofia-002']))).toBe(true);
  });
});

describe('one expansion when nothing matches', () => {
  it('offers the smallest change that finds something, with how many homes it adds', () => {
    const none: ListingFilters = { ...SEARCH, maxPrice: '95000', bedrooms: ['1'], parking: 'required' };
    expect(filterListings(all, none, []).items).toEqual([]);
    const offer = suggestExpansion(all, none, []);
    expect(offer?.expansion).toEqual({ kind: 'raise_max', maxPrice: '105000', currency: 'EUR' });
    expect(offer?.count).toBe(1);
    expect(filterListings(all, offer!.filters, []).items.map((l) => l.id)).toEqual(['demo:sofia-018']);
  });

  it('turns required parking into a preference first when that is enough', () => {
    const offer = suggestExpansion(all, { ...SEARCH, parking: 'required', maxPrice: '119000' }, []);
    expect(offer?.expansion).toEqual({ kind: 'parking_preferred' });
    expect(offer?.filters.parking).toBe('preferred');
  });

  it('adds the next layout and drops the room words that no longer fit', () => {
    const offer = suggestExpansion(all, { ...SEARCH, bedrooms: ['0'], roomRequest: { text: 'stüdyo', convention: 'tr_plus' }, minPrice: '100000' }, []);
    expect(offer?.expansion).toEqual({ kind: 'add_layout', bedrooms: '1' });
    expect(offer?.filters.roomRequest).toBeUndefined();
  });

  it('counts only homes not already excluded, and offers nothing when nothing helps', () => {
    const seen = new Set(all.map((l) => l.id));
    expect(suggestExpansion(all, { ...SEARCH, maxPrice: '95000', bedrooms: ['1'], parking: 'required' }, [], seen)).toBeUndefined();
    expect(suggestExpansion(all, { ...defaultFilters(SOFIA), propertyType: 'apartment', maxPrice: '50000' }, [])).toBeUndefined();
    expect(suggestExpansion(all, { ...defaultFilters(SOFIA), propertyType: 'house', maxPrice: '150000' }, [])).toMatchObject({ expansion: { kind: 'any_type' } });
  });
});
