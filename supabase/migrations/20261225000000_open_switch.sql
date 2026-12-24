-- The portal is closed until an admin opens it. While closed, only admins can get an account or see anything.
create table public.portal_settings ( -- exactly one row
  id boolean primary key default true check (id),
  is_open boolean not null default false
);
insert into public.portal_settings default values;
alter table public.portal_settings enable row level security;
revoke all on public.portal_settings from anon, authenticated;

create function public.portal_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select is_open from public.portal_settings;
$$;

-- Runs when someone asks for their first code, so a stranger never gets an account while we are closed.
create or replace function public.require_iitk_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is null or lower(new.email) !~ '^[a-z0-9._-]+@iitk\.ac\.in$' then
    raise exception 'Only @iitk.ac.in accounts can sign in' using errcode = '42501';
  end if;
  if not public.portal_open() and not exists (select 1 from public.admins where email = lower(new.email)) then
    raise exception 'Recruitment is not open yet' using errcode = '42501';
  end if;
  return new;
end $$;

-- Recruits who joined earlier are kept out too if the portal is closed again.
alter function public.portal_home() rename to portal_home_data;
create function public.portal_home() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.portal_open() and not public.is_admin() then
    raise exception 'Recruitment is not open yet' using errcode = '42501';
  end if;
  return public.portal_home_data() || jsonb_build_object('is_open', public.portal_open());
end $$;

alter function public.public_news() rename to public_news_data;
create function public.public_news() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.portal_open() then public.public_news_data() else '[]'::jsonb end;
$$;

create function public.admin_set_open(p_open boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  update public.portal_settings set is_open = p_open where id;
end $$;

revoke execute on function public.portal_open(), public.portal_home(), public.portal_home_data(),
  public.public_news(), public.public_news_data(), public.admin_set_open(boolean) from public, anon, authenticated;
grant execute on function public.portal_open(), public.public_news() to anon, authenticated;
grant execute on function public.portal_home(), public.admin_set_open(boolean) to authenticated;
