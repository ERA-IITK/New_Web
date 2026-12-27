-- Codes by email are for signing up and for forgotten passwords. After that people use a password,
-- so admins get in even when no email arrives.
alter table public.profiles add column has_password boolean not null default false;

-- As before, plus the first line: nobody owns an address until its code was typed in, so a password that came
-- with the request (or the random one Supabase fills in) is dropped. Otherwise a stranger could register someone's
-- address with a password of their own and wait for that person to confirm it.
create or replace function public.require_iitk_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.encrypted_password := ''; end if;
  if new.email is null or lower(new.email) !~ '^[a-z0-9._-]+@iitk\.ac\.in$' then
    raise exception 'Only @iitk.ac.in accounts can sign in' using errcode = '42501';
  end if;
  if not public.portal_open() and not exists (select 1 from public.admins where email = lower(new.email)) then
    raise exception 'Recruitment is not open yet' using errcode = '42501';
  end if;
  return new;
end $$;

-- The portal asks everyone without a password to choose one.
create function public.password_chosen() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set has_password = true where id = new.id;
  return new;
end $$;
revoke execute on function public.password_chosen() from public, anon, authenticated;

create trigger password_chosen after update of encrypted_password on auth.users
  for each row when (new.encrypted_password is distinct from old.encrypted_password
    and coalesce(new.encrypted_password, '') <> '' and new.email_confirmed_at is not null)
  execute function public.password_chosen();
