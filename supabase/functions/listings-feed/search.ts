/**
 * One city, every source that covers it. Each source is read on its own:
 * one that fails is reported as failed and the others still answer, so the
 * app can tell "nothing matches" (every source answered) from "a source is
 * down" (partial coverage) and from "no source answered".
 *
 * A source is read again at most once per refresh interval. When a read
 * fails, the listings of its last successful read are still served if that
 * read is within the freshness window, and the report says so; older ones
 * are dropped, never shown as current.
 */
import type { Market } from './markets.ts';
import type { LiveListing, LiveRental, LiveSource, SourceRead } from './types.ts';

export interface SourceAdapter {
  readonly source: LiveSource;
  covers(market: Market): boolean;
  read(market: Market): Promise<SourceRead>;
}

/**
 * - `ok`: read now or within the refresh interval.
 * - `stale`: the last read failed; listings from the last successful read, within the freshness window, are shown.
 * - `failed`: nothing usable: the read failed and there is no recent successful one.
 */
export type SourceStatus = 'ok' | 'stale' | 'failed';

export interface SourceReport {
  readonly id: string;
  readonly name: string;
  readonly website?: string;
  readonly status: SourceStatus;
  /** When the source last answered successfully for this city. */
  readonly checkedAt?: string;
  /** Listings it returned for the city (before the app's filters). */
  readonly count: number;
  readonly excluded?: Readonly<Record<string, number>>;
}

export interface MarketSearch {
  readonly sources: readonly SourceReport[];
  readonly listings: readonly LiveListing[];
  readonly rentals: readonly LiveRental[];
}

export interface SearchOptions {
  readonly now: () => Date;
  /** A source is read again only after this long. */
  readonly refreshMs: number;
  /** After a failed read, a successful read this recent is still served. */
  readonly freshMs: number;
  /** A read that takes longer counts as failed. */
  readonly timeoutMs: number;
}

interface Kept {
  readonly at: number;
  readonly read: SourceRead;
}

const kept = new Map<string, Kept>();
const running = new Map<string, Promise<SourceRead>>();

export function clearSearchCache(): void {
  kept.clear();
  running.clear();
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

async function readOne(adapter: SourceAdapter, market: Market, options: SearchOptions): Promise<{ report: SourceReport; read?: SourceRead }> {
  const key = `${adapter.source.id}:${market.key}`;
  const base = { id: adapter.source.id, name: adapter.source.name, ...(adapter.source.website ? { website: adapter.source.website } : {}) };
  const last = kept.get(key);
  const now = options.now().getTime();
  const reportOf = (status: SourceStatus, k: Kept): SourceReport => ({
    ...base,
    status,
    checkedAt: new Date(k.at).toISOString(),
    count: k.read.listings.length,
    excluded: k.read.excluded,
  });

  if (last && now - last.at < options.refreshMs) return { report: reportOf('ok', last), read: last.read };

  let pending = running.get(key);
  if (!pending) {
    pending = withTimeout(adapter.read(market), options.timeoutMs);
    running.set(key, pending);
    pending.then(
      () => running.delete(key),
      () => running.delete(key),
    );
  }
  try {
    const read = await pending;
    const k = { at: options.now().getTime(), read };
    kept.set(key, k);
    return { report: reportOf('ok', k), read };
  } catch (e) {
    console.error(`listings-feed: ${adapter.source.id} (${market.key}) did not answer`, e instanceof Error ? e.message : '');
    if (last && now - last.at < options.freshMs) return { report: reportOf('stale', last), read: last.read };
    return { report: { ...base, status: 'failed', ...(last ? { checkedAt: new Date(last.at).toISOString() } : {}), count: 0 } };
  }
}

export async function searchMarket(market: Market, adapters: readonly SourceAdapter[], options: SearchOptions): Promise<MarketSearch> {
  const results = await Promise.all(adapters.filter((a) => a.covers(market)).map((a) => readOne(a, market, options)));
  return {
    sources: results.map((r) => r.report),
    listings: results.flatMap((r) => r.read?.listings ?? []),
    rentals: results.flatMap((r) => r.read?.rentals ?? []),
  };
}
