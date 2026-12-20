-- SubSnap initial schema (blueprint section 5, ADR-002/003/012/013).
-- Every user table: RLS + owner-only policies. Catalog tables: public read-only. Money: integer cents + ISO currency.

-- ---------- helpers ----------
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  locale text not null default 'en-CA' check (locale in ('en-CA', 'en-US', 'fr-CA')),
  currency char(3) not null default 'CAD' check (currency in ('CAD', 'USD')),
  timezone text not null default 'America/Toronto',
  analytics_opt_in boolean not null default false,     -- Law 25: off until turned on
  suggestions_opt_in boolean not null default false,   -- ADR-013
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A profile row for every new auth user, so client inserts never race the first sync.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
-- Trigger-only: clients must never be able to call a security definer function.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ---------- public catalog (read-only for clients; written by the service role) ----------
create table public.services_catalog (
  id text primary key,
  name text not null,
  category text not null,
  logo_url text check (logo_url is null or logo_url like 'https://%'),
  cancel_url_en text check (cancel_url_en is null or cancel_url_en like 'https://%'),
  cancel_url_fr text check (cancel_url_fr is null or cancel_url_fr like 'https://%'),
  cancel_steps jsonb,
  manage_plan_url_en text check (manage_plan_url_en is null or manage_plan_url_en like 'https://%'),
  manage_plan_url_fr text check (manage_plan_url_fr is null or manage_plan_url_fr like 'https://%'),
  billed_via text check (billed_via in ('direct', 'app_store', 'google_play', 'mixed')),
  android_package text,
  usage_measurable text not null default 'partial'
    check (usage_measurable in ('phone_primary', 'partial', 'not_measurable')),
  regions text[] not null default '{CA,US}'
);

create table public.service_plans (
  id text primary key,                                  -- e.g. 'netflix-standard-ca-monthly'
  service_id text not null references public.services_catalog on delete cascade,
  name text not null,
  region char(2) not null check (region in ('CA', 'US')),
  currency char(3) not null check (currency in ('CAD', 'USD')),
  amount_cents int not null check (amount_cents >= 0),
  cycle text not null check (cycle in ('monthly', 'yearly')),
  tier_rank int not null,                               -- low to high within a service
  features jsonb not null default '{}',                 -- {seats, max_quality, ads, storage_gb, offline, family, student}
  bundle_includes text[] not null default '{}',         -- service ids included in this plan
  price_excludes_tax boolean not null default true,
  source_url text check (source_url is null or source_url like 'https://%'),
  last_verified_at date not null,
  active boolean not null default true
);
create index service_plans_service_idx on public.service_plans (service_id);

-- ---------- user data ----------
create table public.subscriptions (
  id uuid primary key,                                  -- generated on the device
  user_id uuid not null references public.profiles on delete cascade,
  service_id text references public.services_catalog,
  plan_id text references public.service_plans,
  custom_name text check (custom_name is null or char_length(custom_name) between 1 and 200),
  amount_cents int not null check (amount_cents >= 0),
  currency char(3) not null check (currency in ('CAD', 'USD')),
  cycle text not null check (cycle in ('weekly', 'monthly', 'quarterly', 'yearly', 'custom')),
  cycle_days int check (cycle_days is null or cycle_days > 0),
  next_renewal date not null,
  is_trial boolean not null default false,
  trial_ends date,
  status text not null default 'active' check (status in ('active', 'paused', 'cancelled')),
  usage_status text not null default 'unknown'
    check (usage_status in ('daily', 'weekly', 'monthly', 'rarely', 'never', 'unknown')),
  value_rating smallint check (value_rating between 1 and 5),
  needs jsonb check (needs is null or pg_column_size(needs) < 4096), -- {people, quality, ads_ok, storage_used_gb, offline}
  essential boolean not null default false,             -- never suggest cancelling
  included_via text check (included_via in ('bundle', 'phone_plan', 'credit_card', 'other')),
  reminder_days int[] not null default '{3}',
  source text not null default 'manual' check (source in ('manual', 'ocr', 'csv')), -- v1: no bank linking (ADR-005)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (cycle <> 'custom' or cycle_days is not null),
  check (service_id is not null or custom_name is not null),
  unique (id, user_id)                                  -- target of the composite FKs below
);
create index subscriptions_user_idx on public.subscriptions (user_id, updated_at);
create index subscriptions_service_idx on public.subscriptions (service_id);
create index subscriptions_plan_idx on public.subscriptions (plan_id);

-- Composite FKs (subscription_id, user_id) stop a user attaching rows to another user's subscription:
-- FK checks bypass RLS, so a plain FK on subscription_id alone would allow that.
create table public.usage_checkins (
  id uuid primary key,
  user_id uuid not null references public.profiles on delete cascade,
  subscription_id uuid not null,
  frequency text not null check (frequency in ('daily', 'weekly', 'monthly', 'rarely', 'never')),
  value_rating smallint check (value_rating between 1 and 5),
  checked_at timestamptz not null default now(),
  foreign key (subscription_id, user_id) references public.subscriptions (id, user_id) on delete cascade
);
create index usage_checkins_sub_idx on public.usage_checkins (subscription_id, checked_at desc);
create index usage_checkins_user_idx on public.usage_checkins (user_id);

create table public.recommendations (
  id uuid primary key,
  user_id uuid not null references public.profiles on delete cascade,
  subscription_id uuid,
  type text not null
    check (type in ('cancel', 'downgrade', 'upgrade', 'switch_annual', 'duplicate', 'rotate', 'keep')),
  target_plan_id text references public.service_plans,
  yearly_impact_cents int not null,                     -- positive saves money, negative costs more
  confidence text not null check (confidence in ('low', 'medium', 'high')),
  reasons jsonb not null check (pg_column_size(reasons) < 16384), -- [{code, params}], rendered through i18n
  rule_version text not null,
  status text not null default 'new'
    check (status in ('new', 'seen', 'done', 'kept', 'snoozed', 'dismissed', 'wrong')),
  snoozed_until date,
  feedback_reason text check (feedback_reason is null or char_length(feedback_reason) <= 500),
  created_at timestamptz not null default now(),
  acted_at timestamptz,
  foreign key (subscription_id, user_id) references public.subscriptions (id, user_id) on delete cascade
);
create index recommendations_user_idx on public.recommendations (user_id, status);
create index recommendations_sub_idx on public.recommendations (subscription_id, user_id);
create index recommendations_plan_idx on public.recommendations (target_plan_id);

create table public.push_tokens (
  user_id uuid not null references public.profiles on delete cascade,
  token text not null check (char_length(token) <= 4096),
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  primary key (user_id, token)
);

-- Written only by the RevenueCat webhook (service role): clients can read, never write (paywall bypass).
create table public.entitlements (
  user_id uuid primary key references public.profiles on delete cascade,
  tier text not null default 'free' check (tier in ('free', 'pro', 'pro_plus')),
  expires_at timestamptz,
  updated_at timestamptz not null default now()
);

-- Public flags and threshold overrides; readable without an account (works for users who decline analytics).
create table public.app_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- Deletion/export audit trail (STRIDE: repudiation). Service role only; no personal data beyond the user id.
create table public.audit_log (
  id bigint generated always as identity primary key,
  user_id uuid,                                         -- kept after deletion on purpose; no FK
  action text not null check (action in ('account_deleted', 'data_exported')),
  created_at timestamptz not null default now()
);

-- ---------- updated_at triggers ----------
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();
create trigger entitlements_updated_at before update on public.entitlements
  for each row execute function public.set_updated_at();
create trigger app_config_updated_at before update on public.app_config
  for each row execute function public.set_updated_at();

-- ---------- row-level security ----------
alter table public.profiles enable row level security;
alter table public.services_catalog enable row level security;
alter table public.service_plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage_checkins enable row level security;
alter table public.recommendations enable row level security;
alter table public.push_tokens enable row level security;
alter table public.entitlements enable row level security;
alter table public.app_config enable row level security;
alter table public.audit_log enable row level security;

-- profiles: owner reads and updates own row (created by trigger, deleted by cascade from auth.users)
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- owner-only CRUD on user tables
do $$
declare t text;
begin
  foreach t in array array['subscriptions', 'usage_checkins', 'recommendations', 'push_tokens'] loop
    execute format('create policy %1$s_select_own on public.%1$s for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy %1$s_insert_own on public.%1$s for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy %1$s_update_own on public.%1$s for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy %1$s_delete_own on public.%1$s for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end $$;

create policy entitlements_select_own on public.entitlements for select to authenticated
  using (user_id = (select auth.uid()));

-- public read-only tables
create policy services_catalog_read on public.services_catalog for select to anon, authenticated using (true);
create policy service_plans_read on public.service_plans for select to anon, authenticated using (true);
create policy app_config_read on public.app_config for select to anon, authenticated using (true);

-- audit_log: no client policies (service role only).

-- ---------- privileges: least privilege on top of RLS (defence in depth) ----------
revoke all on all tables in schema public from anon, authenticated;
grant select on public.services_catalog, public.service_plans, public.app_config to anon, authenticated;
grant select on public.entitlements to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.subscriptions, public.usage_checkins, public.recommendations,
  public.push_tokens to authenticated;
-- audit_log: no grants (service role only).

-- Future tables start with no client privileges; each migration grants what it needs.
alter default privileges in schema public revoke all on tables from anon, authenticated;
