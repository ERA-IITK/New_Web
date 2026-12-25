-- Everything the nightly backup needs in one answer: every row of every table, and the names of the uploaded files.
-- New tables are included without changing this. Only the server may call it (supabase/functions/backup).
create function public.backup_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t text; content jsonb; tables jsonb := '{}';
begin
  for t in select relname from pg_catalog.pg_class
    where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x', t) into content;
    tables := tables || jsonb_build_object(t, content);
  end loop;
  return jsonb_build_object('taken_at', now(), 'tables', tables, 'files',
    (select coalesce(jsonb_agg(name order by name), '[]') from storage.objects where bucket_id = 'submissions'));
end $$;
revoke execute on function public.backup_data() from public, anon, authenticated;
grant execute on function public.backup_data() to service_role;
