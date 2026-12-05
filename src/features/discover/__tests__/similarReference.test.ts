import { TEST_PLACE as SOFIA } from '@/features/listings/places';
import { similarHomes } from '@/features/discover/similar';
import { similarLine } from '@/features/discover/wording';
import { SOFIA_REFERENCE_LISTINGS } from '@/features/listings/demo/sofiaReference';
import { filterListings } from '@/features/listings/filter';
import { defaultFilters } from '@/features/listings/store';
import type { ListingFilters } from '@/features/listings/types';
import type { Formatters } from '@/hooks/useFormat';
import { i18n } from '@/i18n';

const [lux9Floor3, lux9Floor2, lux6] = SOFIA_REFERENCE_LISTINGS;
const SEARCH: ListingFilters = { ...defaultFilters(SOFIA), propertyType: 'apartment', maxPrice: '150000', bedrooms: ['1', '2'], parking: 'preferred', purpose: 'rental' };
const fmt = {
  money: (v: string) => `${Number(v).toLocaleString('tr-TR')} €`,
  number: (v: string | number) => Number(v).toLocaleString('tr-TR'),
} as unknown as Formatters;

beforeAll(async () => {
  await i18n.changeLanguage('tr');
});

describe('similar homes in the example selection', () => {
  it('keeps the €150,000 ceiling: only the other flat of the same building is similar', () => {
    const matches = filterListings(SOFIA_REFERENCE_LISTINGS, SEARCH, []).items;
    const similar = similarHomes(lux9Floor3!, matches);
    expect(similar.map((s) => s.listing.externalId)).toEqual(['AD91533BG']);
  });

  it('says it is in the same building, a floor lower, and that the buyer pays a commission there', () => {
    const [home] = similarHomes(lux9Floor3!, [lux9Floor2!]);
    expect(home?.place).toEqual({ kind: 'same_building', floorDelta: -1 });
    expect(home?.facts).toEqual([{ kind: 'commission', commission: 'charged' }]);
    expect(similarLine(home!, i18n.t, fmt)).toBe('Aynı bina · bir kat aşağıda · alıcı komisyonu var');
  });

  it('names size and price differences from the data: larger and dearer', () => {
    const [home] = similarHomes(lux9Floor3!, [lux6!]);
    expect(home?.place).toEqual({ kind: 'same_neighborhood' });
    expect(similarLine(home!, i18n.t, fmt)).toBe('Aynı mahalle · 9 m² daha geniş · 35.416 € daha pahalı');
  });
});
