-- S2-4: checks the catalog that supabase/seed.sql loads (run after `npx supabase db reset`). Plans may be empty
-- until the owner fills prices; any plan row that exists must be complete.
begin;
create extension if not exists pgtap with schema extensions;
-- Run as postgres: the hosted CLI login role cannot use the `extensions` schema, where pgTAP lives.
set local role postgres;
set local search_path = public, extensions;
select plan(11);

select ok((select count(*) from public.services_catalog) between 140 and 300, 'the seed loads 140 to 300 services');
select is_empty($$ select id from public.services_catalog where id !~ '^[a-z0-9]+(-[a-z0-9]+)*$' $$,
  'every service id is a lower-case kebab slug');
select is_empty($$ select lower(name) from public.services_catalog group by 1 having count(*) > 1 $$,
  'no two services share a name');
select is_empty($$ select id from public.services_catalog where category not in ('streaming-video', 'sports',
  'live-tv', 'music', 'radio', 'audiobooks', 'books', 'news', 'cloud-storage', 'ai-assistant', 'productivity', 'design',
  'finance', 'vpn', 'password-manager', 'antivirus', 'home-security', 'gaming', 'health-fitness', 'gym', 'wellness',
  'food-delivery', 'groceries', 'meal-kits', 'shopping', 'education', 'telecom', 'utilities', 'dating', 'bundle',
  'other') $$, 'every category is in the documented set');
select is_empty($$ select id from public.services_catalog where cardinality(regions) = 0
  or not regions <@ '{CA,US}' or cardinality(regions) <> cardinality(array(select distinct unnest(regions))) $$,
  'every service sells in CA, US or both, each listed once');
select is_empty($$ select id from public.services_catalog where cancel_steps is not null and (
  jsonb_typeof(cancel_steps) <> 'array' or exists (
    select 1 from jsonb_array_elements(case jsonb_typeof(cancel_steps) when 'array' then cancel_steps else '[]' end) e
    where jsonb_typeof(e -> 'en') is distinct from 'string' or jsonb_typeof(e -> 'fr') is distinct from 'string')) $$,
  'cancel_steps, when set, is an array of {en, fr} text steps');
select is_empty($$ select id from public.service_plans where source_url is null or jsonb_typeof(features) <> 'object' $$,
  'every plan has a source page and a features object (price and verified date are not null by schema)');
select is_empty($$ select p.id from public.service_plans p join public.services_catalog s on s.id = p.service_id
  where not p.region = any (s.regions) $$, 'every plan is in a region its service sells in');

-- anon (the app before sign-in) sees the whole seeded catalog
select set_config('test.services', (select count(*) from public.services_catalog)::text, true);
select set_config('test.plans', (select count(*) from public.service_plans)::text, true);
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::text from public.services_catalog), current_setting('test.services'),
  'anon reads every seeded service');
select is((select count(*)::text from public.service_plans), current_setting('test.plans'),
  'anon reads every seeded plan');
select ok((select count(*) from public.services_catalog where id = 'netflix') = 1, 'anon reads a known seeded row');

select * from finish();
rollback;
