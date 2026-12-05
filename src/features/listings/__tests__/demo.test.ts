import { DEMO_SOURCE, SOFIA_DEMO_LISTINGS } from '../demo/sofia';
import { DEMO_AGENCY_SOURCE, SOFIA_DEMO_AGENCY_LISTINGS } from '../demo/sofiaAgency';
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
    const demo = await searchListings('demo', 'sofia');
    expect(demo.every((l) => l.source.kind === 'demo')).toBe(true);
    // 24 + 4 from the second agency, three of which are the same homes as listings already there.
    expect(demo.length).toBe(SOFIA_DEMO_LISTINGS.length + 1);
  });

  it('show a home listed by both demo agencies once, at the lower price, naming the other source', async () => {
    const demo = await searchListings('demo', 'sofia');
    const druzhba = demo.filter((l) => l.neighborhood === 'Druzhba 1');
    expect(druzhba).toHaveLength(1);
    expect(druzhba[0]).toMatchObject({ id: 'demo-agency:agency-002', price: '146000', source: DEMO_AGENCY_SOURCE });
    expect(druzhba[0]?.alsoListedAt).toEqual([{ id: 'demo:sofia-002', source: DEMO_SOURCE, url: undefined, price: '148500', currency: 'EUR' }]);
    const studentski = demo.find((l) => l.id === 'demo:sofia-003');
    expect(studentski?.alsoListedAt?.map((c) => c.id)).toEqual(['demo-agency:agency-003']);
    // Same block, another floor: a different flat.
    expect(demo.filter((l) => l.neighborhood === 'Mladost 1').map((l) => l.id)).toEqual(['demo:sofia-001', 'demo-agency:agency-101']);
  });

  it('from the second agency are labelled demo too, with no link and no photos', () => {
    for (const l of SOFIA_DEMO_AGENCY_LISTINGS) {
      expect(l.source).toBe(DEMO_AGENCY_SOURCE);
      expect(l.url).toBeUndefined();
      expect(l.photos).toEqual([]);
      expect(l.id).toBe(`demo-agency:${l.externalId}`);
    }
  });

  it('can be opened by id', async () => {
    expect((await getListing('demo:sofia-001'))?.neighborhood).toBe('Mladost 1');
    // Opened as the search shows it, with the other agency's copy named.
    expect((await getListing('demo:sofia-003'))?.alsoListedAt?.map((c) => c.source.name)).toEqual([DEMO_AGENCY_SOURCE.name]);
    expect(await getListing('demo:missing')).toBeUndefined();
    expect(await getListing('other:sofia-001')).toBeUndefined();
  });
});
