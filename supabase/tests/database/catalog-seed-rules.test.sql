-- S2-4: proves the catalog-seed.test.sql checks fire on bad rows, that the seed invents no links, steps or prices,
-- and that anon cannot write the seeded catalog. The check queries below are copied from catalog-seed.test.sql:
-- keep them in step. The "nothing filled" block changes on purpose once the owner fills checked details or prices.
begin;
create extension if not exists pgtap with schema extensions;
-- Run as postgres: the hosted CLI login role cannot use the `extensions` schema, where pgTAP lives.
set local role postgres;
set local search_path = public, extensions;
select plan(22);

-- ---------- the seed fills only id, name, category, regions (never invent links, steps or prices) ----------
select is_empty($$ select id from public.services_catalog where num_nonnulls(logo_url, cancel_url_en, cancel_url_fr,
  manage_plan_url_en, manage_plan_url_fr, cancel_steps, billed_via, android_package) > 0 $$,
  'no seeded service has a logo, cancel or manage link, cancel steps, billing channel or Android package');
select is_empty($$ select id from public.services_catalog where usage_measurable <> 'partial' $$,
  'every seeded service keeps the default usage_measurable');
select is_empty($$ select id from public.service_plans $$, 'the seed loads no plan until the owner fills one');
select ok(exists (select 1 from public.services_catalog where id = 'sams-club' and name = 'Sam''s Club')
  and exists (select 1 from public.services_catalog where id = 'videotron' and name = 'Vidéotron'),
  'quoted and accented names load intact');

-- ---------- each check reports a bad row (and only the bad rows) ----------
savepoint bad_rows;
insert into public.services_catalog (id, name, category, regions) values
  ('Bad-Upper', 'zz Bad upper', 'other', '{CA}'),
  ('bad_underscore', 'zz Bad underscore', 'other', '{CA}'),
  ('bad--double', 'zz Bad double', 'other', '{CA}'),
  ('-bad-lead', 'zz Bad lead', 'other', '{CA}'),
  ('bad-trail-', 'zz Bad trail', 'other', '{CA}'),
  ('bad space', 'zz Bad space', 'other', '{CA}'),
  ('zz-ok-9', 'zz Ok slug', 'other', '{CA}'),
  ('zz-no-region', 'zz No region', 'other', '{}'),
  ('zz-eu', 'zz EU', 'other', '{CA,EU}'),
  ('zz-twice', 'zz Twice', 'other', '{CA,CA}'),
  ('zz-ca-only', 'zz CA only', 'other', '{CA}');
update public.services_catalog set cancel_steps = v.steps::jsonb
  from (values ('zz-ok-9', '[{"en": "Open Account", "fr": "Ouvrez Compte"}]'),
               ('Bad-Upper', '{"en": "x", "fr": "y"}'),
               ('bad_underscore', '["Open Account"]'),
               ('bad--double', '[{"en": "Open Account"}]'),
               ('zz-no-region', '[{"en": "Open Account", "fr": 1}]'),
               ('zz-eu', '"Open Account"')) as v (id, steps)
  where services_catalog.id = v.id;
insert into public.service_plans (id, service_id, name, region, currency, amount_cents, cycle, tier_rank,
  source_url, last_verified_at, features) values
  ('zz-ok-plan', 'zz-ca-only', 'Ok', 'CA', 'CAD', 999, 'monthly', 1, 'https://example.test/p', '2026-12-01', '{}'),
  ('zz-wrong-region', 'zz-ca-only', 'Wrong', 'US', 'USD', 999, 'monthly', 1, 'https://example.test/p', '2026-12-01', '{}'),
  ('zz-crave-us', 'crave', 'Wrong', 'US', 'USD', 999, 'monthly', 1, 'https://example.test/p', '2026-12-01', '{}'),
  ('zz-no-source', 'zz-ca-only', 'No source', 'CA', 'CAD', 999, 'monthly', 1, null, '2026-12-01', '{}'),
  ('zz-array-features', 'zz-ca-only', 'Array', 'CA', 'CAD', 999, 'monthly', 1, 'https://example.test/p', '2026-12-01',
   '[]');

select set_eq($$ select id from public.services_catalog where id !~ '^[a-z0-9]+(-[a-z0-9]+)*$' $$,
  $$ values ('-bad-lead'), ('Bad-Upper'), ('bad space'), ('bad--double'), ('bad-trail-'), ('bad_underscore') $$,
  'the slug check reports upper case, underscores, doubled, leading and trailing dashes and spaces');
-- Names that differ only in case and categories outside the set cannot be inserted at all since the
-- catalog_category_check migration: subscriptions-catalog.test.sql proves both rejects.
select set_eq($$ select id from public.services_catalog where cardinality(regions) = 0
  or not regions <@ '{CA,US}' or cardinality(regions) <> cardinality(array(select distinct unnest(regions))) $$,
  $$ values ('zz-eu'), ('zz-no-region'), ('zz-twice') $$, 'the region check reports empty, unknown and repeated regions');
select set_eq($$ select id from public.services_catalog where cancel_steps is not null and (
  jsonb_typeof(cancel_steps) <> 'array' or exists (
    select 1 from jsonb_array_elements(case jsonb_typeof(cancel_steps) when 'array' then cancel_steps else '[]' end) e
    where jsonb_typeof(e -> 'en') is distinct from 'string' or jsonb_typeof(e -> 'fr') is distinct from 'string')) $$,
  $$ values ('Bad-Upper'), ('bad--double'), ('bad_underscore'), ('zz-eu'), ('zz-no-region') $$,
  'the cancel_steps check reports an object, bare strings, a missing fr, a non-text fr and a scalar');
select set_eq($$ select id from public.service_plans where source_url is null or jsonb_typeof(features) <> 'object' $$,
  $$ values ('zz-array-features'), ('zz-no-source') $$, 'the plan check reports a missing source page and array features');
select set_eq($$ select p.id from public.service_plans p join public.services_catalog s on s.id = p.service_id
  where not p.region = any (s.regions) $$,
  $$ values ('zz-crave-us'), ('zz-wrong-region') $$, 'the region check reports a plan where its service does not sell');
rollback to savepoint bad_rows;

-- ---------- the schema rejects what the seed comments promise it will ----------
select throws_ok($$ update public.services_catalog set cancel_url_en = 'http://example.test/cancel' where id = 'netflix' $$,
  '23514', null, 'a non-https cancel link is rejected');
select throws_ok($$ update public.services_catalog set billed_via = 'paypal' where id = 'netflix' $$,
  '23514', null, 'a billed_via outside the set is rejected');
select throws_ok($$ insert into public.service_plans (id, service_id, name, region, currency, amount_cents, cycle,
  tier_rank, source_url, last_verified_at) values
  ('zz-missing', 'netflix', 'x', 'CA', 'CAD', 999, 'monthly', 1, 'missing', '2026-12-01') $$,
  '23514', null, 'the seed''s ''missing'' source_url placeholder fails the https check');
-- The CHECK must allow exactly the 31 categories documented in seed.sql and catalog-seed.test.sql.
select set_eq($$ select unnest(regexp_matches(pg_get_constraintdef(oid), '''([^'']+)''', 'g'))
  from pg_constraint where conname = 'services_catalog_category_check' $$,
  array['streaming-video', 'sports', 'live-tv', 'music', 'radio', 'audiobooks', 'books', 'news', 'cloud-storage',
  'ai-assistant', 'productivity', 'design', 'finance', 'vpn', 'password-manager', 'antivirus', 'home-security',
  'gaming', 'health-fitness', 'gym', 'wellness', 'food-delivery', 'groceries', 'meal-kits', 'shopping', 'education',
  'telecom', 'utilities', 'dating', 'bundle', 'other'], 'the category CHECK allows exactly the documented 31 values');
select throws_ok($$ update public.services_catalog set category = 'software' where id = 'chatgpt' $$,
  '23514', null, 'a category retired by the split (software) is rejected');
select throws_ok($$ update public.services_catalog set category = 'VPN' where id = 'nordvpn' $$,
  '23514', null, 'categories are case-sensitive (VPN is rejected)');

-- ---------- anon (the app before sign-in) cannot write the seeded catalog ----------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ insert into public.services_catalog (id, name, category, regions)
  values ('zz-anon', 'zz Anon', 'other', '{CA}') $$, '42501', null, 'anon cannot insert a service');
select throws_ok($$ update public.services_catalog set name = 'Hacked' where id = 'netflix' $$,
  '42501', null, 'anon cannot rename a seeded service');
select throws_ok($$ delete from public.services_catalog where id = 'netflix' $$,
  '42501', null, 'anon cannot delete a seeded service');
select throws_ok($$ insert into public.service_plans (id, service_id, name, region, currency, amount_cents, cycle,
  tier_rank, source_url, last_verified_at) values
  ('zz-anon-plan', 'netflix', 'x', 'CA', 'CAD', 0, 'monthly', 1, 'https://example.test/p', '2026-12-01') $$,
  '42501', null, 'anon cannot insert a plan');
select throws_ok($$ update public.service_plans set amount_cents = 0 $$, '42501', null, 'anon cannot change plans');
select throws_ok($$ delete from public.service_plans $$, '42501', null, 'anon cannot delete plans');

reset role;
set local role postgres;
select is((select name from public.services_catalog where id = 'netflix'), 'Netflix',
  'the seeded row is unchanged after the anon attempts');

select * from finish();
rollback;
