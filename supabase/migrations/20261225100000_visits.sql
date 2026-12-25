-- How many browsers opened the website each day, for Admin > Visitors.
-- Only the totals are kept: no names, no IP addresses, no cookies.
create table public.visits (
  day date primary key, -- the day in India
  visitors int not null default 1
);
alter table public.visits enable row level security;
revoke all on public.visits from anon, authenticated;

-- The website calls this once a day per browser (src/utils/countVisit.js).
-- Anyone may call it, so a script could add fake visitors. The number is a guide, not proof.
create function public.count_visit() returns void
language sql volatile security definer set search_path = '' as $$
  insert into public.visits as v (day) values ((now() at time zone 'Asia/Kolkata')::date)
  on conflict (day) do update set visitors = v.visitors + 1;
$$;

-- The last 30 days, oldest first. Starts at the first day ever counted; later days without visitors are 0.
create function public.admin_visits() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  perform public.assert_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object('day', today - i, 'visitors', coalesce(v.visitors, 0)) order by i desc), '[]')
    from generate_series(0, 29) i left join public.visits v on v.day = today - i
    where today - i >= (select min(day) from public.visits));
end $$;

revoke execute on function public.count_visit(), public.admin_visits() from public, anon, authenticated;
grant execute on function public.count_visit() to anon, authenticated;
grant execute on function public.admin_visits() to authenticated;
