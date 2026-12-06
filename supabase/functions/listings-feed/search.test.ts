/** Several sources for one city: each reported on its own, and old listings never shown as current. */
import { assertEquals } from 'jsr:@std/assert@1';

import { MARKETS } from './markets.ts';
import { clearSearchCache, searchMarket, type SourceAdapter } from './search.ts';
import type { LiveListing, SourceRead } from './types.ts';

const listing = (source: string, id: string): LiveListing => ({
  id: `${source}:${id}`,
  source: { id: source, name: source, kind: 'live' },
  externalId: id,
  url: `https://${source}.example.com/${id}`,
  title: 'Made-up flat',
  market: 'sofia',
  country: 'BG',
  city: 'Sofia',
  parking: 'not_stated',
  photos: [],
  retrievedAt: '2026-12-06T10:00:00.000Z',
});

function adapter(id: string, answer: () => Promise<SourceRead>, cities = ['sofia']): SourceAdapter & { calls: number } {
  const a = {
    calls: 0,
    source: { id, name: `Source ${id}`, kind: 'live' as const },
    covers: (m: { key: string }) => cities.includes(m.key),
    read: () => {
      a.calls++;
      return answer();
    },
  };
  return a;
}

const ok = (source: string, ...ids: string[]) => () => Promise.resolve({ listings: ids.map((i) => listing(source, i)), rentals: [], excluded: {} });
const down = () => Promise.reject(new Error('answered 503'));

let clock = new Date('2026-12-06T10:00:00Z');
const options = { now: () => clock, refreshMs: 15 * 60_000, freshMs: 6 * 3_600_000, timeoutMs: 1000 };

Deno.test('one source down: the other still answers, and each is reported', async () => {
  clearSearchCache();
  clock = new Date('2026-12-06T10:00:00Z');
  const result = await searchMarket(MARKETS.sofia, [adapter('a', ok('a', '1', '2')), adapter('b', down)], options);
  assertEquals(
    result.listings.map((l) => l.id),
    ['a:1', 'a:2'],
  );
  assertEquals(
    result.sources.map((s) => [s.id, s.status, s.count]),
    [
      ['a', 'ok', 2],
      ['b', 'failed', 0],
    ],
  );
  assertEquals(result.sources[0]!.checkedAt, '2026-12-06T10:00:00.000Z');
});

Deno.test('every source answered and nothing is there: a search with no listings, not an outage', async () => {
  clearSearchCache();
  const result = await searchMarket(MARKETS.plovdiv, [adapter('a', ok('a'), ['plovdiv'])], options);
  assertEquals(result.listings, []);
  assertEquals(result.sources.map((s) => s.status), ['ok']);
});

Deno.test('a source is read again only after the refresh interval', async () => {
  clearSearchCache();
  clock = new Date('2026-12-06T10:00:00Z');
  const a = adapter('a', ok('a', '1'));
  await searchMarket(MARKETS.sofia, [a], options);
  clock = new Date('2026-12-06T10:10:00Z');
  await searchMarket(MARKETS.sofia, [a], options);
  assertEquals(a.calls, 1);
  clock = new Date('2026-12-06T10:16:00Z');
  await searchMarket(MARKETS.sofia, [a], options);
  assertEquals(a.calls, 2);
});

Deno.test('after a failed read, the last good read is served within the freshness window, and said to be older', async () => {
  clearSearchCache();
  clock = new Date('2026-12-06T10:00:00Z');
  let up = true;
  const a = adapter('a', () => (up ? ok('a', '1')() : down()));
  await searchMarket(MARKETS.sofia, [a], options);
  up = false;
  clock = new Date('2026-12-06T13:00:00Z');
  const within = await searchMarket(MARKETS.sofia, [a], options);
  assertEquals(within.listings.map((l) => l.id), ['a:1']);
  assertEquals([within.sources[0]!.status, within.sources[0]!.checkedAt], ['stale', '2026-12-06T10:00:00.000Z']);
  // Past the window the old listings are dropped, never shown as current.
  clock = new Date('2026-12-06T16:30:00Z');
  const after = await searchMarket(MARKETS.sofia, [a], options);
  assertEquals(after.listings, []);
  assertEquals(after.sources[0]!.status, 'failed');
});

Deno.test('a source that covers another city is not asked', async () => {
  clearSearchCache();
  const a = adapter('a', ok('a', '1'), ['sofia']);
  const result = await searchMarket(MARKETS.plovdiv, [a], options);
  assertEquals([a.calls, result.sources.length], [0, 0]);
});
