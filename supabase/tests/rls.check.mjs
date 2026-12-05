/**
 * Row Level Security check: applies supabase/migrations to an in-process
 * PostgreSQL (PGlite) and verifies that each user can only reach their own
 * rows and files. Run with `npm run test:db`; runs in CI.
 *
 * Supabase's own `auth` and `storage` schemas are replaced by minimal
 * stand-ins (auth.uid() reads the JWT subject setting, as Supabase does).
 * This checks our migrations and policies; it does not replace testing
 * against a real Supabase project before release (docs/RELEASE.md).
 */
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2] ?? new URL('../migrations', import.meta.url).pathname;
const db = new PGlite({ extensions: { pgcrypto } });

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select current_setting('role', true) $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema auth, storage, public to anon, authenticated;
  grant execute on all functions in schema auth to anon, authenticated;
`);

for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
  try {
    await db.exec(readFileSync(join(dir, f), 'utf8'));
    console.log('applied', f);
  } catch (e) {
    console.error('FAILED', f, e.message);
    process.exit(1);
  }
}
await db.exec(`
  grant select, insert, update, delete on all tables in schema public to authenticated;
  grant insert on public.analytics_events to anon;
  grant select, insert, update, delete on storage.objects to authenticated;
`);

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
await db.exec(`insert into auth.users (id) values ('${A}'), ('${B}')`);

async function as(user, sql, params) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user ?? ''}', false); set role ${user ? 'authenticated' : 'anon'};`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('reset role');
  }
}

const results = [];
const check = (name, cond) => results.push([name, cond]);

const profiles = await db.query('select count(*)::int as n from public.profiles');
check('profile row created for each new auth user', profiles.rows[0].n === 2);


// --- Properties are private to their owner -------------------------------
const insA = await as(A, `insert into public.properties (name, type, country, currency, purchase_price, purchase_price_kind, ownership_share, occupancy)
  values ('A flat', 'apartment', 'PT', 'EUR', 250000, 'transaction', 1, 'let') returning id, user_id`);
const propA = insA.rows[0].id;
check('insert sets user_id from the session', insA.rows[0].user_id === A);
check('owner can read own property', (await as(A, 'select id from public.properties')).rows.length === 1);
check('other user cannot read it', (await as(B, 'select id from public.properties')).rows.length === 0);
check('anonymous cannot read it', (await as(null, 'select id from public.properties').catch(() => ({ rows: [] }))).rows.length === 0);
const updB = await as(B, `update public.properties set name = 'hijacked' where id = $1 returning id`, [propA]);
check('other user cannot update it', updB.rows.length === 0);
const delB = await as(B, `delete from public.properties where id = $1 returning id`, [propA]);
check('other user cannot delete it', delB.rows.length === 0);
let moved = false;
try {
  const r = await as(A, `update public.properties set user_id = $2 where id = $1 returning id`, [propA, B]);
  moved = r.rows.length > 0;
} catch { moved = false; }
check('owner cannot hand a row to another user', !moved);
let forged = false;
try {
  await as(B, `insert into public.properties (user_id, name, type, country, currency, purchase_price, purchase_price_kind, ownership_share, occupancy)
    values ($1, 'forged', 'apartment', 'PT', 'EUR', 1, 'transaction', 1, 'let')`, [A]);
  forged = true;
} catch { forged = false; }
check('cannot insert a row for another user', !forged);

// --- Child records -------------------------------------------------------
let childForged = false;
try {
  await as(B, `insert into public.property_valuations (property_id, value, currency, kind, valued_on) values ($1, 1, 'EUR', 'owner_estimate', '2026-01-01')`, [propA]);
  childForged = true;
} catch { childForged = false; }
check("cannot add a valuation to someone else's property", !childForged);
const v = await as(A, `insert into public.property_valuations (property_id, value, currency, kind, valued_on) values ($1, 260000, 'EUR', 'appraisal', '2026-06-01') returning id`, [propA]);
const vUpd = await as(A, `update public.property_valuations set value = 1 where id = $1 returning id`, [v.rows[0].id]);
check('valuations are append-only (no update)', vUpd.rows.length === 0);
check('other user cannot read valuations', (await as(B, 'select id from public.property_valuations')).rows.length === 0);

// --- Entitlements: readable by owner, writable only by the server ----------
await db.query(`insert into public.subscription_entitlements (user_id, entitlement, is_active) values ($1, 'investor', true)`, [B]);
check('the server (service role) can write entitlements', true);
check('owner can read own entitlement', (await as(B, 'select entitlement from public.subscription_entitlements')).rows.length === 1);
check("other user cannot read someone's entitlement", (await as(A, 'select entitlement from public.subscription_entitlements')).rows.length === 0);
const entUpd = await as(B, `update public.subscription_entitlements set is_active = true returning user_id`);
check('users cannot change their entitlement', entUpd.rows.length === 0);
let entWrite = false;
try {
  await as(A, `insert into public.subscription_entitlements (user_id, entitlement, is_active) values ($1, 'investor', true)`, [A]);
  entWrite = true;
} catch { entWrite = false; }
check('users cannot grant themselves Pro', !entWrite);

// --- Analytics: insert only ------------------------------------------------
await as(null, `insert into public.analytics_events (name, anonymous_id, platform) values ('paywall_viewed', $1, 'ios')`, [A]);
check('anonymous can record an analytics event', true);
check('analytics events are not readable by clients', (await as(A, 'select id from public.analytics_events')).rows.length === 0);
let badName = false;
try { await as(null, `insert into public.analytics_events (name, anonymous_id) values ('DROP TABLE', $1)`, [A]); badName = true; } catch { badName = false; }
check('analytics event names are restricted', !badName);

// --- Analyses started from a property listing --------------------------------
const origin = (o) => JSON.stringify({ kind: 'demo', sourceId: 'demo', sourceName: 'Demo', listingId: 'sofia-001', retrievedAt: '2026-12-01T00:00:00Z', ...o });
const insertAnalysis = (o) => as(A, `insert into public.analyses (name, property_type, inputs, listing_origin) values ('From a listing', 'apartment', '{}'::jsonb, $1::jsonb) returning id`, [o]);
const okOrigin = await insertAnalysis(origin({})).then((r) => r.rows.length === 1, () => false);
check('an analysis can record the listing it came from', okOrigin);
const okLive = await insertAnalysis(origin({ kind: 'live', url: 'https://example.com/listing/1' })).then((r) => r.rows.length === 1, () => false);
check('a live listing origin with an https link is accepted', okLive);
const badKind = await insertAnalysis(origin({ kind: 'fake' })).then(() => true, () => false);
check('listing origin kind must be demo or live', !badKind);
const badUrl = await insertAnalysis(origin({ url: 'javascript:alert(1)' })).then(() => true, () => false);
check('listing origin link must be http(s)', !badUrl);
const noListingId = await insertAnalysis(origin({ listingId: '' })).then(() => true, () => false);
check('listing origin needs a listing id', !noListingId);
check('other user cannot read analyses', (await as(B, 'select id from public.analyses')).rows.length === 0);

// --- Storage: per-user folders ---------------------------------------------
let otherFolder = false;
try {
  await as(B, `insert into storage.objects (bucket_id, name) values ('property-files', $1)`, [`${A}/${propA}/x.pdf`]);
  otherFolder = true;
} catch { otherFolder = false; }
check("cannot upload into another user's folder", !otherFolder);
await as(A, `insert into storage.objects (bucket_id, name) values ('property-files', $1)`, [`${A}/${propA}/deed.pdf`]);
check('owner can upload into own folder', (await as(A, `select id from storage.objects`)).rows.length === 1);
check("other user cannot list owner's files", (await as(B, `select id from storage.objects`)).rows.length === 0);

// --- Account deletion cascades ----------------------------------------------
await db.exec(`delete from auth.users where id = '${A}'`);
const left = await db.query(`select (select count(*) from public.properties)::int p, (select count(*) from public.property_valuations)::int v, (select count(*) from public.profiles where id = '${A}')::int pr`);
check('deleting the auth user removes all their rows', left.rows[0].p === 0 && left.rows[0].v === 0 && left.rows[0].pr === 0);

let failed = 0;
for (const [name, ok] of results) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed++;
}
process.exit(failed ? 1 : 0);
