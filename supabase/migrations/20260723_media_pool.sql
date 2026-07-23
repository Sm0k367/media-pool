-- Epic OS Media Pool · Supabase schema
-- Paste into: Dashboard → SQL → New query → Run
-- Project: dzdtuisdmkttxhirxfkp

create extension if not exists "pgcrypto";

-- Profiles: one per auth user (anonymous or email)
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  device_id text unique,
  display_name text not null default 'Creator',
  auth_user_id uuid unique references auth.users (id) on delete cascade,
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_auth_user_id_idx on public.profiles (auth_user_id);
create index if not exists profiles_device_id_idx on public.profiles (device_id);

-- Studio habitat snapshot (brand kit + prefs). Media stored separately.
create table if not exists public.habitats (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  version int not null default 6,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Permanent media library
create table if not exists public.media_items (
  id text primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  generation_id text,
  kind text not null,
  modality text not null,
  title text not null default '',
  prompt text not null default '',
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists media_items_profile_id_idx on public.media_items (profile_id);
create index if not exists media_items_created_at_idx on public.media_items (created_at desc);
create index if not exists media_items_generation_id_idx on public.media_items (generation_id);

-- Owner admin audit (service role / owner only — no public policies)
create table if not exists public.admin_audit (
  id uuid primary key default gen_random_uuid(),
  action text not null,
  ok boolean not null default false,
  ip text,
  user_agent text,
  detail jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_created_at_idx on public.admin_audit (created_at desc);

-- updated_at helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists habitats_updated_at on public.habitats;
create trigger habitats_updated_at
  before update on public.habitats
  for each row execute function public.set_updated_at();

drop trigger if exists media_items_updated_at on public.media_items;
create trigger media_items_updated_at
  before update on public.media_items
  for each row execute function public.set_updated_at();

-- Helper: current user's profile id
create or replace function public.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.profiles where auth_user_id = auth.uid() limit 1;
$$;

alter table public.profiles enable row level security;
alter table public.habitats enable row level security;
alter table public.media_items enable row level security;
alter table public.admin_audit enable row level security;

-- Drop old policies if re-run
drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "habitats_all_own" on public.habitats;
drop policy if exists "media_all_own" on public.media_items;

-- Profiles: user only sees/edits own row
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using (auth_user_id = auth.uid());

create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check (auth_user_id = auth.uid());

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (auth_user_id = auth.uid())
  with check (auth_user_id = auth.uid());

-- Habitats
create policy "habitats_all_own" on public.habitats
  for all to authenticated
  using (profile_id = public.current_profile_id())
  with check (profile_id = public.current_profile_id());

-- Media library
create policy "media_all_own" on public.media_items
  for all to authenticated
  using (profile_id = public.current_profile_id())
  with check (profile_id = public.current_profile_id());

-- admin_audit: no policies for authenticated/anon (owner uses service role only)
-- Enable anonymous sign-ins in Authentication → Providers → Anonymous
