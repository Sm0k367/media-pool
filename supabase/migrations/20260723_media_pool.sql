-- Epic OS Media Pool · Supabase schema (idempotent)
-- Project: dzdtuisdmkttxhirxfkp
-- Run once: Dashboard → SQL → New query → Paste → Run
-- Then: Authentication → Providers → Anonymous → Enable

create extension if not exists "pgcrypto";

-- ─── Tables ───────────────────────────────────────────────────────────────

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

create table if not exists public.habitats (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  version int not null default 6,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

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

-- Owner admin audit — never granted to anon/authenticated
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

-- ─── updated_at ───────────────────────────────────────────────────────────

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

-- ─── Helper (SECURITY INVOKER — does not bypass RLS) ─────────────────────

create or replace function public.current_profile_id()
returns uuid
language sql
stable
security invoker
set search_path = public
as $$
  select id from public.profiles
  where auth_user_id = (select auth.uid())
  limit 1;
$$;

revoke all on function public.current_profile_id() from public;
grant execute on function public.current_profile_id() to authenticated;
grant execute on function public.current_profile_id() to service_role;

-- ─── RLS ──────────────────────────────────────────────────────────────────

alter table public.profiles enable row level security;
alter table public.habitats enable row level security;
alter table public.media_items enable row level security;
alter table public.admin_audit enable row level security;

-- Force RLS even for table owner in API contexts
alter table public.profiles force row level security;
alter table public.habitats force row level security;
alter table public.media_items force row level security;
alter table public.admin_audit force row level security;

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_insert_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
drop policy if exists "habitats_select_own" on public.habitats;
drop policy if exists "habitats_insert_own" on public.habitats;
drop policy if exists "habitats_update_own" on public.habitats;
drop policy if exists "habitats_delete_own" on public.habitats;
drop policy if exists "habitats_all_own" on public.habitats;
drop policy if exists "media_select_own" on public.media_items;
drop policy if exists "media_insert_own" on public.media_items;
drop policy if exists "media_update_own" on public.media_items;
drop policy if exists "media_delete_own" on public.media_items;
drop policy if exists "media_all_own" on public.media_items;

-- Profiles: ownership via auth.uid()
create policy "profiles_select_own" on public.profiles
  for select to authenticated
  using ( (select auth.uid()) = auth_user_id );

create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check ( (select auth.uid()) = auth_user_id );

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ( (select auth.uid()) = auth_user_id )
  with check ( (select auth.uid()) = auth_user_id );

-- Habitats (separate policies; UPDATE needs SELECT)
create policy "habitats_select_own" on public.habitats
  for select to authenticated
  using ( profile_id = public.current_profile_id() );

create policy "habitats_insert_own" on public.habitats
  for insert to authenticated
  with check ( profile_id = public.current_profile_id() );

create policy "habitats_update_own" on public.habitats
  for update to authenticated
  using ( profile_id = public.current_profile_id() )
  with check ( profile_id = public.current_profile_id() );

create policy "habitats_delete_own" on public.habitats
  for delete to authenticated
  using ( profile_id = public.current_profile_id() );

-- Media library
create policy "media_select_own" on public.media_items
  for select to authenticated
  using ( profile_id = public.current_profile_id() );

create policy "media_insert_own" on public.media_items
  for insert to authenticated
  with check ( profile_id = public.current_profile_id() );

create policy "media_update_own" on public.media_items
  for update to authenticated
  using ( profile_id = public.current_profile_id() )
  with check ( profile_id = public.current_profile_id() );

create policy "media_delete_own" on public.media_items
  for delete to authenticated
  using ( profile_id = public.current_profile_id() );

-- admin_audit: no policies for authenticated/anon (service_role bypasses RLS)

-- ─── Explicit GRANTs (Data API layer — separate from RLS) ─────────────────

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.habitats to authenticated;
grant select, insert, update, delete on table public.media_items to authenticated;

-- service_role full access (server / owner tools)
grant all on table public.profiles to service_role;
grant all on table public.habitats to service_role;
grant all on table public.media_items to service_role;
grant all on table public.admin_audit to service_role;

-- Lock down audit table from public API roles
revoke all on table public.admin_audit from anon, authenticated;

-- Anon has no direct table access (must sign in anonymously → authenticated role)
revoke all on table public.profiles from anon;
revoke all on table public.habitats from anon;
revoke all on table public.media_items from anon;

-- Reload PostgREST schema cache
notify pgrst, 'reload schema';
