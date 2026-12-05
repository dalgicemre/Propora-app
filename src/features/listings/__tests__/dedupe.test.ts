import { SOFIA_DEMO_LISTINGS } from '../demo/sofia';
import { dedupeListings, isSameHome } from '../dedupe';
import type { Listing, ListingSource } from '../types';

const A: ListingSource = { id: 'a', name: 'Agency A', kind: 'live' };
const B: ListingSource = { id: 'b', name: 'Agency B', kind: 'live' };
const C: ListingSource = { id: 'c', name: 'Agency C', kind: 'live' };

const base = SOFIA_DEMO_LISTINGS.find((l) => l.externalId === 'sofia-005')!;
const at = (source: ListingSource, change: Partial<Listing> = {}): Listing => ({
  ...base,
  id: `${source.id}:x`,
  source,
  url: `https://${source.id}.example/x`,
  ...change,
});

describe('isSameHome', () => {
  it('matches the same flat at two agencies, rounded and priced a little differently', () => {
    expect(isSameHome(at(A), at(B, { price: '142000', areaSqm: '61.8' }))).toBe(true);
  });

  it('never matches two listings of one source', () => {
    expect(isSameHome(at(A), at(A, { id: 'a:y' }))).toBe(false);
  });

  it('needs every stated fact to agree', () => {
    expect(isSameHome(at(A), at(B, { floor: 2 }))).toBe(false);
    expect(isSameHome(at(A), at(B, { bedrooms: 2 }))).toBe(false);
    expect(isSameHome(at(A), at(B, { areaSqm: '64' }))).toBe(false);
    expect(isSameHome(at(A), at(B, { price: '155000' }))).toBe(false);
    expect(isSameHome(at(A), at(B, { buildingYear: 2005 }))).toBe(false);
    expect(isSameHome(at(A), at(B, { propertyType: 'house' }))).toBe(false);
  });

  it('needs the same place: the neighbourhood, or stated points within 150 m', () => {
    const elsewhere = { neighborhood: 'Lozenets', location: { lat: 42.6745, lon: 23.3265, precision: 'approximate' as const } };
    expect(isSameHome(at(A), at(B, elsewhere))).toBe(false);
    const near = { neighborhood: 'Hladilnika (south)', location: { lat: base.location!.lat + 0.0008, lon: base.location!.lon, precision: 'approximate' as const } };
    expect(isSameHome(at(A), at(B, near))).toBe(true);
  });

  it('does not match on too little evidence', () => {
    expect(isSameHome(at(A, { areaSqm: undefined }), at(B, { areaSqm: undefined }))).toBe(false);
    expect(isSameHome(at(A, { bedrooms: undefined }), at(B))).toBe(false);
  });

  it('matches when an unstated floor leaves nothing to disagree on', () => {
    expect(isSameHome(at(A, { floor: undefined }), at(B))).toBe(true);
  });
});

describe('dedupeListings', () => {
  it('keeps the cheapest copy, in the place the home first appeared, and names the others', () => {
    const other = SOFIA_DEMO_LISTINGS[0]!;
    const out = dedupeListings([at(A, { price: '145000' }), other, at(B, { price: '143000' }), at(C, { price: '146000' })]);
    expect(out.map((l) => l.id)).toEqual(['b:x', other.id]);
    expect(out[0]?.alsoListedAt?.map((c) => [c.source.name, c.price, c.url])).toEqual([
      ['Agency A', '145000', 'https://a.example/x'],
      ['Agency C', '146000', 'https://c.example/x'],
    ]);
  });

  it('leaves different homes alone', () => {
    expect(dedupeListings(SOFIA_DEMO_LISTINGS)).toEqual(SOFIA_DEMO_LISTINGS);
  });

  it('never joins a home to a group it does not match in full', () => {
    // B matches A, C matches B, but C and A are 6% apart in price: three listings, two homes.
    const out = dedupeListings([at(A, { price: '140000' }), at(B, { price: '144000' }), at(C, { price: '148500' })]);
    expect(out).toHaveLength(2);
  });
});
