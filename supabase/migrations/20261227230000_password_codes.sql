-- Changing a password always takes a code from the person's email, for recruits and admins. The page asks for it, and this
-- makes sure of it: Supabase by itself lets anyone change the password on a laptop that signed in less than a day ago.
-- A first password needs nothing more, because the only way in without one is a code.
create function public.password_needs_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from auth.mfa_amr_claims c join auth.sessions s on s.id = c.session_id
    where s.user_id = new.id and c.authentication_method = 'otp' and c.created_at > now() - interval '15 minutes') then
    raise exception 'Your code is too old now. Ask for a new one' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public.password_needs_code() from public, anon, authenticated;

create trigger password_needs_code before update of encrypted_password on auth.users
  for each row when (coalesce(old.encrypted_password, '') <> '' and new.encrypted_password is distinct from old.encrypted_password)
  execute function public.password_needs_code();
