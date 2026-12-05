/**
 * DEMO RENTAL LISTINGS: made up for testing rent estimates. They are not real
 * flats for rent, have no original listing to link to, and their rents are
 * not market data. Every screen that uses them says so.
 *
 * Each row is an ASKING rent (what a landlord advertises), not a rent a
 * tenant agreed to pay. Evidence is deliberately uneven, so the app's
 * "not enough evidence" path can be tried:
 * - three or more comparables: Hladilnika, Mladost 1, Studentski grad and
 *   Dianabad (one bedroom); Druzhba 1, Ovcha kupel and Lyulin 5 (two bedrooms);
 * - fewer than three: Banishora (two bedrooms, one rental), Poligona (one
 *   bedroom, two rentals), Manastirski livadi (two bedrooms, two rentals);
 * - none: Nadezhda 2, Geo Milev, Oborishte, Mladost 4.
 */
import type { RentalListing } from '../types';
import { DEMO_RETRIEVED_AT, DEMO_SOURCE } from './sofia';

interface Row {
  n: string;
  neighborhood: string;
  bedrooms: number;
  area: string;
  rent: string;
  furnished: boolean;
  listedOn: string;
}

const ROWS: readonly Row[] = [
  { n: 'r01', neighborhood: 'Hladilnika', bedrooms: 1, area: '55', rent: '650', furnished: true, listedOn: '2026-11-20' },
  { n: 'r02', neighborhood: 'Hladilnika', bedrooms: 1, area: '60', rent: '700', furnished: true, listedOn: '2026-11-24' },
  { n: 'r03', neighborhood: 'Hladilnika', bedrooms: 1, area: '63', rent: '720', furnished: true, listedOn: '2026-11-18' },
  { n: 'r04', neighborhood: 'Hladilnika', bedrooms: 1, area: '66', rent: '780', furnished: true, listedOn: '2026-11-27' },

  { n: 'r05', neighborhood: 'Mladost 1', bedrooms: 1, area: '58', rent: '600', furnished: true, listedOn: '2026-11-21' },
  { n: 'r06', neighborhood: 'Mladost 1', bedrooms: 1, area: '62', rent: '620', furnished: false, listedOn: '2026-11-25' },
  { n: 'r07', neighborhood: 'Mladost 1', bedrooms: 1, area: '65', rent: '660', furnished: true, listedOn: '2026-11-29' },

  { n: 'r08', neighborhood: 'Studentski grad', bedrooms: 1, area: '50', rent: '520', furnished: true, listedOn: '2026-11-15' },
  { n: 'r09', neighborhood: 'Studentski grad', bedrooms: 1, area: '55', rent: '560', furnished: true, listedOn: '2026-11-22' },
  { n: 'r10', neighborhood: 'Studentski grad', bedrooms: 1, area: '58', rent: '580', furnished: true, listedOn: '2026-11-26' },
  { n: 'r11', neighborhood: 'Studentski grad', bedrooms: 1, area: '60', rent: '600', furnished: false, listedOn: '2026-11-28' },

  { n: 'r12', neighborhood: 'Dianabad', bedrooms: 1, area: '52', rent: '600', furnished: true, listedOn: '2026-11-19' },
  { n: 'r13', neighborhood: 'Dianabad', bedrooms: 1, area: '56', rent: '640', furnished: true, listedOn: '2026-11-23' },
  { n: 'r14', neighborhood: 'Dianabad', bedrooms: 1, area: '60', rent: '680', furnished: false, listedOn: '2026-11-30' },

  { n: 'r15', neighborhood: 'Druzhba 1', bedrooms: 2, area: '75', rent: '680', furnished: true, listedOn: '2026-11-17' },
  { n: 'r16', neighborhood: 'Druzhba 1', bedrooms: 2, area: '80', rent: '700', furnished: false, listedOn: '2026-11-24' },
  { n: 'r17', neighborhood: 'Druzhba 1', bedrooms: 2, area: '85', rent: '750', furnished: true, listedOn: '2026-11-28' },

  { n: 'r18', neighborhood: 'Ovcha kupel', bedrooms: 2, area: '72', rent: '650', furnished: true, listedOn: '2026-11-16' },
  { n: 'r19', neighborhood: 'Ovcha kupel', bedrooms: 2, area: '78', rent: '690', furnished: true, listedOn: '2026-11-21' },
  { n: 'r20', neighborhood: 'Ovcha kupel', bedrooms: 2, area: '82', rent: '720', furnished: false, listedOn: '2026-11-27' },

  { n: 'r21', neighborhood: 'Lyulin 5', bedrooms: 2, area: '62', rent: '520', furnished: true, listedOn: '2026-11-14' },
  { n: 'r22', neighborhood: 'Lyulin 5', bedrooms: 2, area: '66', rent: '540', furnished: false, listedOn: '2026-11-20' },
  { n: 'r23', neighborhood: 'Lyulin 5', bedrooms: 2, area: '70', rent: '580', furnished: true, listedOn: '2026-11-26' },

  { n: 'r24', neighborhood: 'Banishora', bedrooms: 2, area: '76', rent: '700', furnished: true, listedOn: '2026-11-22' },

  { n: 'r25', neighborhood: 'Poligona', bedrooms: 1, area: '60', rent: '630', furnished: true, listedOn: '2026-11-18' },
  { n: 'r26', neighborhood: 'Poligona', bedrooms: 1, area: '64', rent: '650', furnished: false, listedOn: '2026-11-25' },

  { n: 'r27', neighborhood: 'Manastirski livadi', bedrooms: 2, area: '85', rent: '800', furnished: true, listedOn: '2026-11-19' },
  { n: 'r28', neighborhood: 'Manastirski livadi', bedrooms: 2, area: '90', rent: '850', furnished: true, listedOn: '2026-11-29' },
];

const BG_ROOM_WORDS: Readonly<Record<number, string>> = { 0: 'едностаен', 1: 'двустаен', 2: 'тристаен', 3: 'четиристаен' };

export const SOFIA_DEMO_RENTALS: readonly RentalListing[] = ROWS.map((r) => ({
  id: `${DEMO_SOURCE.id}:sofia-${r.n}`,
  source: DEMO_SOURCE,
  externalId: `sofia-${r.n}`,
  title: `${r.bedrooms === 1 ? 'One' : 'Two'}-bedroom flat for rent, ${r.neighborhood}`,
  propertyType: 'apartment',
  market: 'sofia',
  city: 'Sofia',
  neighborhood: r.neighborhood,
  monthlyRent: r.rent,
  currency: 'EUR',
  areaSqm: r.area,
  bedrooms: r.bedrooms,
  roomDescription: BG_ROOM_WORDS[r.bedrooms],
  furnished: r.furnished,
  listedOn: r.listedOn,
  retrievedAt: DEMO_RETRIEVED_AT,
}));
