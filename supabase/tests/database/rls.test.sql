-- RLS and privilege tests for every public table (DoD: "Row-level security and migration tests pass").
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

-- ---------- fixtures (as the migration owner) ----------
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.test'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.test');

insert into public.services_catalog (id, name, category) values ('netflix', 'Netflix', 'streaming');
insert into public.service_plans (id, service_id, name, region, currency, amount_cents, cycle, tier_rank, last_verified_at)
  values ('netflix-standard-ca-monthly', 'netflix', 'Standard', 'CA', 'CAD', 1899, 'monthly', 2, '2026-12-01');
insert into public.subscriptions (id, user_id, service_id, amount_cents, currency, cycle, next_renewal)
  values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'netflix', 1899, 'CAD', 'monthly', '2027-01-05');
insert into public.usage_checkins (id, user_id, subscription_id, frequency)
  values ('22222222-2222-2222-2222-222222222222', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'rarely');
insert into public.recommendations (id, user_id, subscription_id, type, yearly_impact_cents, confidence, reasons, rule_version)
  values ('33333333-3333-3333-3333-333333333333', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111',
          'cancel', 22788, 'medium', '[]', '1.0.0');
insert into public.push_tokens (user_id, token, platform) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'tok-a', 'ios');
insert into public.entitlements (user_id, tier) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pro');

-- ---------- schema-wide ----------
select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity), 0,
  'RLS is enabled on every public table');
select is((select count(*)::int from public.profiles), 2, 'a profile is created for every auth user');
select is((select suggestions_opt_in or analytics_opt_in from public.profiles
           where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), false, 'privacy opt-ins default to off (Law 25)');

-- ---------- as user B ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);

select is((select count(*)::int from public.subscriptions), 0, 'B cannot read A''s subscriptions');
select is((select count(*)::int from public.usage_checkins), 0, 'B cannot read A''s check-ins');
select is((select count(*)::int from public.recommendations), 0, 'B cannot read A''s recommendations');
select is((select count(*)::int from public.push_tokens), 0, 'B cannot read A''s push tokens');
select is((select count(*)::int from public.entitlements), 0, 'B cannot read A''s entitlement');
select is((select count(*)::int from public.profiles), 1, 'B sees only their own profile');

select is_empty($$ update public.subscriptions set amount_cents = 1 returning 1 $$, 'B cannot update A''s subscriptions');
select is_empty($$ delete from public.subscriptions returning 1 $$, 'B cannot delete A''s subscriptions');
select is_empty($$ update public.usage_checkins set frequency = 'daily' returning 1 $$, 'B cannot update A''s check-ins');
select is_empty($$ delete from public.recommendations returning 1 $$, 'B cannot delete A''s recommendations');
select is_empty($$ delete from public.push_tokens returning 1 $$, 'B cannot delete A''s push tokens');
select is_empty($$ update public.profiles set locale = 'fr-CA' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' returning 1 $$, 'B cannot update A''s profile');
select isnt_empty($$ update public.profiles set locale = 'fr-CA' returning 1 $$, 'B can update their own profile');

select throws_ok($$ insert into public.subscriptions (id, user_id, service_id, amount_cents, currency, cycle, next_renewal)
  values (gen_random_uuid(), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'netflix', 1, 'CAD', 'monthly', '2027-01-01') $$,
  '42501', null, 'B cannot insert a subscription owned by A');
select lives_ok($$ insert into public.subscriptions (id, user_id, custom_name, amount_cents, currency, cycle, next_renewal)
  values ('44444444-4444-4444-4444-444444444444', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Gym', 4500, 'CAD', 'monthly', '2027-01-10') $$,
  'B can insert their own subscription');
select throws_ok($$ update public.subscriptions set user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  where id = '44444444-4444-4444-4444-444444444444' $$, '42501', null, 'B cannot hand their rows to A');
select throws_ok($$ insert into public.usage_checkins (id, user_id, subscription_id, frequency)
  values (gen_random_uuid(), 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '11111111-1111-1111-1111-111111111111', 'never') $$,
  '23503', null, 'B cannot attach a check-in to A''s subscription (composite FK)');
select throws_ok($$ insert into public.subscriptions (id, user_id, custom_name, amount_cents, currency, cycle, next_renewal)
  values (gen_random_uuid(), 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Bad', -1, 'CAD', 'monthly', '2027-01-10') $$,
  '23514', null, 'negative prices are rejected (US-01)');
select throws_ok($$ insert into public.entitlements (user_id, tier) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pro') $$,
  '42501', null, 'clients cannot grant themselves Pro');
select throws_ok($$ insert into public.services_catalog (id, name, category) values ('evil', 'Evil', 'x') $$,
  '42501', null, 'clients cannot write the catalog');
select throws_ok($$ select * from public.audit_log $$, '42501', null, 'clients cannot read the audit log');

-- ---------- as user A ----------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select is((select count(*)::int from public.subscriptions), 1, 'A sees exactly their own subscription');

-- ---------- as anon ----------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::int from public.service_plans), 1, 'anon can read the plan catalog');
select throws_ok($$ select * from public.subscriptions $$, '42501', null, 'anon cannot read subscriptions');
select throws_ok($$ insert into public.app_config (key, value) values ('x', '1') $$, '42501', null,
  'anon cannot write app_config');

select * from finish();
rollback;
