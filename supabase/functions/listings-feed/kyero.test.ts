// Run with: deno test --config supabase/functions/deno.json --allow-read supabase/functions/listings-feed
//
// Uses fixtures/kyero-sample.xml: made-up properties in the Kyero v3 format.
import { assert, assertEquals, assertThrows } from 'jsr:@std/assert@1';

import { FeedFormatError, parseKyeroFeed, type FeedSource } from './kyero.ts';
import { MARKETS } from './markets.ts';

const source: FeedSource = { id: 'feed', name: 'Test Agency', kind: 'live', website: 'https://agency.example.com' };
const retrievedAt = '2026-12-05T09:00:00.000Z';
const xml = await Deno.readTextFile(new URL('./fixtures/kyero-sample.xml', import.meta.url));

Deno.test('every live listing has a link, a price, a currency, the source and the time it was read', () => {
  const feed = parseKyeroFeed(xml, { source, market: MARKETS.sofia, retrievedAt, photosAllowed: false });
  assertEquals(feed.feedVersion, '3');
  assertEquals(feed.listings.map((l) => l.externalId), ['007', 'A-12', 'A-13']);
  for (const l of [...feed.listings, ...feed.rentals]) {
    assert(l.url.startsWith('https://'), l.id);
    assertEquals(l.source, source);
    assertEquals(l.retrievedAt, retrievedAt);
    assert(/^[A-Z]{3}$/.test(l.currency));
    assert(l.id === `feed:${l.externalId}`);
  }
});

Deno.test('a complete listing is mapped field by field', () => {
  const [first] = parseKyeroFeed(xml, { source, market: MARKETS.sofia, retrievedAt, photosAllowed: true }).listings;
  assertEquals(first, {
    id: 'feed:007',
    source,
    externalId: '007',
    url: 'https://agency.example.com/en/property/007',
    title: 'Two-bedroom apartment near Mladost metro',
    propertyType: 'apartment',
    market: 'sofia',
    city: 'Sofia',
    neighborhood: 'Mladost 1',
    currency: 'EUR',
    areaSqm: '78',
    bedrooms: 2,
    retrievedAt,
    country: 'BG',
    price: '128000',
    parking: 'garage',
    location: { lat: 42.656, lon: 23.38, precision: 'approximate' },
    // The http photo is left out.
    photos: [{ uri: 'https://cdn.example.com/007-1.jpg' }],
    description: 'Bright apartment & garage in a 2019 building.',
  });
});

Deno.test('what the feed does not state stays unknown', () => {
  const [, studio, penthouse] = parseKyeroFeed(xml, { source, market: MARKETS.sofia, retrievedAt, photosAllowed: true }).listings;
  // No parking feature: not stated, never assumed.
  assertEquals(studio?.parking, 'not_stated');
  // Coordinates far from Sofia are dropped, so no metro distance is shown.
  assertEquals(studio?.location, undefined);
  assertEquals(studio?.neighborhood, undefined);
  assertEquals(studio?.areaSqm, undefined);
  assertEquals(studio?.bedrooms, 0);
  assertEquals(studio?.price, '119500');
  assertEquals(studio?.currency, 'EUR');
  assertEquals(studio?.title, 'Studio · Sofia');
  assertEquals(penthouse?.parking, 'none');
  assertEquals(penthouse?.bedrooms, undefined);
  // Kyero's <date> is the last update, not when the property was listed.
  assert(!('listedOn' in (penthouse ?? {})));
});

Deno.test('photos are shown only when the agreement allows them', () => {
  const [first] = parseKyeroFeed(xml, { source, market: MARKETS.sofia, retrievedAt, photosAllowed: false }).listings;
  assertEquals(first?.photos, []);
});

Deno.test('monthly rentals become rent evidence, with furnishing only where stated', () => {
  const { rentals } = parseKyeroFeed(xml, { source, market: MARKETS.sofia, retrievedAt, photosAllowed: false });
  assertEquals(
    rentals.map((r) => [r.externalId, r.monthlyRent, r.furnished, r.bedrooms, r.areaSqm, r.neighborhood]),
    [
      ['R-1', '700', true, 1, '62', 'Mladost 1'],
      ['R-2', '650', false, undefined, undefined, undefined],
    ],
  );
});

Deno.test('properties missing a required field are left out and counted', () => {
  const { excluded } = parseKyeroFeed(xml, { source, market: MARKETS.sofia, retrievedAt, photosAllowed: false });
  assertEquals(excluded, {
    no_url: 1,
    no_currency: 1,
    no_price: 1,
    outside_market: 1,
    not_sale_or_monthly_rent: 1,
    duplicate_id: 1,
  });
});

Deno.test('a document that is not a Kyero feed is refused', () => {
  assertThrows(() => parseKyeroFeed('<rss><channel/></rss>', { source, market: MARKETS.sofia, retrievedAt, photosAllowed: false }), FeedFormatError);
  assertEquals(parseKyeroFeed('<root><kyero><feed_version>3</feed_version></kyero></root>', { source, market: MARKETS.sofia, retrievedAt, photosAllowed: false }).listings, []);
});
