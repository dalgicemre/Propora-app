/**
 * A source's terms decide what PROPORA may show; a listing that states
 * nothing about its price is never given one. The listings here are made up
 * for the tests.
 */
import { SOFIA_REFERENCE_LISTINGS } from '../demo/sofiaReference';
import { filterListings } from '../filter';
import { TEST_PLACE as SOFIA } from '../places';
import { defaultFilters } from '../store';
import { linkDomain, listingShape, withinTerms } from '../terms';
import type { Listing } from '../types';

const [home] = SOFIA_REFERENCE_LISTINGS;
const source = (show: Listing['source']['terms']) => ({ id: 'test', name: 'Test', kind: 'demo' as const, ...(show ? { terms: show } : {}) });

describe('a source’s terms', () => {
  it('keep everything when the source sets none', () => {
    const l = withinTerms({ ...home!, source: source(undefined) });
    expect(l.price).toBe(home!.price);
    expect(l.photos).toEqual(home!.photos);
    expect(l.withheld).toBeUndefined();
    expect(listingShape(l)).toBe('rich');
  });

  it('remove each part the terms do not allow, and note it as withheld', () => {
    const l = withinTerms({ ...home!, source: source({ show: ['price', 'facts'] }) });
    expect(l.photos).toEqual([]);
    expect(l.location).toBeUndefined();
    expect(l.price).toBe(home!.price);
    expect(l.areaSqm).toBe(home!.areaSqm);
    // Only what the source supplied is noted as withheld (this home states no map position).
    expect(l.withheld).toEqual(['photos']);
    expect(listingShape(l)).toBe('text');
  });

  it('leave a link-only result with its title, place, source and link', () => {
    const l = withinTerms({ ...home!, source: source({ show: [] }) });
    expect(l).toMatchObject({ title: home!.title, city: 'Sofia', country: 'BG', url: home!.url, parking: 'not_stated' });
    expect([l.price, l.currency, l.areaSqm, l.bedrooms, l.floor, l.building, l.propertyType, l.description]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(l.withheld).toEqual(expect.arrayContaining(['price', 'photos', 'facts']));
    expect(listingShape(l)).toBe('link');
  });

  it('never add a part the source does not supply', () => {
    const bare: Listing = { ...home!, photos: [], price: undefined, currency: undefined, source: source({ show: ['price', 'photos', 'facts'] }) };
    const l = withinTerms(bare);
    expect(l.price).toBeUndefined();
    expect(l.photos).toEqual([]);
    expect(l.withheld).toBeUndefined();
  });
});

describe('a listing without a price', () => {
  const unpriced: Listing = { ...home!, id: 'test:unpriced', price: undefined, currency: undefined };
  const all = [unpriced, ...SOFIA_REFERENCE_LISTINGS];

  it('is left out of a price range and counted, never compared at a guessed price', () => {
    const r = filterListings(all, { ...defaultFilters(SOFIA), maxPrice: '1000000' }, []);
    expect(r.items.some((l) => l.id === unpriced.id)).toBe(false);
    expect(r.unpriced).toBe(1);
  });

  it('is listed without a range, after every priced home in either price order', () => {
    for (const sort of ['price_asc', 'price_desc', 'price_per_sqm'] as const) {
      const r = filterListings(all, { ...defaultFilters(SOFIA), sort }, []);
      expect(r.items.at(-1)?.id).toBe(unpriced.id);
      expect(r.unpriced).toBe(0);
    }
  });
});

describe('where a link goes', () => {
  it('names the site, without "www."', () => {
    expect(linkDomain('https://www.example.com/a?b=1')).toBe('example.com');
    expect(linkDomain('http://imoti.example.org:8080/x')).toBe('imoti.example.org');
    expect(linkDomain('javascript:alert(1)')).toBeUndefined();
    expect(linkDomain(undefined)).toBeUndefined();
  });
});
