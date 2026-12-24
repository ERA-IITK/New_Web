-- Open pages show announcements at once. Any change sends an empty signal; each page then asks
-- portal_home() as usual, so a scheduled announcement cannot leak through the signal.
create function public.signal_news() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send('{}'::jsonb, 'news', 'portal', true);
  return null;
end $$;
revoke execute on function public.signal_news() from public, anon, authenticated;

create trigger news_changed after insert or update or delete on public.announcements
  for each statement execute function public.signal_news();

-- Signed-in people may listen. There is no insert policy, so nobody can send from a browser.
create policy "signed-in people hear portal signals" on realtime.messages
  for select to authenticated using (extension = 'broadcast' and (select realtime.topic()) = 'portal');

-- Same as before, plus when the next scheduled announcement is due, so pages can fetch it on time.
create or replace function public.portal_home() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); base jsonb := public.portal_home_tasks(); c public.bounty;
begin
  select * into c from public.bounty;
  return base || jsonb_build_object(
    'news', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body,
        'publish_at', a.publish_at, 'is_pinned', a.is_pinned) order by a.is_pinned desc, a.publish_at desc)
      from (select * from public.announcements where publish_at <= now()
        order by is_pinned desc, publish_at desc limit 30) a), '[]'),
    'next_news_at', (select min(publish_at) from public.announcements where publish_at > now()),
    'bounty', case when c.is_published then to_jsonb(c) || jsonb_build_object(
      'counts', public.bounty_counts(uid),
      'earned', least(c.cap, (select coalesce(sum(l.points), 0) from public.bounty_ledger() l where l.user_id = uid)),
      'mine', coalesce((
        select jsonb_agg(jsonb_build_object('id', b.id, 'title', b.title, 'status', b.status, 'note', b.note,
          'is_security', b.is_security, 'created_at', b.created_at, 'duplicate_of', b.duplicate_of,
          'points', (select l.points from public.bounty_ledger() l where l.bug_id = b.id and l.what = 'report'),
          'fixed', exists (select 1 from public.bug_fixes f where f.bug_id = b.id and f.status = 'accepted')) order by b.id desc)
        from public.bugs b where b.user_id = uid), '[]'),
      'my_fixes', coalesce((
        select jsonb_agg(jsonb_build_object('id', f.id, 'bug_id', f.bug_id, 'title', b.title, 'link', f.link,
          'status', f.status, 'reply', f.reply, 'created_at', f.created_at,
          'points', (select l.points from public.bounty_ledger() l where l.bug_id = b.id and l.what = 'fix' and f.status = 'accepted')) order by f.id desc)
        from public.bug_fixes f join public.bugs b on b.id = f.bug_id where f.user_id = uid), '[]'),
      'open', coalesce((
        select jsonb_agg(jsonb_build_object('id', b.id, 'title', b.title, 'steps', b.steps, 'area', b.area,
          'severity', b.severity) order by b.id)
        from public.bugs b where b.status = 'accepted' and not b.is_security
          and not exists (select 1 from public.bug_fixes f where f.bug_id = b.id and f.status = 'accepted')), '[]')) end);
end $$;
