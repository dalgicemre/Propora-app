-- Analyses started from a listing found in the app remember that listing:
-- which source it came from, whether that source was demo data, and a link to
-- the original listing when there is one. Null for analyses entered by hand.
alter table public.analyses
  add column listing_origin jsonb
    check (
      listing_origin is null
      or (
        jsonb_typeof(listing_origin) = 'object'
        and listing_origin ->> 'kind' in ('demo', 'live')
        and coalesce(listing_origin ->> 'sourceId', '') <> ''
        and coalesce(listing_origin ->> 'listingId', '') <> ''
        and (listing_origin ->> 'url' is null or listing_origin ->> 'url' ~* '^https?://')
        and pg_column_size(listing_origin) <= 2048
      )
    );
