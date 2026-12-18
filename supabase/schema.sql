-- ============================================================================
-- দৈনিক ফটিকছড়ি প্রবাহ (Dainik Fatickchari Probaho) — Supabase Schema & RLS
-- ============================================================================
-- Run this SQL in your Supabase Dashboard -> SQL Editor.
-- IMPORTANT SECURITY STEPS:
--   1. Go to Authentication -> Providers -> Email (or User Signups) and
--      TURN OFF "Allow new users to sign up", then manually create the single
--      editor account under Authentication -> Users.
--   2. After logging in once to Admin Panel -> Settings -> নিরাপত্তা কেন্দ্র,
--      click "অ্যাডমিন অ্যাকাউন্ট লক করুন" (or insert your email into public.admin_users)
--      so no other account can ever access Admin data or Storage.
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. Articles Table
create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) > 0),
  body text not null check (char_length(trim(body)) > 0),
  category text not null default 'ফটিকছড়ি',
  tags text not null default '',
  image_url text,
  video_url text not null default '',
  status text not null default 'draft' check (status in ('draft', 'published')),
  views bigint not null default 0,
  readers bigint not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.articles add column if not exists views bigint not null default 0;
alter table public.articles add column if not exists readers bigint not null default 0;
alter table public.articles add column if not exists tags text not null default '';
alter table public.articles add column if not exists video_url text not null default '';

create index if not exists articles_created_at_idx on public.articles (created_at desc);
create index if not exists articles_status_idx on public.articles (status);
create index if not exists articles_views_idx on public.articles (views desc);

-- Atomic view-count increment RPC (callable safely from article client component)
create or replace function public.inc_views(aid uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.articles
  set views = coalesce(views, 0) + 1
  where id = aid and status = 'published';
$$;

grant execute on function public.inc_views(uuid) to anon, authenticated;

-- Daily site analytics table (Asia/Dhaka date)
create table if not exists public.site_daily_stats (
  day date primary key,
  views bigint not null default 0,
  readers bigint not null default 0,
  updated_at timestamptz not null default now()
);

-- Atomic article read & unique reader tracking RPC
create or replace function public.record_article_read(
  aid uuid,
  is_unique_article boolean default true,
  is_unique_site boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  dhaka_day date := (now() at time zone 'Asia/Dhaka')::date;
begin
  update public.articles
  set
    views = coalesce(views, 0) + 1,
    readers = coalesce(readers, 0) + (case when is_unique_article then 1 else 0 end)
  where id = aid and status = 'published';

  if found then
    insert into public.site_daily_stats (day, views, readers)
    values (dhaka_day, 1, case when is_unique_site then 1 else 0 end)
    on conflict (day) do update
    set
      views = public.site_daily_stats.views + 1,
      readers = public.site_daily_stats.readers + (case when is_unique_site then 1 else 0 end),
      updated_at = now();
  end if;
end;
$$;

grant execute on function public.record_article_read(uuid, boolean, boolean) to anon, authenticated;

-- Atomic page visit tracking RPC (homepage, category, epaper)
create or replace function public.record_site_visit(
  is_unique_site boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  dhaka_day date := (now() at time zone 'Asia/Dhaka')::date;
begin
  insert into public.site_daily_stats (day, views, readers)
  values (dhaka_day, 1, case when is_unique_site then 1 else 0 end)
  on conflict (day) do update
  set
    views = public.site_daily_stats.views + 1,
    readers = public.site_daily_stats.readers + (case when is_unique_site then 1 else 0 end),
    updated_at = now();
end;
$$;

grant execute on function public.record_site_visit(boolean) to anon, authenticated;

-- 2. Ads Table (slots: top, mid, mid2, article, side, side2)
create table if not exists public.ads (
  slot text primary key check (slot in ('top', 'mid', 'mid2', 'article', 'side', 'side2')),
  active boolean not null default false,
  image_url text,
  title text not null default '',
  subtitle text not null default '',
  cta_text text not null default '',
  width integer,
  height integer,
  link text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.ads drop constraint if exists ads_slot_check;
alter table public.ads add constraint ads_slot_check check (slot in ('top', 'mid', 'mid2', 'article', 'side', 'side2'));
alter table public.ads add column if not exists title text not null default '';
alter table public.ads add column if not exists subtitle text not null default '';
alter table public.ads add column if not exists cta_text text not null default '';

-- Seed default ad slots
insert into public.ads (slot, active, width, height, link)
values
  ('top', false, 728, 90, ''),
  ('mid', false, 728, 90, ''),
  ('mid2', false, 728, 90, ''),
  ('article', false, 336, 280, ''),
  ('side', false, 300, 250, ''),
  ('side2', false, 300, 250, '')
on conflict (slot) do nothing;

-- 3. Settings Table (single configuration row id = 'default')
create table if not exists public.settings (
  id text primary key default 'default',
  ticker text not null default '',
  trending text not null default '',
  categories text not null default '',
  about text not null default '',
  editor text not null default '',
  address text not null default '',
  email text not null default '',
  phone text not null default '',
  whatsapp text not null default '',
  facebook text not null default '',
  ga_measurement_id text not null default '',
  ga_property_id text not null default '',
  site_url text not null default '',
  google_site_verification text not null default '',
  emergency_services text not null default '[]',
  ad_network_config text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.settings add column if not exists trending text not null default '';
alter table public.settings add column if not exists categories text not null default '';
alter table public.settings add column if not exists whatsapp text not null default '';
alter table public.settings add column if not exists ga_measurement_id text not null default '';
alter table public.settings add column if not exists ga_property_id text not null default '';
alter table public.settings add column if not exists site_url text not null default '';
alter table public.settings add column if not exists google_site_verification text not null default '';
alter table public.settings add column if not exists emergency_services text not null default '[]';
alter table public.settings add column if not exists ad_network_config text not null default '';

insert into public.settings (
  id, ticker, trending, categories, about, editor, address, email, phone, whatsapp, facebook, ga_measurement_id, ga_property_id, site_url, google_site_verification, emergency_services, ad_network_config
)
values ('default', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '[]', '')
on conflict (id) do nothing;

-- Automatically keep updated_at fresh
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists articles_set_updated_at on public.articles;
create trigger articles_set_updated_at
before update on public.articles
for each row execute function public.set_updated_at();

drop trigger if exists ads_set_updated_at on public.ads;
create trigger ads_set_updated_at
before update on public.ads
for each row execute function public.set_updated_at();

drop trigger if exists settings_set_updated_at on public.settings;
create trigger settings_set_updated_at
before update on public.settings
for each row execute function public.set_updated_at();

-- ============================================================================
-- Admin Allowlist & Row Level Security (RLS)
-- Only the verified editor email(s) listed in public.admin_users can write or
-- read private drafts/analytics. Until admin_users is populated, the first
-- verified editor can lock their email atomically via claim_initial_admin().
-- ============================================================================

create table if not exists public.admin_users (
  email text primary key,
  role text not null default 'admin' check (role in ('admin')),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

drop policy if exists "Admins can view own admin record" on public.admin_users;
create policy "Admins can view own admin record"
  on public.admin_users for select
  to authenticated
  using (lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

create or replace function public.is_admin_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.role() = 'authenticated'
    and (
      not exists (select 1 from public.admin_users)
      or exists (
        select 1
        from public.admin_users au
        where lower(au.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      )
    );
$$;

grant execute on function public.is_admin_user() to anon, authenticated;

create or replace function public.claim_initial_admin()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
begin
  if auth.role() <> 'authenticated' or caller_email = '' then
    raise exception 'Authentication required';
  end if;

  lock table public.admin_users in share row exclusive mode;

  if exists (select 1 from public.admin_users) then
    if exists (select 1 from public.admin_users where lower(email) = caller_email) then
      return caller_email;
    end if;
    raise exception 'Admin allowlist is already locked to another account';
  end if;

  insert into public.admin_users (email, role)
  values (caller_email, 'admin');

  return caller_email;
end;
$$;

grant execute on function public.claim_initial_admin() to authenticated;

alter table public.articles enable row level security;
alter table public.ads enable row level security;
alter table public.settings enable row level security;
alter table public.site_daily_stats enable row level security;

drop policy if exists "Authenticated editor can read daily stats" on public.site_daily_stats;
create policy "Authenticated editor can read daily stats"
  on public.site_daily_stats for select
  to authenticated
  using (public.is_admin_user());

-- Articles policies
drop policy if exists "Public can read published articles" on public.articles;
create policy "Public can read published articles"
  on public.articles for select
  using (status = 'published' or public.is_admin_user());

drop policy if exists "Authenticated editor can insert articles" on public.articles;
create policy "Authenticated editor can insert articles"
  on public.articles for insert
  to authenticated
  with check (public.is_admin_user());

drop policy if exists "Authenticated editor can update articles" on public.articles;
create policy "Authenticated editor can update articles"
  on public.articles for update
  to authenticated
  using (public.is_admin_user())
  with check (public.is_admin_user());

drop policy if exists "Authenticated editor can delete articles" on public.articles;
create policy "Authenticated editor can delete articles"
  on public.articles for delete
  to authenticated
  using (public.is_admin_user());

-- Ads policies
drop policy if exists "Public can read active ads" on public.ads;
create policy "Public can read active ads"
  on public.ads for select
  using (active = true or public.is_admin_user());

drop policy if exists "Authenticated editor can manage ads" on public.ads;
create policy "Authenticated editor can manage ads"
  on public.ads for all
  to authenticated
  using (public.is_admin_user())
  with check (public.is_admin_user());

-- Settings policies
drop policy if exists "Public can read site settings" on public.settings;
create policy "Public can read site settings"
  on public.settings for select
  using (true);

drop policy if exists "Authenticated editor can update settings" on public.settings;
create policy "Authenticated editor can update settings"
  on public.settings for all
  to authenticated
  using (public.is_admin_user())
  with check (public.is_admin_user());

-- ============================================================================
-- Supabase Storage Bucket ("media") & Policies
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media',
  'media',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = true,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

drop policy if exists "Public can view media images" on storage.objects;
create policy "Public can view media images"
  on storage.objects for select
  using (bucket_id = 'media');

drop policy if exists "Authenticated editor can upload media" on storage.objects;
create policy "Authenticated editor can upload media"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'media' and public.is_admin_user());

drop policy if exists "Authenticated editor can update media" on storage.objects;
create policy "Authenticated editor can update media"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'media' and public.is_admin_user());

drop policy if exists "Authenticated editor can delete media" on storage.objects;
create policy "Authenticated editor can delete media"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'media' and public.is_admin_user());
