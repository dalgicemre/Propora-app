-- PROPORA initial schema
-- Every user-owned table has Row Level Security enabled and only exposes rows
-- whose user_id matches the signed-in user. Money is stored as numeric (exact
-- decimal), never float. Rates are stored as fractions (0.05 = 5%).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profiles (one row per auth user, created automatically on sign-up)
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 120),
  country_of_residence char(2),
  language text not null default 'en' check (language in ('en', 'tr')),
  reporting_currency char(3) not null default 'EUR',
  experience text check (experience in ('none', 'first_purchase', 'some', 'experienced', 'professional')),
  objectives text[] not null default '{}',
  budget text,
  target_countries text[] not null default '{}',
  property_types text[] not null default '{}',
  expected_yield numeric(9, 6),
  horizon text,
  ownership text,
  analytics_consent boolean not null default false,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Properties
-- ---------------------------------------------------------------------------

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  type text not null check (type in ('apartment', 'house', 'villa', 'commercial', 'office', 'retail', 'land', 'other')),
  country char(2) not null,
  city text,
  neighborhood text,
  address text,
  currency char(3) not null,
  purchase_date date,
  purchase_price numeric(20, 4) not null check (purchase_price > 0),
  purchase_price_kind text not null default 'transaction'
    check (purchase_price_kind in ('asking', 'offer', 'agreed', 'transaction')),
  acquisition_costs numeric(20, 4) check (acquisition_costs >= 0),
  ownership_share numeric(7, 6) not null default 1 check (ownership_share > 0 and ownership_share <= 1),
  area_sqm numeric(12, 2) check (area_sqm > 0),
  rooms smallint check (rooms >= 0),
  building_year smallint check (building_year between 1000 and 2200),
  occupancy text not null default 'let' check (occupancy in ('let', 'vacant', 'owner_occupied', 'under_renovation')),
  monthly_rent numeric(20, 4) check (monthly_rent >= 0),
  monthly_operating_expenses numeric(20, 4) check (monthly_operating_expenses >= 0),
  rent_due_day smallint check (rent_due_day between 1 and 31),
  mortgage jsonb,
  agent_contact text,
  notes text check (char_length(notes) <= 10000),
  photo_paths text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index properties_user_id_idx on public.properties (user_id);
create trigger properties_updated_at before update on public.properties
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Valuation history (append-only: valuations are never updated in place)
-- ---------------------------------------------------------------------------

create table public.property_valuations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  property_id uuid not null references public.properties (id) on delete cascade,
  value numeric(20, 4) not null check (value > 0),
  currency char(3) not null,
  kind text not null check (kind in ('appraisal', 'comparable_sales', 'owner_estimate', 'automated_estimate')),
  valued_on date not null,
  source text,
  note text,
  created_at timestamptz not null default now()
);

create index property_valuations_property_idx on public.property_valuations (property_id, valued_on desc);
create index property_valuations_user_idx on public.property_valuations (user_id);

-- ---------------------------------------------------------------------------
-- Rental income and expenses
-- ---------------------------------------------------------------------------

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  property_id uuid not null references public.properties (id) on delete cascade,
  direction text not null check (direction in ('income', 'expense')),
  category text not null,
  amount numeric(20, 4) not null check (amount > 0),
  currency char(3) not null,
  occurred_on date not null,
  note text,
  created_at timestamptz not null default now()
);

create index transactions_property_idx on public.transactions (property_id, occurred_on desc);
create index transactions_user_idx on public.transactions (user_id);

-- ---------------------------------------------------------------------------
-- Documents (files live in the private "property-files" storage bucket)
-- ---------------------------------------------------------------------------

create table public.property_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  property_id uuid not null references public.properties (id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('title_deed', 'contract', 'lease', 'insurance', 'tax', 'invoice', 'photo', 'other')),
  storage_path text not null,
  mime_type text,
  size_bytes bigint check (size_bytes >= 0),
  expires_on date,
  created_at timestamptz not null default now()
);

create index property_documents_property_idx on public.property_documents (property_id);
create index property_documents_user_idx on public.property_documents (user_id);

-- ---------------------------------------------------------------------------
-- Saved analyses / opportunities
-- ---------------------------------------------------------------------------

create table public.analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  property_type text not null,
  country char(2),
  city text,
  neighborhood text,
  address text,
  listing_url text check (listing_url is null or listing_url ~* '^https?://'),
  rooms smallint,
  building_year smallint,
  price_kind text not null default 'asking',
  inputs jsonb not null,
  provenance jsonb not null default '{}'::jsonb,
  status text not null default 'researching'
    check (status in ('researching', 'shortlisted', 'offer_made', 'purchased', 'rejected')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index analyses_user_idx on public.analyses (user_id, updated_at desc);
create trigger analyses_updated_at before update on public.analyses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Reusable cost templates
-- ---------------------------------------------------------------------------

create table public.cost_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  country char(2),
  acquisition jsonb not null default '{}'::jsonb,
  operating_expenses jsonb not null default '{}'::jsonb,
  vacancy_rate numeric(7, 6),
  created_at timestamptz not null default now()
);

create index cost_templates_user_idx on public.cost_templates (user_id);

-- ---------------------------------------------------------------------------
-- Subscription entitlements (written ONLY by the revenuecat-webhook function
-- with the service role; users can read their own row)
-- ---------------------------------------------------------------------------

create table public.subscription_entitlements (
  user_id uuid not null references auth.users (id) on delete cascade,
  entitlement text not null,
  is_active boolean not null default false,
  product_id text,
  store text,
  period_type text,
  expires_at timestamptz,
  environment text,
  updated_at timestamptz not null default now(),
  primary key (user_id, entitlement)
);

create table public.revenuecat_events (
  id text primary key,
  type text not null,
  app_user_id text,
  received_at timestamptz not null default now(),
  payload jsonb not null
);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.properties enable row level security;
alter table public.property_valuations enable row level security;
alter table public.transactions enable row level security;
alter table public.property_documents enable row level security;
alter table public.analyses enable row level security;
alter table public.cost_templates enable row level security;
alter table public.subscription_entitlements enable row level security;
alter table public.revenuecat_events enable row level security; -- no policies: service role only

-- Profiles: a user reads and updates only their own profile.
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Properties, analyses and cost templates: full CRUD on own rows.
create policy "properties: read own" on public.properties
  for select to authenticated using (user_id = (select auth.uid()));
create policy "properties: insert own" on public.properties
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "properties: update own" on public.properties
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "properties: delete own" on public.properties
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "analyses: read own" on public.analyses
  for select to authenticated using (user_id = (select auth.uid()));
create policy "analyses: insert own" on public.analyses
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "analyses: update own" on public.analyses
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "analyses: delete own" on public.analyses
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "cost_templates: read own" on public.cost_templates
  for select to authenticated using (user_id = (select auth.uid()));
create policy "cost_templates: insert own" on public.cost_templates
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "cost_templates: update own" on public.cost_templates
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "cost_templates: delete own" on public.cost_templates
  for delete to authenticated using (user_id = (select auth.uid()));

-- Child records must belong to one of the user's own properties.
create or replace function public.owns_property(p_property_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.properties p
    where p.id = p_property_id and p.user_id = (select auth.uid())
  );
$$;

-- Valuations: read, insert and delete own; no update policy (history is append-only).
create policy "valuations: read own" on public.property_valuations
  for select to authenticated using (user_id = (select auth.uid()));
create policy "valuations: insert own" on public.property_valuations
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.owns_property(property_id));
create policy "valuations: delete own" on public.property_valuations
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "transactions: read own" on public.transactions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "transactions: insert own" on public.transactions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.owns_property(property_id));
create policy "transactions: delete own" on public.transactions
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "documents: read own" on public.property_documents
  for select to authenticated using (user_id = (select auth.uid()));
create policy "documents: insert own" on public.property_documents
  for insert to authenticated
  with check (user_id = (select auth.uid()) and public.owns_property(property_id));
create policy "documents: delete own" on public.property_documents
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "entitlements: read own" on public.subscription_entitlements
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Storage: private bucket, one folder per user ("<user_id>/<property_id>/<file>")
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'property-files',
  'property-files',
  false,
  20971520,
  array['image/jpeg', 'image/png', 'image/heic', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

create policy "property-files: read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'property-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "property-files: upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'property-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "property-files: update own" on storage.objects
  for update to authenticated
  using (bucket_id = 'property-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "property-files: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'property-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
