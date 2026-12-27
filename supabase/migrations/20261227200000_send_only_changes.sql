-- Open pages ask again every minute or two. Most of the time nothing has changed, and sending everything again
-- would use up Supabase's monthly 5 GB. The page now says what it has (a fingerprint for each part), and gets
-- only the parts that differ. Runs with the caller's own rights, so it shows nobody anything new.
create function public.portal_changes(p_name text, p_marks jsonb default '{}') returns jsonb
language plpgsql stable set search_path = '' as $$
declare everything jsonb;
begin
  if p_name = 'portal_home' then everything := public.portal_home();
  elsif p_name = 'admin_data' then everything := public.admin_data();
  else raise exception 'Nothing by that name';
  end if;
  return (
    select jsonb_build_object(
      'data', coalesce(jsonb_object_agg(x.part, x.value) filter (where x.mark is distinct from p_marks ->> x.part), '{}'),
      'marks', coalesce(jsonb_object_agg(x.part, x.mark) filter (where x.mark is distinct from p_marks ->> x.part), '{}'))
    from (select e.key as part, e.value, md5(e.value::text) as mark from jsonb_each(everything) e) x);
end $$;

revoke execute on function public.portal_changes(text, jsonb) from public, anon, authenticated;
grant execute on function public.portal_changes(text, jsonb) to authenticated;
