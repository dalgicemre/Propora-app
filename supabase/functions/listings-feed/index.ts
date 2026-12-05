/**
 * Live Sofia listings from a licensed agency feed (Kyero XML v3).
 *
 * The feed's address and credentials stay in this function's secrets; the
 * app receives only the mapped listings. The feed is read at most once per
 * refresh interval per server instance, to keep within what the agreement
 * allows.
 *
 * Secrets (set with `npx supabase secrets set`, never in the app):
 *   LISTINGS_FEED_URL          https address of the agency's feed (required)
 *   LISTINGS_FEED_SOURCE_NAME  the agency's name, shown on every listing (required)
 *   LISTINGS_FEED_SOURCE_WEBSITE  the agency's home page (optional)
 *   LISTINGS_FEED_USERNAME / LISTINGS_FEED_PASSWORD  basic auth, if the feed needs it
 *   LISTINGS_FEED_PHOTOS=allowed  only if the agreement allows showing photos
 *   LISTINGS_FEED_REFRESH_SECONDS  how often the feed may be read (default 900)
 *
 * Without LISTINGS_FEED_URL and LISTINGS_FEED_SOURCE_NAME the function
 * answers 503 not_configured. Signed-in users only, so the licensed feed is
 * not open to anyone holding the app's public key.
 */
import { createClient } from 'npm:@supabase/supabase-js@2';

import { FeedFormatError, parseKyeroFeed, type FeedResult, type FeedSource } from './kyero.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const MAX_FEED_BYTES = 25 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15_000;

interface Config {
  readonly url: string;
  readonly source: FeedSource;
  readonly authorization?: string;
  readonly photosAllowed: boolean;
  readonly refreshMs: number;
}

function config(): Config | undefined {
  const url = Deno.env.get('LISTINGS_FEED_URL');
  const name = Deno.env.get('LISTINGS_FEED_SOURCE_NAME')?.trim();
  if (!url || !/^https:\/\//i.test(url) || !name) return undefined;
  const website = Deno.env.get('LISTINGS_FEED_SOURCE_WEBSITE');
  const user = Deno.env.get('LISTINGS_FEED_USERNAME');
  const password = Deno.env.get('LISTINGS_FEED_PASSWORD');
  const refresh = Number(Deno.env.get('LISTINGS_FEED_REFRESH_SECONDS') ?? '900');
  return {
    url,
    source: { id: 'feed', name, kind: 'live', ...(website && /^https:\/\//i.test(website) ? { website } : {}) },
    ...(user && password ? { authorization: `Basic ${btoa(`${user}:${password}`)}` } : {}),
    photosAllowed: Deno.env.get('LISTINGS_FEED_PHOTOS') === 'allowed',
    refreshMs: Math.max(60, Number.isFinite(refresh) ? refresh : 900) * 1000,
  };
}

let cache: { readonly at: number; readonly result: FeedResult & { readonly retrievedAt: string } } | undefined;

async function readFeed(cfg: Config) {
  if (cache && Date.now() - cache.at < cfg.refreshMs) return cache.result;
  const response = await fetch(cfg.url, {
    headers: { Accept: 'application/xml, text/xml', ...(cfg.authorization ? { Authorization: cfg.authorization } : {}) },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`feed answered ${response.status}`);
  const length = Number(response.headers.get('content-length') ?? '0');
  if (length > MAX_FEED_BYTES) throw new Error('feed too large');
  const xml = await response.text();
  if (xml.length > MAX_FEED_BYTES) throw new Error('feed too large');
  const retrievedAt = new Date().toISOString();
  const result = { ...parseKyeroFeed(xml, { source: cfg.source, retrievedAt, photosAllowed: cfg.photosAllowed }), retrievedAt };
  cache = { at: Date.now(), result };
  return result;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const auth = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });
  const { data, error } = token ? await auth.auth.getUser(token) : { data: { user: null }, error: null };
  if (error || !data.user) return json(401, { error: 'signed_out' });

  let market: unknown;
  try {
    market = ((await req.json()) as { market?: unknown }).market;
  } catch {
    return json(400, { error: 'invalid_request' });
  }
  if (market !== 'sofia') return json(400, { error: 'unsupported_market' });

  const cfg = config();
  if (!cfg) return json(503, { error: 'not_configured' });

  try {
    const feed = await readFeed(cfg);
    return json(200, {
      source: cfg.source,
      retrievedAt: feed.retrievedAt,
      listings: feed.listings,
      rentals: feed.rentals,
      excluded: feed.excluded,
    });
  } catch (e) {
    console.error('listings-feed: could not read the feed', e instanceof FeedFormatError ? 'format' : 'fetch', e instanceof Error ? e.message : '');
    return json(502, { error: e instanceof FeedFormatError ? 'invalid_feed' : 'feed_unavailable' });
  }
});
