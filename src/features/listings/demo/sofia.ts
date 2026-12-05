/**
 * DEMO LISTINGS: made up for testing the search and analysis flow. They are
 * not real properties for sale, have no original listing to link to and
 * carry no photos. Every screen that shows them says so.
 *
 * Prices and sizes are plausible for Sofia in late 2026 so the flow can be
 * tried with realistic numbers, but they are not market data and must never
 * be used as such. Neighbourhood names are real districts of Sofia.
 *
 * Several listings are deliberate near misses for the pilot search
 * ("apartment, €100,000–€150,000, one or two bedrooms, parking"): parking not
 * stated, no parking, just over or under budget, or a studio.
 *
 * Locations are made-up points inside each neighbourhood, marked approximate,
 * so the "near the metro" ranking can be tried. Two listings (009, 017) have
 * no location on purpose: their metro distance must show as unknown.
 * `roomDescription` is the Bulgarian room count a Sofia listing would use
 * (the living room counts as a room).
 */
import type { PropertyType } from '@/domain/types';

import type { Listing, ListingSource, ParkingInfo } from '../types';

export const DEMO_SOURCE: ListingSource = {
  id: 'demo',
  name: 'PROPORA demo listings',
  kind: 'demo',
};

/** All demo listings were "retrieved" at the same fixed time, so tests and screenshots never change. */
export const DEMO_RETRIEVED_AT = '2026-12-01T09:00:00Z';

interface Row {
  n: string;
  /** Approximate latitude and longitude. */
  at?: readonly [number, number];
  type: PropertyType;
  title: string;
  neighborhood: string;
  price: string;
  area?: string;
  rooms?: number;
  bedrooms?: number;
  floor?: number;
  totalFloors?: number;
  year?: number;
  parking: ParkingInfo;
  listedOn: string;
  description: string;
}

const ROWS: readonly Row[] = [
  // Matches for the pilot search
  { n: '001', at: [42.656, 23.368], type: 'apartment', title: 'Two-room flat near Mladost 1 metro', neighborhood: 'Mladost 1', price: '129000', area: '64', rooms: 2, bedrooms: 1, floor: 5, totalFloors: 8, year: 2009, parking: 'parking_space', listedOn: '2026-11-24', description: 'One bedroom, separate kitchen, two balconies. Parking space in the courtyard is included in the price. Five minutes on foot to the metro.' },
  { n: '002', at: [42.6612, 23.399], type: 'apartment', title: 'Three-room flat with garage, Druzhba 1', neighborhood: 'Druzhba 1', price: '148500', area: '82', rooms: 3, bedrooms: 2, floor: 3, totalFloors: 6, year: 2015, parking: 'garage', listedOn: '2026-11-20', description: 'Two bedrooms, living room with kitchenette, brick building with lift. Underground garage space included.' },
  { n: '003', at: [42.6505, 23.346], type: 'apartment', title: 'Two-room flat, Studentski grad', neighborhood: 'Studentski grad', price: '112000', area: '58', rooms: 2, bedrooms: 1, floor: 2, totalFloors: 7, year: 2012, parking: 'parking_space', listedOn: '2026-11-27', description: 'Furnished one-bedroom flat in a student area with steady rental demand. Open-air parking space with the flat.' },
  { n: '004', at: [42.68, 23.2655], type: 'apartment', title: 'Three-room flat in a new building, Ovcha kupel', neighborhood: 'Ovcha kupel', price: '139900', area: '78', rooms: 3, bedrooms: 2, floor: 4, totalFloors: 6, year: 2019, parking: 'garage', listedOn: '2026-11-18', description: 'Two bedrooms and two bathrooms. Building completed and certified (Act 16). Garage sold together with the flat.' },
  { n: '005', at: [42.656, 23.3195], type: 'apartment', title: 'Two-room flat with view, Hladilnika', neighborhood: 'Hladilnika', price: '145000', area: '61', rooms: 2, bedrooms: 1, floor: 6, totalFloors: 9, year: 2017, parking: 'parking_space', listedOn: '2026-11-29', description: 'One bedroom facing Vitosha. Parking space in the building’s yard included. Close to a large shopping centre.' },
  { n: '006', at: [42.7105, 23.308], type: 'apartment', title: 'Three-room flat, Banishora', neighborhood: 'Banishora', price: '133000', area: '79', rooms: 3, bedrooms: 2, floor: 2, totalFloors: 5, year: 2008, parking: 'garage', listedOn: '2026-11-15', description: 'Two bedrooms, renovated bathroom. Garage in the same building is part of the sale.' },
  { n: '007', at: [42.6627, 23.37], type: 'apartment', title: 'Two-room flat, Poligona', neighborhood: 'Poligona', price: '121000', area: '62', rooms: 2, bedrooms: 1, floor: 7, totalFloors: 12, year: 2006, parking: 'parking_space', listedOn: '2026-11-22', description: 'One bedroom, east-facing. Assigned parking space behind the building.' },

  // Near misses
  { n: '008', at: [42.714, 23.2525], type: 'apartment', title: 'Three-room flat in a panel block, Lyulin 5', neighborhood: 'Lyulin 5', price: '104000', area: '67', rooms: 3, bedrooms: 2, floor: 4, totalFloors: 8, year: 1984, parking: 'not_stated', listedOn: '2026-11-25', description: 'Two bedrooms, needs refreshing. Near the metro.' },
  { n: '009', type: 'apartment', title: 'Two-room flat, Geo Milev', neighborhood: 'Geo Milev', price: '136000', area: '60', rooms: 2, bedrooms: 1, floor: 3, totalFloors: 6, year: 1998, parking: 'not_stated', listedOn: '2026-11-19', description: 'One bedroom, quiet street, close to parks and schools.' },
  { n: '010', at: [42.732, 23.306], type: 'apartment', title: 'Three-room flat, Nadezhda 2', neighborhood: 'Nadezhda 2', price: '118000', area: '72', rooms: 3, bedrooms: 2, floor: 5, totalFloors: 8, year: 1979, parking: 'none', listedOn: '2026-11-12', description: 'Two bedrooms. No parking with the flat; street parking only.' },
  { n: '011', at: [42.6675, 23.3505], type: 'apartment', title: 'Two-room flat, Dianabad', neighborhood: 'Dianabad', price: '127500', area: '55', rooms: 2, bedrooms: 1, floor: 1, totalFloors: 4, year: 1972, parking: 'none', listedOn: '2026-11-26', description: 'One bedroom near the Borisova gradina park. No parking space.' },
  { n: '012', at: [42.6745, 23.3265], type: 'apartment', title: 'Two-room flat with garage, Lozenets', neighborhood: 'Lozenets', price: '189000', area: '74', rooms: 2, bedrooms: 1, floor: 4, totalFloors: 6, year: 2016, parking: 'garage', listedOn: '2026-11-28', description: 'One large bedroom in a sought-after district. Garage included.' },
  { n: '013', at: [42.6265, 23.38], type: 'apartment', title: 'Two-room flat with garage, Mladost 4', neighborhood: 'Mladost 4', price: '152500', area: '71', rooms: 2, bedrooms: 1, floor: 6, totalFloors: 7, year: 2018, parking: 'garage', listedOn: '2026-11-21', description: 'One bedroom, new building with garage. Close to the Business Park.' },
  { n: '014', at: [42.695, 23.326], type: 'apartment', title: 'Studio in the centre', neighborhood: 'Center', price: '98000', area: '38', rooms: 1, bedrooms: 0, floor: 3, totalFloors: 5, year: 1935, parking: 'not_stated', listedOn: '2026-11-23', description: 'Studio in a pre-war building, suited to short-term letting where allowed.' },
  { n: '015', at: [42.651, 23.347], type: 'apartment', title: 'Studio, Studentski grad', neighborhood: 'Studentski grad', price: '72000', area: '32', rooms: 1, bedrooms: 0, floor: 1, totalFloors: 6, year: 2010, parking: 'parking_space', listedOn: '2026-11-14', description: 'Small studio let to students. Parking space included.' },
  { n: '016', at: [42.6615, 23.305], type: 'apartment', title: 'Four-room flat, Krastova vada', neighborhood: 'Krastova vada', price: '310000', area: '128', rooms: 4, bedrooms: 3, floor: 3, totalFloors: 5, year: 2021, parking: 'garage', listedOn: '2026-11-17', description: 'Three bedrooms, two bathrooms, garage and storage room.' },
  { n: '017', type: 'apartment', title: 'Four-room flat, Lagera', neighborhood: 'Lagera', price: '149000', area: '95', rooms: 4, bedrooms: 3, floor: 8, totalFloors: 10, year: 2004, parking: 'parking_space', listedOn: '2026-11-16', description: 'Three bedrooms, parking space included.' },
  { n: '018', at: [42.644, 23.379], type: 'apartment', title: 'Two-room flat, Mladost 3', neighborhood: 'Mladost 3', price: '99500', area: '52', rooms: 2, bedrooms: 1, floor: 9, totalFloors: 14, year: 1988, parking: 'parking_space', listedOn: '2026-11-13', description: 'One bedroom with parking space. Panel block near the ring road.' },
  { n: '019', at: [42.6995, 23.3425], type: 'apartment', title: 'Two-room flat, Oborishte', neighborhood: 'Oborishte', price: '149000', area: '58', rooms: 2, bedrooms: 1, floor: 2, totalFloors: 4, year: 1960, parking: 'none', listedOn: '2026-11-30', description: 'One bedroom in a central, green district. No parking.' },
  { n: '020', at: [42.664, 23.2955], type: 'apartment', title: 'Three-room flat with garage, Manastirski livadi', neighborhood: 'Manastirski livadi', price: '162000', area: '88', rooms: 3, bedrooms: 2, floor: 5, totalFloors: 8, year: 2020, parking: 'garage', listedOn: '2026-11-11', description: 'Two bedrooms in a gated complex. Garage included.' },

  // Other property types
  { n: '021', at: [42.649, 23.27], type: 'house', title: 'Family house, Boyana', neighborhood: 'Boyana', price: '465000', area: '210', rooms: 6, bedrooms: 4, totalFloors: 3, year: 2011, parking: 'garage', listedOn: '2026-11-10', description: 'Four bedrooms, garden of 500 m², garage for two cars.' },
  { n: '022', at: [42.633, 23.301], type: 'villa', title: 'Villa with garden, Dragalevtsi', neighborhood: 'Dragalevtsi', price: '690000', area: '320', rooms: 7, bedrooms: 5, totalFloors: 3, year: 2014, parking: 'garage', listedOn: '2026-11-09', description: 'Five bedrooms, pool and garden at the foot of Vitosha.' },
  { n: '023', at: [42.672, 23.354], type: 'office', title: 'Office floor, Iztok', neighborhood: 'Iztok', price: '245000', area: '96', floor: 4, totalFloors: 8, year: 2008, parking: 'parking_space', listedOn: '2026-11-08', description: 'Open-plan office with two parking spaces.' },
  { n: '024', type: 'land', title: 'Building plot, Simeonovo', neighborhood: 'Simeonovo', price: '180000', area: '1200', parking: 'not_stated', listedOn: '2026-11-07', description: 'Regulated residential plot with road access.' },
];

/** How a Sofia listing names a flat's size: by rooms, counting the living room. */
const BG_ROOM_WORDS: Readonly<Record<number, string>> = { 1: 'едностаен', 2: 'двустаен', 3: 'тристаен', 4: 'четиристаен' };

export const SOFIA_DEMO_LISTINGS: readonly Listing[] = ROWS.map((r) => ({
  id: `${DEMO_SOURCE.id}:sofia-${r.n}`,
  source: DEMO_SOURCE,
  externalId: `sofia-${r.n}`,
  title: r.title,
  propertyType: r.type,
  market: 'sofia',
  country: 'BG',
  city: 'Sofia',
  neighborhood: r.neighborhood,
  price: r.price,
  currency: 'EUR',
  areaSqm: r.area,
  rooms: r.rooms,
  roomDescription: r.type === 'apartment' && r.rooms !== undefined ? BG_ROOM_WORDS[r.rooms] : undefined,
  bedrooms: r.bedrooms,
  floor: r.floor,
  totalFloors: r.totalFloors,
  buildingYear: r.year,
  parking: r.parking,
  location: r.at ? { lat: r.at[0], lon: r.at[1], precision: 'approximate' as const } : undefined,
  photos: [],
  description: r.description,
  listedOn: r.listedOn,
  retrievedAt: DEMO_RETRIEVED_AT,
}));
