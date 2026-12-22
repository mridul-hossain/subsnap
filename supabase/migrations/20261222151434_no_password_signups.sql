-- No account can have a usable password (ADR-015). SubSnap signs in only with email codes, Apple or Google, so a
-- password can only come from someone calling the public sign-up API directly, possibly with another person's email.
-- That password would survive the person's later code or Google sign-in (account pre-hijacking). Supabase gives
-- email-code users a random password internally, so the password is cleared rather than the insert rejected.
create function public.clear_password() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.encrypted_password := '';
  return new;
end;
$$;

revoke all on function public.clear_password() from public, anon, authenticated;

-- Also drops passwords set through the admin API (createUser/updateUser succeed, the password is ignored).
create trigger clear_password before insert or update of encrypted_password on auth.users
  for each row execute function public.clear_password();

-- Accounts that already have a password (none expected) lose it too; the trigger above clears it.
update auth.users set encrypted_password = '' where encrypted_password <> '';
