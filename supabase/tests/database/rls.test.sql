-- RLS and privilege tests for every public table (DoD: "Row-level security and migration tests pass").
begin;
create extension if not exists pgtap with schema extensions;
-- Run as postgres: the hosted CLI login role cannot use the `extensions` schema, where pgTAP lives.
set local role postgres;
set local search_path = public, extensions;
select plan(64);

-- ---------- fixtures (as the migration owner) ----------
insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.test'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.test');

insert into public.services_catalog (id, name, category) values ('netflix', 'Netflix', 'streaming-video')
  on conflict (id) do nothing; -- the seed may already hold it
insert into public.service_plans (id, service_id, name, region, currency, amount_cents, cycle, tier_rank, last_verified_at)
  values ('netflix-standard-ca-monthly', 'netflix', 'Standard', 'CA', 'CAD', 1899, 'monthly', 2, '2026-12-01')
  on conflict (id) do nothing;
insert into public.subscriptions (id, user_id, service_id, amount_cents, currency, cycle, next_renewal, billing_anchor)
  values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'netflix', 1899, 'CAD', 'monthly', '2027-01-05', '2026-12-01');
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
-- Never count every row: a local stack with real sign-ins must still pass.
select is((select count(*)::int from auth.users u
           where not exists (select 1 from public.profiles p where p.id = u.id)), 0,
  'a profile is created for every auth user');
select is((select suggestions_opt_in or analytics_opt_in from public.profiles
           where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), false, 'privacy opt-ins default to off (Law 25)');
select is(has_function_privilege('authenticated', 'public.handle_new_user()', 'execute'), false,
  'clients cannot execute the security definer sign-up function');
create table public.zz_default_privs_probe (id int);
select is(has_table_privilege('authenticated', 'public.zz_default_privs_probe', 'select')
          or has_table_privilege('anon', 'public.zz_default_privs_probe', 'select'), false,
  'new tables get no client privileges by default');
drop table public.zz_default_privs_probe;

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
select throws_ok($$ update public.profiles set id = gen_random_uuid() $$, '42501', null,
  'B cannot move their profile to another user id');

select throws_ok($$ insert into public.subscriptions (id, user_id, service_id, amount_cents, currency, cycle, next_renewal, billing_anchor)
  values (gen_random_uuid(), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'netflix', 1, 'CAD', 'monthly', '2027-01-01', '2026-12-01') $$,
  '42501', null, 'B cannot insert a subscription owned by A');
select lives_ok($$ insert into public.subscriptions (id, user_id, custom_name, amount_cents, currency, cycle, next_renewal, billing_anchor)
  values ('44444444-4444-4444-4444-444444444444', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Gym', 4500, 'CAD', 'monthly', '2027-01-10', '2026-12-01') $$,
  'B can insert their own subscription');
select throws_ok($$ update public.subscriptions set user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  where id = '44444444-4444-4444-4444-444444444444' $$, '42501', null, 'B cannot hand their rows to A');

-- B's own child rows are writable; none of them can be moved to, or created for, A.
select lives_ok($$ insert into public.usage_checkins (id, user_id, subscription_id, frequency)
  values ('55555555-5555-5555-5555-555555555555', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '44444444-4444-4444-4444-444444444444', 'weekly') $$,
  'B can insert a check-in on their own subscription');
select lives_ok($$ insert into public.recommendations (id, user_id, subscription_id, type, yearly_impact_cents, confidence, reasons, rule_version)
  values ('66666666-6666-6666-6666-666666666666', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '44444444-4444-4444-4444-444444444444',
          'keep', 0, 'high', '[]', '1.0.0') $$, 'B can insert a recommendation on their own subscription');
select lives_ok($$ insert into public.push_tokens (user_id, token, platform) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'tok-b', 'android') $$,
  'B can register their own push token');
select isnt_empty($$ update public.usage_checkins set frequency = 'daily' returning 1 $$, 'B can update their own check-ins');
select isnt_empty($$ update public.recommendations set status = 'seen' returning 1 $$, 'B can update their own recommendations');

select throws_ok($$ insert into public.usage_checkins (id, user_id, subscription_id, frequency)
  values (gen_random_uuid(), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'never') $$,
  '42501', null, 'B cannot insert a check-in owned by A');
select throws_ok($$ insert into public.recommendations (id, user_id, subscription_id, type, yearly_impact_cents, confidence, reasons, rule_version)
  values (gen_random_uuid(), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 'keep', 0, 'high', '[]', '1.0.0') $$,
  '42501', null, 'B cannot insert a recommendation owned by A');
select throws_ok($$ insert into public.recommendations (id, user_id, subscription_id, type, yearly_impact_cents, confidence, reasons, rule_version)
  values (gen_random_uuid(), 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '11111111-1111-1111-1111-111111111111', 'keep', 0, 'high', '[]', '1.0.0') $$,
  '23503', null, 'B cannot attach a recommendation to A''s subscription (composite FK)');
select throws_ok($$ insert into public.push_tokens (user_id, token, platform) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'tok-x', 'ios') $$,
  '42501', null, 'B cannot register a push token for A');
select throws_ok($$ update public.usage_checkins set user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  '42501', null, 'B cannot hand a check-in to A');
select throws_ok($$ update public.recommendations set user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  '42501', null, 'B cannot hand a recommendation to A');
select throws_ok($$ update public.push_tokens set user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  '42501', null, 'B cannot hand a push token to A');
select is_empty($$ update public.recommendations set status = 'done' where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' returning 1 $$,
  'B cannot update A''s recommendations');
select is_empty($$ update public.push_tokens set platform = 'android' where token = 'tok-a' returning 1 $$,
  'B cannot update A''s push tokens');
select throws_ok($$ insert into public.usage_checkins (id, user_id, subscription_id, frequency)
  values (gen_random_uuid(), 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '11111111-1111-1111-1111-111111111111', 'never') $$,
  '23503', null, 'B cannot attach a check-in to A''s subscription (composite FK)');
select throws_ok($$ insert into public.subscriptions (id, user_id, custom_name, amount_cents, currency, cycle, next_renewal, billing_anchor)
  values (gen_random_uuid(), 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Bad', -1, 'CAD', 'monthly', '2027-01-10', '2026-12-01') $$,
  '23514', null, 'negative prices are rejected (US-01)');
select throws_ok($$ insert into public.subscriptions (id, user_id, custom_name, amount_cents, currency, cycle, next_renewal, billing_anchor)
  values (gen_random_uuid(), 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', repeat('x', 201), 100, 'CAD', 'monthly', '2027-01-10', '2026-12-01') $$,
  '23514', null, 'over-long custom names are rejected');
select throws_ok($$ insert into public.subscriptions (id, user_id, custom_name, amount_cents, currency, cycle, next_renewal, billing_anchor, source)
  values (gen_random_uuid(), 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Bank', 100, 'CAD', 'monthly', '2027-01-10', '2026-12-01', 'plaid') $$,
  '23514', null, 'bank-linked sources are rejected in v1');
select throws_ok($$ insert into public.profiles (id) values (gen_random_uuid()) $$, '42501', null,
  'clients cannot create profiles');
select throws_ok($$ delete from public.profiles $$, '42501', null, 'clients cannot delete profiles');
select throws_ok($$ insert into public.entitlements (user_id, tier) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pro') $$,
  '42501', null, 'clients cannot grant themselves Pro');
select throws_ok($$ update public.entitlements set tier = 'pro_plus' $$, '42501', null, 'clients cannot upgrade an entitlement');
select throws_ok($$ delete from public.entitlements $$, '42501', null, 'clients cannot delete entitlements');
select throws_ok($$ update public.service_plans set amount_cents = 0 $$, '42501', null, 'clients cannot change catalog prices');
select throws_ok($$ delete from public.app_config $$, '42501', null, 'clients cannot delete app_config');
select throws_ok($$ insert into public.services_catalog (id, name, category) values ('evil', 'Evil', 'x') $$,
  '42501', null, 'clients cannot write the catalog');
select throws_ok($$ select * from public.audit_log $$, '42501', null, 'clients cannot read the audit log');

-- ---------- as user A ----------
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select is((select count(*)::int from public.subscriptions), 1, 'A sees exactly their own subscription');
select is_empty($$ select 1 from public.subscriptions where id = '44444444-4444-4444-4444-444444444444' $$,
  'A cannot read B''s subscription');
select is_empty($$ update public.subscriptions set amount_cents = 1 where id = '44444444-4444-4444-4444-444444444444' returning 1 $$,
  'A cannot update B''s subscription');
select is((select count(*)::int from public.entitlements), 1, 'A can read their own entitlement');

-- ---------- signed out: authenticated role, no user id in the token ----------
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select is((select count(*)::int from public.profiles), 0, 'a token without a user id sees no profile');
select is_empty($$ update public.profiles set locale = 'en-US' returning 1 $$,
  'a token without a user id updates no profile');

-- ---------- as anon ----------
set local role postgres;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is((select count(*)::int from public.service_plans where id = 'netflix-standard-ca-monthly'), 1,
  'anon can read the plan catalog');
select throws_ok($$ select * from public.subscriptions $$, '42501', null, 'anon cannot read subscriptions');
select throws_ok($$ select * from public.profiles $$, '42501', null, 'anon cannot read profiles');
select throws_ok($$ select * from public.entitlements $$, '42501', null, 'anon cannot read entitlements');
select throws_ok($$ select * from public.audit_log $$, '42501', null, 'anon cannot read the audit log');
select throws_ok($$ insert into public.app_config (key, value) values ('x', '1') $$, '42501', null,
  'anon cannot write app_config');

-- ---------- sign-in and account lifecycle (as the auth service) ----------
set local role postgres;
create temp table profiles_before as select count(*)::int as n from public.profiles;
update auth.users set email_confirmed_at = now(), raw_app_meta_data = '{"provider":"apple","providers":["email","apple"]}'
  where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
select is((select count(*)::int from public.profiles), (select n from profiles_before),
  'signing in again or linking a provider adds no profile');
select is((select locale from public.profiles where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 'fr-CA',
  'signing in again keeps the user''s profile settings');

delete from auth.users where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select is((select (select count(*) from public.profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
                + (select count(*) from public.subscriptions where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
                + (select count(*) from public.usage_checkins where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
                + (select count(*) from public.recommendations where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
                + (select count(*) from public.push_tokens where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
                + (select count(*) from public.entitlements where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'))::int,
  0, 'deleting an account removes all of its data');

select * from finish();
rollback;
