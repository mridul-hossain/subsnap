-- S2-2: subscriptions and catalog schema (tables come from the init migration). Fills the gaps rls.test.sql leaves:
-- exact client privileges, anon writes, catalog reads and writes per role, check constraints, sync columns.
begin;
create extension if not exists pgtap with schema extensions;
-- Run as postgres: the hosted CLI login role cannot use the `extensions` schema, where pgTAP lives.
set local role postgres;
set local search_path = public, extensions;
select plan(60);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.test'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.test');
insert into public.services_catalog (id, name, category) values ('zz-test-svc', 'Test service', 'streaming-video');
insert into public.service_plans (id, service_id, name, region, currency, amount_cents, cycle, tier_rank, last_verified_at)
  values ('zz-test-plan', 'zz-test-svc', 'Basic', 'CA', 'CAD', 999, 'monthly', 1, '2026-12-01');
insert into public.subscriptions (id, user_id, service_id, amount_cents, currency, cycle, next_renewal, billing_anchor, updated_at) values
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'zz-test-svc', 999, 'CAD', 'monthly', '2027-01-05', '2026-12-05', '2020-01-01'),
  ('22222222-2222-2222-2222-222222222222', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'zz-test-svc', 999, 'USD', 'monthly', '2027-01-05', '2026-12-05', '2020-01-01');

-- ---------- structure ----------
select col_hasnt_default('public', 'subscriptions', 'id', 'subscription ids come from the device (no default)');
select has_index('public', 'subscriptions', 'subscriptions_user_idx', array['user_id', 'updated_at'],
  'sync index on (user_id, updated_at)');
select has_trigger('public', 'subscriptions', 'subscriptions_updated_at', 'subscriptions keep updated_at current');

-- ---------- privileges (defence in depth under RLS) ----------
select table_privs_are('public', 'subscriptions', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
  'authenticated gets only CRUD on subscriptions');
select table_privs_are('public', 'subscriptions', 'anon', array[]::text[], 'anon gets nothing on subscriptions');
select table_privs_are('public', 'services_catalog', 'authenticated', array['SELECT'], 'authenticated only reads services_catalog');
select table_privs_are('public', 'services_catalog', 'anon', array['SELECT'], 'anon only reads services_catalog');
select table_privs_are('public', 'service_plans', 'authenticated', array['SELECT'], 'authenticated only reads service_plans');
select table_privs_are('public', 'service_plans', 'anon', array['SELECT'], 'anon only reads service_plans');

-- ---------- as user A ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);

select is((select count(*)::int from public.services_catalog where id = 'zz-test-svc'), 1, 'a user can read services_catalog');
select is((select count(*)::int from public.service_plans where id = 'zz-test-plan'), 1, 'a user can read service_plans');
select throws_ok($$ update public.services_catalog set name = 'x' $$, '42501', null, 'a user cannot update services_catalog');
select throws_ok($$ delete from public.services_catalog $$, '42501', null, 'a user cannot delete services_catalog');
select throws_ok($$ insert into public.service_plans (id, service_id, name, region, currency, amount_cents, cycle, tier_rank, last_verified_at)
  values ('evil', 'zz-test-svc', 'Evil', 'CA', 'CAD', 0, 'monthly', 9, '2026-12-01') $$, '42501', null, 'a user cannot insert service_plans');
select throws_ok($$ delete from public.service_plans $$, '42501', null, 'a user cannot delete service_plans');

select is_empty($$ delete from public.subscriptions where id = '22222222-2222-2222-2222-222222222222' returning 1 $$,
  'A cannot delete B''s subscription');
select throws_ok($$ insert into public.subscriptions (id, user_id, custom_name, amount_cents, currency, cycle, next_renewal, billing_anchor)
  values (gen_random_uuid(), 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'x', 1, 'CAD', 'monthly', '2027-01-01', '2026-12-01') $$,
  '42501', null, 'A cannot insert a subscription for B');
select throws_ok($$ update public.subscriptions set user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' $$,
  '42501', null, 'A cannot hand their subscription to B');

-- updated_at is set by the trigger; soft-deleted rows stay readable so sync can push the tombstone.
select isnt_empty($$ update public.subscriptions set deleted_at = now() returning 1 $$, 'A can soft-delete their subscription');
select is((select updated_at from public.subscriptions where id = '11111111-1111-1111-1111-111111111111'), now(),
  'an update refreshes updated_at');
select is((select count(*)::int from public.subscriptions where deleted_at is not null), 1,
  'a soft-deleted subscription is still visible to its owner');
select is((select count(*)::int from public.subscriptions where id = '22222222-2222-2222-2222-222222222222'), 0,
  'B''s row is unchanged and unseen');

-- ---------- check constraints ----------
create function pg_temp.bad_sub(cols text, vals text) returns text language sql as $f$
  select format('insert into public.subscriptions (id, user_id, custom_name, billing_anchor, amount_cents, currency, cycle, next_renewal%s)'
    ' values (gen_random_uuid(), ''aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'', ''x'', ''2026-12-01'', %s)', cols, vals)
$f$;
select throws_ok(pg_temp.bad_sub('', '-1, ''CAD'', ''monthly'', ''2027-01-01'''), '23514', null, 'negative amount is rejected');
select throws_ok(pg_temp.bad_sub('', '100, ''CAD'', ''daily'', ''2027-01-01'''), '23514', null, 'unknown cycle is rejected');
select throws_ok(pg_temp.bad_sub('', '100, ''CAD'', ''custom'', ''2027-01-01'''), '23514', null,
  'custom cycle without cycle_days is rejected');
select throws_ok(pg_temp.bad_sub(', cycle_days', '100, ''CAD'', ''custom'', ''2027-01-01'', 0'), '23514', null,
  'cycle_days must be positive');
select lives_ok(pg_temp.bad_sub(', cycle_days', '100, ''CAD'', ''custom'', ''2027-01-01'', 45'),
  'custom cycle with cycle_days is accepted');
select throws_ok(pg_temp.bad_sub('', '100, ''EUR'', ''monthly'', ''2027-01-01'''), '23514', null, 'only CAD and USD are accepted');
select throws_ok(pg_temp.bad_sub('', '100, ''CAD'', ''monthly'', null'), '23502', null, 'next_renewal is required');
select throws_ok(pg_temp.bad_sub(', value_rating', '100, ''CAD'', ''monthly'', ''2027-01-01'', 6'), '23514', null,
  'value_rating above 5 is rejected');
select throws_ok(pg_temp.bad_sub(', status', '100, ''CAD'', ''monthly'', ''2027-01-01'', ''deleted'''), '23514', null,
  'unknown status is rejected');
select throws_ok(pg_temp.bad_sub(', included_via', '100, ''CAD'', ''monthly'', ''2027-01-01'', ''friend'''), '23514', null,
  'unknown included_via is rejected');
select throws_ok($$ insert into public.subscriptions (id, user_id, amount_cents, currency, cycle, next_renewal, billing_anchor)
  values (gen_random_uuid(), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 100, 'CAD', 'monthly', '2027-01-01', '2026-12-01') $$,
  '23514', null, 'a subscription needs a catalog service or a custom name');

-- ---------- billing anchor: fixed start of the schedule; next_renewal rolls forward from it ----------
select col_not_null('public', 'subscriptions', 'billing_anchor', 'billing_anchor is not null');
select col_type_is('public', 'subscriptions', 'billing_anchor', 'date', 'billing_anchor is a date');
select is(has_column_privilege('authenticated', 'public.subscriptions', 'billing_anchor', 'SELECT, INSERT, UPDATE'), true,
  'authenticated can read and write billing_anchor');
select throws_ok(pg_temp.bad_sub('', '100, ''CAD'', ''monthly'', ''2026-11-30'''), '23514', null,
  'an anchor after next_renewal is rejected');
select lives_ok(pg_temp.bad_sub('', '100, ''CAD'', ''monthly'', ''2026-12-01'''), 'an anchor on next_renewal is accepted');
select throws_ok($$ insert into public.subscriptions (id, user_id, custom_name, amount_cents, currency, cycle, next_renewal)
  values (gen_random_uuid(), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 100, 'CAD', 'monthly', '2027-01-01') $$,
  '23502', null, 'billing_anchor is required');
select isnt_empty($$ update public.subscriptions set next_renewal = '2027-02-05'
  where id = '11111111-1111-1111-1111-111111111111' returning 1 $$, 'next_renewal can roll forward with the anchor kept');
select throws_ok($$ update public.subscriptions set next_renewal = '2026-11-30'
  where id = '11111111-1111-1111-1111-111111111111' $$, '23514', null,
  'next_renewal moved before the anchor is rejected');
select isnt_empty($$ update public.subscriptions set next_renewal = '2026-11-30', billing_anchor = '2026-10-30'
  where id = '11111111-1111-1111-1111-111111111111' returning 1 $$,
  'next_renewal can move earlier when the anchor moves with it');
select throws_ok($$ update public.subscriptions set billing_anchor = '2026-12-01'
  where id = '11111111-1111-1111-1111-111111111111' $$, '23514', null,
  'the anchor alone cannot move past next_renewal');
select is_empty($$ select billing_anchor from public.subscriptions where id = '22222222-2222-2222-2222-222222222222' $$,
  'A cannot read B''s billing_anchor');

-- ---------- catalog category set and case-insensitive unique names ----------
set local role postgres;
select throws_ok($$ insert into public.services_catalog (id, name, category) values ('zz-bad-cat', 'zz Bad', 'streaming') $$,
  '23514', null, 'a category outside the set is rejected');
select throws_ok($$ insert into public.services_catalog (id, name, category) values ('zz-case', 'TEST SERVICE', 'other') $$,
  '23505', null, 'a name that differs only in case is rejected');

-- ---------- catalog rows that subscriptions reference cannot be renamed or deleted (FK, no cascade) ----------
set local role postgres;
insert into public.services_catalog (id, name, category) values
  ('zz-ref-svc', 'Referenced service', 'streaming-video'),
  ('zz-plan-svc', 'Plan service', 'streaming-video');
insert into public.service_plans (id, service_id, name, region, currency, amount_cents, cycle, tier_rank, last_verified_at)
  values ('zz-ref-plan', 'zz-plan-svc', 'Basic', 'CA', 'CAD', 499, 'monthly', 1, '2026-12-01');
-- One row per FK so each assertion names the constraint that blocks it.
insert into public.subscriptions (id, user_id, service_id, plan_id, custom_name, amount_cents, currency, cycle, next_renewal, billing_anchor) values
  ('44444444-4444-4444-4444-444444444444', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'zz-ref-svc', null, null, 999, 'CAD', 'monthly', '2027-01-05', '2026-12-05'),
  ('55555555-5555-5555-5555-555555555555', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 'zz-ref-plan', 'Plan only', 499, 'CAD', 'monthly', '2027-01-05', '2026-12-05');

select throws_like($$ delete from public.services_catalog where id = 'zz-ref-svc' $$, '%subscriptions_service_id_fkey%',
  'a service that subscriptions reference cannot be deleted');
select throws_like($$ update public.services_catalog set id = 'zz-renamed' where id = 'zz-ref-svc' $$,
  '%subscriptions_service_id_fkey%', 'a referenced service id cannot be renamed (no on update cascade)');
select isnt_empty($$ update public.services_catalog set name = 'Renamed service' where id = 'zz-ref-svc' returning 1 $$,
  'a referenced service can still change its display name');
select throws_like($$ delete from public.service_plans where id = 'zz-ref-plan' $$, '%subscriptions_plan_id_fkey%',
  'a plan that subscriptions reference cannot be deleted');
select throws_like($$ update public.service_plans set id = 'zz-renamed-plan' where id = 'zz-ref-plan' $$,
  '%subscriptions_plan_id_fkey%', 'a referenced plan id cannot be renamed (no on update cascade)');
select throws_ok($$ delete from public.services_catalog where id = 'zz-plan-svc' $$, '23503', null,
  'deleting a service cannot cascade through a plan that subscriptions reference');

-- ---------- as anon ----------
set local role postgres;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::int from public.services_catalog where id = 'zz-test-svc'), 1, 'anon can read services_catalog');
select throws_ok($$ insert into public.services_catalog (id, name, category) values ('evil', 'Evil', 'x') $$,
  '42501', null, 'anon cannot insert services_catalog');
select throws_ok($$ update public.service_plans set amount_cents = 0 $$, '42501', null, 'anon cannot update service_plans');
select throws_ok($$ delete from public.service_plans $$, '42501', null, 'anon cannot delete service_plans');
select throws_ok($$ insert into public.subscriptions (id, user_id, custom_name, amount_cents, currency, cycle, next_renewal)
  values (gen_random_uuid(), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'x', 1, 'CAD', 'monthly', '2027-01-01') $$,
  '42501', null, 'anon cannot insert subscriptions');
select throws_ok($$ update public.subscriptions set amount_cents = 0 $$, '42501', null, 'anon cannot update subscriptions');
select throws_ok($$ delete from public.subscriptions $$, '42501', null, 'anon cannot delete subscriptions');

-- ---------- backfill: replay the recorded migration on a row that predates the column ----------
set local role postgres;
alter table public.subscriptions drop column billing_anchor;
insert into public.subscriptions (id, user_id, custom_name, amount_cents, currency, cycle, next_renewal)
  values ('33333333-3333-3333-3333-333333333333', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Old', 500, 'CAD', 'monthly', '2027-03-15');
do $$
declare stmt text;
begin
  for stmt in select unnest(statements) from supabase_migrations.schema_migrations
              where name = 'subscription_billing_anchor' loop
    execute stmt;
  end loop;
end $$;
select is((select billing_anchor from public.subscriptions where id = '33333333-3333-3333-3333-333333333333'), '2027-03-15'::date,
  'the migration backfills billing_anchor from next_renewal');

select * from finish();
rollback;
