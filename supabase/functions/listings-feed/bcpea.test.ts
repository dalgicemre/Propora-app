/**
 * The bailiffs' register, read from made-up pages in the register's markup
 * (fixtures/bcpea-*.html): every person, address and notice in them is invented.
 */
import { assert, assertEquals, assertRejects } from 'jsr:@std/assert@1';

import { clearNoticeCache, districtOf, noticeToListing, parseListPage, parseNoticePage, parkingSoldWith, priceOf, readBcpea } from './bcpea.ts';
import { MARKETS } from './markets.ts';

const dir = new URL('./fixtures/', import.meta.url);
const listHtml = await Deno.readTextFile(new URL('bcpea-list.html', dir));
const noticeHtml = await Deno.readTextFile(new URL('bcpea-notice.html', dir));
const NOW = new Date('2026-12-06T12:00:00Z');
const at = NOW.toISOString();

Deno.test('the search page gives each notice once, with its town, and the total', () => {
  const { total, notices } = parseListPage(listHtml);
  assertEquals(total, 3);
  assertEquals(
    notices.map((n) => [n.id, n.town]),
    [
      ['900001', 'гр. София'],
      ['900002', 'с. Примерово'],
      ['900003', 'гр. София'],
    ],
  );
});

Deno.test('a notice page gives the facts, the starting price and the bidding dates', () => {
  const n = parseNoticePage(noticeHtml, '900010')!;
  assertEquals(n.title, 'Тристаен апартамент');
  assertEquals(n.price, { amount: '142500.00', currency: 'EUR' });
  assertEquals([n.town, n.district, n.areaSqm, n.floor], ['гр. София', 'Младост', '86.40', 4]);
  assertEquals([n.publishedOn, n.biddingFrom, n.biddingTo, n.opensAt], ['2026-12-02', '2026-12-05', '2027-01-05', '06.01.2027 10:00']);
  assertEquals(n.hasPhotos, true);
  assertEquals(n.parking, 'garage');
});

Deno.test('a page that is not a notice (the register shows its search instead) is no notice', () => {
  assertEquals(parseNoticePage(listHtml, '900001'), undefined);
});

Deno.test('the listing keeps no address, no owner, no bailiff and no notice text, and says its photos are at the source', () => {
  const result = noticeToListing(parseNoticePage(noticeHtml, '900010')!, MARKETS.sofia, at, NOW);
  assert('listing' in result);
  const l = result.listing;
  assertEquals(l.url, 'https://sales.bcpea.org/properties/900010');
  assertEquals([l.city, l.country, l.neighborhood, l.market], ['Sofia', 'BG', 'Младост', 'sofia']);
  assertEquals([l.price, l.currency, l.areaSqm, l.floor], ['142500.00', 'EUR', '86.40', 4]);
  assertEquals(l.photos, []);
  assertEquals(l.withheld, ['photos']);
  assertEquals(l.sale, { kind: 'public_auction', biddingFrom: '2026-12-05', biddingTo: '2027-01-05', opensAt: '06.01.2027 10:00' });
  assertEquals(l.retrievedAt, at);
  const all = JSON.stringify(l);
  for (const personal of ['Примеров', 'Тестов', 'бл. 1', 'ап. 10', 'Примерен', '02 000']) assert(!all.includes(personal), personal);
  assertEquals(l.description, undefined);
});

Deno.test('the room count follows the Bulgarian convention: a three-room flat has two bedrooms', () => {
  const base = parseNoticePage(noticeHtml, '900010')!;
  const rooms = (title: string) => {
    const r = noticeToListing({ ...base, title }, MARKETS.sofia, at, NOW);
    return 'listing' in r ? [r.listing.rooms, r.listing.bedrooms] : r.excluded;
  };
  assertEquals(rooms('Едностаен апартамент'), [1, 0]);
  assertEquals(rooms('Двустаен апартамент'), [2, 1]);
  assertEquals(rooms('Тристаен апартамент'), [3, 2]);
  // Four rooms or more: the exact number is not stated where it is read, so it stays unknown.
  assertEquals(rooms('Многостаен апартамент'), [undefined, undefined]);
  assertEquals(rooms('Мезонет'), [undefined, undefined]);
  assertEquals(rooms('Магазин'), 'not_a_flat');
});

Deno.test('a closed sale, another town or a notice without a price is left out', () => {
  const base = parseNoticePage(noticeHtml, '900010')!;
  const why = (n: typeof base, market = MARKETS.sofia) => {
    const r = noticeToListing(n, market, at, NOW);
    return 'excluded' in r ? r.excluded : 'shown';
  };
  assertEquals(why({ ...base, biddingTo: '2026-12-05' }), 'sale_closed');
  // The last day of bidding is still open.
  assertEquals(why({ ...base, biddingTo: '2026-12-06' }), 'shown');
  assertEquals(why(base, MARKETS.plovdiv), 'outside_market');
  assertEquals(why({ ...base, town: 'с. Примерово' }), 'outside_market');
  const { price: _price, ...unpriced } = base;
  assertEquals(why(unpriced), 'no_price');
});

Deno.test('only the district is kept when the register writes the whole address in its place', () => {
  assertEquals(districtOf('Младост'), 'Младост');
  assertEquals(districtOf('южен'), 'Южен');
  assertEquals(districtOf('„Витоша“'), 'Витоша');
  assertEquals(districtOf('Искър, ж.к. Примерен, бл. 14'), 'Искър');
  assertEquals(districtOf('гр. Пловдив, район Западен, кв. „Примерен“, ул. „Примерна“ № 13, ет. 3 - 4, ап. 3-4'), 'Западен');
  assertEquals(districtOf('ул. „Примерна“ № 13'), undefined);
  assertEquals(districtOf('ул. „Примерна“'), undefined);
  assertEquals(districtOf('Център, бул. Примерен'), 'Център');
  assertEquals(districtOf(''), undefined);
});

Deno.test('a price stated in leva stays in leva', () => {
  assertEquals(priceOf('41000.00 лв.'), { amount: '41000.00', currency: 'BGN' });
  assertEquals(priceOf('290&nbsp;160.00&nbsp;EUR'), { amount: '290160.00', currency: 'EUR' });
  assertEquals(priceOf('по договаряне'), undefined);
});

Deno.test('parking counts only when it is sold with the flat', () => {
  assertEquals(parkingSoldWith('апартамент, ведно с паркомясто № 4 в двора'), 'parking_space');
  assertEquals(parkingSoldWith('апартамент, ведно с избено помещение и гараж № 2'), 'garage');
  assertEquals(parkingSoldWith('в сградата има подземен гараж'), 'not_stated');
  assertEquals(parkingSoldWith('апартамент на 4 етаж'), 'not_stated');
});

/** A register made of the fixtures: the search lists 900001–900003; 900001 is the notice above, 900003 was taken down. */
function register(options: { searchFails?: boolean } = {}) {
  const read: string[] = [];
  const fetchText = (url: string) => {
    read.push(url);
    if (url.includes('/properties?')) {
      if (options.searchFails) return Promise.reject(new Error('answered 503'));
      return Promise.resolve(url.includes('type=2&') ? listHtml : '<p>0 от 0 до <b>0</b> резултата</p>');
    }
    if (url.endsWith('/900001')) return Promise.resolve(noticeHtml.replaceAll('900010', '900001'));
    return Promise.resolve(undefined);
  };
  return { read, fetchText };
}

Deno.test('a search checks each notice of the city on its own page and keeps only those still there', async () => {
  clearNoticeCache();
  const { read, fetchText } = register();
  const result = await readBcpea(MARKETS.sofia, fetchText, () => NOW);
  assertEquals(
    result.listings.map((l) => l.id),
    ['bcpea:900001'],
  );
  // 900002 is in a village, so its page is never read; 900003 is listed but its page is gone.
  assert(!read.some((u) => u.endsWith('/900002')));
  assertEquals(result.excluded, { removed_at_source: 1 });
  // Six flat types, one search page each.
  assertEquals(read.filter((u) => u.includes('/properties?')).length, 6);
});

Deno.test('a register that does not answer its search fails the source, so the app can say so', async () => {
  clearNoticeCache();
  await assertRejects(() => readBcpea(MARKETS.plovdiv, register({ searchFails: true }).fetchText, () => NOW));
});
