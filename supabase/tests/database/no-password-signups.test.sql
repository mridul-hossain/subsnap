-- No account can have a usable password: the app signs in only with email codes, Apple or Google (ADR-015). A password
-- set by someone else for a victim's email would otherwise survive the victim's later code or Google sign-in
-- (account pre-hijacking). Supabase also gives email-code users a random password, so the password is cleared, not
-- rejected.
begin;
create extension if not exists pgtap with schema extensions;
-- Run as postgres: the hosted CLI login role cannot use the `extensions` schema, where pgTAP lives.
set local role postgres;
set local search_path = public, extensions;
select plan(4);

select lives_ok(
  $$insert into auth.users (id, email, encrypted_password)
    values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'victim@example.test', '$2a$10$abcdefghijklmnopqrstuv')$$,
  'a new user with a password is still created'
);
select is(
  (select encrypted_password from auth.users where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  '',
  'but its password is cleared'
);
update auth.users set encrypted_password = '$2a$10$zyxwvutsrqponmlkjihgfe'
  where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
select is(
  (select encrypted_password from auth.users where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  '',
  'a password set later (re-sign-up of an unconfirmed account) is cleared too'
);
select lives_ok(
  $$insert into auth.users (id, email) values ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'nopass@example.test')$$,
  'a user without a password value is created'
);

select * from finish();
rollback;
