-- In-app account deletion (US-05, App Store 5.1.1(v)): public.delete_account() removes only the caller.
begin;
create extension if not exists pgtap with schema extensions;
-- Run as postgres: the hosted CLI login role cannot use the `extensions` schema, where pgTAP lives.
set local role postgres;
set local search_path = public, extensions;
select plan(11);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a@example.test'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b@example.test');
insert into public.services_catalog (id, name, category) values ('netflix', 'Netflix', 'streaming-video')
  on conflict (id) do nothing; -- the seed may already hold it
insert into public.subscriptions (id, user_id, service_id, amount_cents, currency, cycle, next_renewal, billing_anchor) values
  ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'netflix', 1899, 'CAD', 'monthly', '2027-01-05', '2026-12-01'),
  ('22222222-2222-2222-2222-222222222222', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'netflix', 1899, 'CAD', 'monthly', '2027-01-05', '2026-12-01');

select is(has_function_privilege('anon', 'public.delete_account()', 'execute'), false,
  'anon cannot call delete_account');
select is(has_function_privilege('authenticated', 'public.delete_account()', 'execute'), true,
  'a signed-in user can call delete_account');
select is((select prosecdef and proconfig @> array['search_path=""'] from pg_proc
           where oid = 'public.delete_account()'::regprocedure), true,
  'delete_account is security definer with an empty search_path');

-- A token without a user id must not delete anything.
set local role authenticated;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select throws_ok('select public.delete_account()', '42501', null, 'a token without a user id is refused');

-- User A deletes their own account.
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select lives_ok('select public.delete_account()', 'user A deletes their account');
-- The old access token still works until it expires: a retry must not log a second deletion.
select lives_ok('select public.delete_account()', 'a retry with the old token does nothing');
set local role postgres;

select is((select count(*)::int from auth.users where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 0,
  'the auth user is gone');
select is((select count(*)::int from public.profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
        + (select count(*)::int from public.subscriptions where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 0,
  'their profile and subscriptions are gone');
select is((select count(*)::int from public.audit_log
           where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and action = 'account_deleted'), 1,
  'one account_deleted audit row is written');
select is((select count(*)::int from auth.users where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 1,
  'other users are untouched');
select is((select count(*)::int from public.subscriptions where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 1,
  'other users keep their data');

select * from finish();
rollback;
