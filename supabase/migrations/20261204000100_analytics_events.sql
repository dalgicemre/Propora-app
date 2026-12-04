-- First-party, opt-in product analytics (see src/lib/analytics.ts).
-- Clients may only insert. Nobody but the service role can read.
create table public.analytics_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null check (name ~ '^[a-z_]{1,64}$'),
  anonymous_id uuid not null,
  platform text check (platform in ('ios', 'android', 'web')),
  app_version text check (char_length(app_version) <= 32),
  props jsonb not null default '{}'::jsonb check (pg_column_size(props) <= 2048)
);

alter table public.analytics_events enable row level security;

create policy "Anyone can record an analytics event"
  on public.analytics_events for insert
  to anon, authenticated
  with check (true);

create index analytics_events_name_created_idx on public.analytics_events (name, created_at);
