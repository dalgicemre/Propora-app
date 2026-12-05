import { TEST_PLACE as SOFIA } from '@/features/listings/places';
import { dedupeListings } from '../dedupe';
import { REFERENCE_SOURCE, SOFIA_REFERENCE_LISTINGS } from '../demo/sofiaReference';
import { getListing, searchListings } from '../providers';

describe('the fixed example selection', () => {
  it('is what the example search lists, and only that', async () => {
    const demo = await searchListings('demo', SOFIA);
    expect(demo.map((l) => l.externalId)).toEqual(['AD91534BG', 'AD91533BG', 'AD89431BG', 'AD89424BG']);
    expect(await searchListings('demo', { city: 'Plovdiv', country: 'BG' })).toEqual([]);
  });

  it('is labelled as a fixed copy that is not live', () => {
    expect(REFERENCE_SOURCE.kind).toBe('demo');
    expect(REFERENCE_SOURCE.fixedCopy?.copiedOn).toBe('2026-12-05');
    for (const l of SOFIA_REFERENCE_LISTINGS) {
      expect(l.source).toBe(REFERENCE_SOURCE);
      expect(l.retrievedAt.startsWith('2026-12-05')).toBe(true);
    }
  });

  it('links every listing to its original at the source', () => {
    for (const l of SOFIA_REFERENCE_LISTINGS) {
      const number = l.externalId.replace(/\D/g, '');
      expect(l.url).toBe(
        `https://www.bulgarianproperties.com/${l.bedrooms}-bedroom_apartments_in_Bulgaria/AD${number}BG_${l.bedrooms}-bedroom_apartment_for_sale_in_Sofia.html`,
      );
    }
  });

  it('says what each photo shows', () => {
    expect(SOFIA_REFERENCE_LISTINGS.map((l) => l.photos[0]?.kind)).toEqual(['floor_plan', 'exterior', 'interior', 'interior']);
    for (const l of SOFIA_REFERENCE_LISTINGS) expect(l.photos[0]?.asset).toBeDefined();
  });

  it('states only what the source states: parking is not stated anywhere', () => {
    for (const l of SOFIA_REFERENCE_LISTINGS) expect(l.parking).toBe('not_stated');
    const [a, b] = SOFIA_REFERENCE_LISTINGS;
    expect(a?.buyerCommission).toBe('none');
    expect(b?.buyerCommission).toBe('charged');
    expect(SOFIA_REFERENCE_LISTINGS[3]?.building).toBeUndefined();
  });

  it('keeps two flats in the same building on different floors apart', () => {
    const shown = dedupeListings([...SOFIA_REFERENCE_LISTINGS]);
    expect(shown.filter((l) => l.building === 'Lux Building 9').map((l) => l.floor)).toEqual([3, 2]);
  });

  it('opens by id', async () => {
    expect((await getListing('bp-sample:AD89431BG'))?.terrace).toBe('roof_terrace');
  });
});
