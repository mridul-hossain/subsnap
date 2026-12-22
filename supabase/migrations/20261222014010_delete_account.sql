-- In-app account deletion (US-05, App Store 5.1.1(v)). Deletes only the caller, in one transaction:
-- the audit row and the auth user go together, and every user table cascades from auth.users.
create function public.delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.audit_log (user_id, action) values (uid, 'account_deleted');
  delete from auth.users where id = uid;
end;
$$;

-- Supabase grants execute on new functions to anon and authenticated by default; only signed-in users may call it.
revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
