-- Supabase refuses an UPDATE without a WHERE, even on a table with one row.
create or replace function public.admin_save_bounty(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare s timestamptz := nullif(p ->> 'starts_at', '')::timestamptz; e timestamptz := nullif(p ->> 'ends_at', '')::timestamptz;
begin
  perform public.assert_admin();
  if (p ->> 'is_published')::boolean and s is null then raise exception 'Set a start time before showing the bounty'; end if;
  if e <= s then raise exception 'The bounty must end after it starts'; end if;
  update public.bounty set is_published = (p ->> 'is_published')::boolean, starts_at = s, ends_at = e,
    report_hours = (p ->> 'report_hours')::int, report_points = (p ->> 'report_points')::int,
    fix_points = (p ->> 'fix_points')::int, minor_points = (p ->> 'minor_points')::int,
    cap = (p ->> 'cap')::int, repo_url = trim(p ->> 'repo_url')
  where id;
end $$;
