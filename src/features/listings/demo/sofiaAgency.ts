/**
 * DEMO LISTINGS from a second, made-up agency, so the app's handling of the
 * same home listed twice can be tried. Like the other demo listings they are
 * not real properties for sale, have no original listing and no photos.
 *
 * Three of them are the same homes as demo listings 002, 003 and 012, as
 * another agency would list them: rounded a little differently and at a
 * slightly different price. The app shows each of those homes once. The
 * fourth is a different flat in Mladost 1, on another floor from 001: it
 * looks alike but is not the same home, and must stay separate.
 */
import type { Listing, ListingSource } from '../types';

import { DEMO_RETRIEVED_AT, SOFIA_DEMO_LISTINGS } from './sofia';

export const DEMO_AGENCY_SOURCE: ListingSource = {
  id: 'demo-agency',
  name: 'PROPORA demo agency',
  kind: 'demo',
};

function copyOf(n: string, change: Partial<Listing>): Listing {
  const original = SOFIA_DEMO_LISTINGS.find((l) => l.externalId === `sofia-${n}`);
  if (!original) throw new Error(`demo listing ${n} is missing`);
  const externalId = `agency-${n}`;
  return { ...original, id: `${DEMO_AGENCY_SOURCE.id}:${externalId}`, source: DEMO_AGENCY_SOURCE, externalId, ...change };
}

export const SOFIA_DEMO_AGENCY_LISTINGS: readonly Listing[] = [
  // The same homes as 002, 003 and 012.
  copyOf('002', { price: '146000', areaSqm: '81.5', title: 'Spacious 2-bedroom flat with garage in Druzhba 1', listedOn: '2026-11-26' }),
  copyOf('003', { price: '114000', areaSqm: '58.4', title: 'Furnished flat for letting, Studentski grad', listedOn: '2026-11-28' }),
  copyOf('012', { price: '185000', title: 'Lozenets, one bedroom, garage', listedOn: '2026-11-29' }),
  // A different flat in Mladost 1: lower floor, so not the same home as 001.
  {
    id: `${DEMO_AGENCY_SOURCE.id}:agency-101`,
    source: DEMO_AGENCY_SOURCE,
    externalId: 'agency-101',
    title: 'One-bedroom flat, Mladost 1, second floor',
    propertyType: 'apartment',
    market: 'sofia',
    country: 'BG',
    city: 'Sofia',
    neighborhood: 'Mladost 1',
    price: '121000',
    currency: 'EUR',
    areaSqm: '63',
    rooms: 2,
    roomDescription: 'двустаен',
    bedrooms: 1,
    floor: 2,
    totalFloors: 8,
    buildingYear: 2009,
    parking: 'not_stated',
    location: { lat: 42.6566, lon: 23.3692, precision: 'approximate' },
    photos: [],
    description: 'One bedroom, kitchen with dining area, one balcony. Ten minutes on foot to the metro.',
    listedOn: '2026-12-01',
    retrievedAt: DEMO_RETRIEVED_AT,
  },
];
