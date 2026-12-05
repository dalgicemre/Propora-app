/**
 * THE EXAMPLE SELECTION: four real listings for sale in Sofia, from
 * Bulgarian Properties, copied once from the PROPORA Studio reference on
 * 5 December 2026. It is not a live search and never changes: the price or
 * availability at the source may have changed since. Every screen that shows
 * these listings says so and links to the original listing.
 *
 * Only what the source states is kept, as structured facts. Where the
 * listing gives no total floor count, parking, location or building name,
 * none is filled in, and no description is written for it.
 * The links follow the agency's address pattern for each listing id and
 * could not be checked from the build machine.
 *
 * The photos are the agency's own and are bundled for the private preview
 * only; showing them publicly needs the agency's permission (see
 * assets/listings/bulgarian-properties/README.md).
 */
import type { Listing, ListingSource } from '../types';

export const REFERENCE_SOURCE: ListingSource = {
  id: 'bp-sample',
  name: 'Bulgarian Properties',
  kind: 'demo',
  website: 'https://www.bulgarianproperties.com',
  fixedCopy: { copiedOn: '2026-12-05' },
};

export const REFERENCE_COPIED_AT = '2026-12-05T09:00:00Z';

/** The original listing at Bulgarian Properties. */
function sourceUrl(id: string, bedrooms: number): string {
  return `https://www.bulgarianproperties.com/${bedrooms}-bedroom_apartments_in_Bulgaria/AD${id}BG_${bedrooms}-bedroom_apartment_for_sale_in_Sofia.html`;
}

function listing(id: string, bedrooms: number, fields: Omit<Listing, 'id' | 'source' | 'externalId' | 'url' | 'title' | 'propertyType' | 'market' | 'country' | 'city' | 'neighborhood' | 'currency' | 'bedrooms' | 'retrievedAt'>): Listing {
  const externalId = `AD${id}BG`;
  return {
    id: `${REFERENCE_SOURCE.id}:${externalId}`,
    source: REFERENCE_SOURCE,
    externalId,
    url: sourceUrl(id, bedrooms),
    title: `${bedrooms}-bedroom apartment for sale in Sofia`,
    propertyType: 'apartment',
    market: 'sofia',
    country: 'BG',
    city: 'Sofia',
    neighborhood: 'Malinova Dolina',
    currency: 'EUR',
    bedrooms,
    retrievedAt: REFERENCE_COPIED_AT,
    ...fields,
  };
}

export const SOFIA_REFERENCE_LISTINGS: readonly Listing[] = [
  listing('91534', 1, {
    price: '139584',
    areaSqm: '58.16',
    floor: 3,
    building: 'Lux Building 9',
    parking: 'not_stated',
    buyerCommission: 'none',
    facing: { direction: 'east' },
    photos: [{ uri: '', asset: require('../../../../assets/listings/bulgarian-properties/91534.jpg'), width: 640, height: 800, kind: 'floor_plan' }],
  }),
  listing('91533', 1, {
    price: '139584',
    areaSqm: '58.16',
    floor: 2,
    building: 'Lux Building 9',
    parking: 'not_stated',
    buyerCommission: 'charged',
    facing: { direction: 'east' },
    photos: [{ uri: '', asset: require('../../../../assets/listings/bulgarian-properties/91533.jpg'), width: 1000, height: 750, kind: 'exterior' }],
  }),
  listing('89431', 1, {
    price: '175000',
    areaSqm: '67.38',
    floor: 6,
    totalFloors: 6,
    building: 'Lux Building 6',
    parking: 'not_stated',
    terrace: 'roof_terrace',
    photos: [{ uri: '', asset: require('../../../../assets/listings/bulgarian-properties/89431.jpg'), width: 1000, height: 750, kind: 'interior' }],
  }),
  listing('89424', 2, {
    price: '271272',
    areaSqm: '113.03',
    floor: 3,
    parking: 'not_stated',
    facing: { direction: 'south', part: 'living_room' },
    photos: [{ uri: '', asset: require('../../../../assets/listings/bulgarian-properties/89424.jpg'), width: 1000, height: 750, kind: 'interior' }],
  }),
];
