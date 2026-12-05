import { DEMO_SOURCE, SOFIA_DEMO_LISTINGS } from '../demo/sofia';
import { getListing, providersFor, searchListings } from '../providers';

describe('demo listings', () => {
  it('are all labelled as demo, with no link to an original listing and no photos', () => {
    for (const l of SOFIA_DEMO_LISTINGS) {
      expect(l.source).toBe(DEMO_SOURCE);
      expect(l.source.kind).toBe('demo');
      expect(l.url).toBeUndefined();
      expect(l.photos).toEqual([]);
      expect(l.id).toBe(`demo:${l.externalId}`);
    }
  });

  it('have unique ids and valid prices', () => {
    expect(new Set(SOFIA_DEMO_LISTINGS.map((l) => l.id)).size).toBe(SOFIA_DEMO_LISTINGS.length);
    for (const l of SOFIA_DEMO_LISTINGS) {
      expect(Number(l.price)).toBeGreaterThan(0);
      if (l.areaSqm) expect(Number(l.areaSqm)).toBeGreaterThan(0);
      expect(l.currency).toBe('EUR');
    }
  });

  it('count bedrooms the Bulgarian way: rooms include the living room', () => {
    for (const l of SOFIA_DEMO_LISTINGS.filter((x) => x.propertyType === 'apartment')) {
      expect(l.bedrooms).toBe(l.rooms! - 1);
    }
  });

  it('are never returned by a live search', async () => {
    expect(providersFor('live', 'sofia')).toEqual([]);
    expect(await searchListings('live', 'sofia')).toEqual([]);
    expect((await searchListings('demo', 'sofia')).length).toBe(SOFIA_DEMO_LISTINGS.length);
  });

  it('can be opened by id', async () => {
    expect((await getListing('demo:sofia-001'))?.neighborhood).toBe('Mladost 1');
    expect(await getListing('demo:missing')).toBeUndefined();
    expect(await getListing('other:sofia-001')).toBeUndefined();
  });
});
