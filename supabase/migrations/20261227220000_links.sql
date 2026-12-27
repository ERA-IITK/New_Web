-- Handed-in links: Google Drive and GitHub only, and reviewers see whether the server could open the link.
alter table public.submissions add column link_checked boolean; -- empty = no link

-- The last link the server opened for each person (supabase/functions/files). Browsers cannot write here.
create table public.link_checks (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  link text not null check (length(link) <= 500),
  checked_at timestamptz not null default now()
);
alter table public.link_checks enable row level security;
revoke all on public.link_checks from public, anon, authenticated;

create function public.link_checked(p_user uuid, p_link text) returns void
language sql security definer set search_path = '' as $$
  insert into public.link_checks (user_id, link) values (p_user, trim(p_link))
  on conflict (user_id) do update set link = excluded.link, checked_at = now();
$$;
revoke execute on function public.link_checked(uuid, text) from public, anon, authenticated;
grant execute on function public.link_checked(uuid, text) to service_role;

-- Same as before, except for the kinds of link and link_checked.
create or replace function public.submit_task(
  p_task int, p_link text default null, p_note text default '',
  p_file_path text default null, p_file_name text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  t public.tasks;
  uid uuid := auth.uid();
  link text := nullif(trim(p_link), '');
  n int;
begin
  -- Locking the person's row keeps two quick clicks from taking the same attempt number.
  perform 1 from public.profiles where id = uid and full_name <> '' and roll_no <> '' for update;
  if not found then raise exception 'Fill in your name and roll number first'; end if;

  select * into t from public.tasks where id = p_task and is_published;
  if not found then raise exception 'This task is not open'; end if;
  if t.kind <> 'review' then raise exception 'Submit this task on Kaggle'; end if;
  if t.deadline < now() then raise exception 'The deadline for this task has passed'; end if;
  if link is null and p_file_path is null then raise exception 'Add a link or a file'; end if;
  -- Before: any link that starts with http(s):// (kept as a backup)
  -- if link is not null and (link !~* '^https?://[^\s]+$' or length(link) > 500) then
  --   raise exception 'The link must start with https://';
  -- end if;
  if link !~* '^https?://(www\.)?(drive\.google|docs\.google|github|gist\.github)\.com/[^\s]+$' then
    raise exception 'Only Google Drive and GitHub links work here. Put your work in one of them and paste that link';
  end if;
  if length(link) > 500 then raise exception 'That link is too long. Copy it again from Drive or GitHub'; end if;
  if length(p_note) > 4000 then raise exception 'Keep the note under 4000 characters'; end if;
  if p_file_path is not null and not exists (
    select 1 from public.uploads u
    where u.path = p_file_path and u.user_id = uid and u.drive_id is not null) then
    raise exception 'The file did not upload. Try again';
  end if;

  select coalesce(max(attempt), 0) + 1 into n
    from public.submissions where task_id = p_task and user_id = uid;
  if n > 20 then raise exception 'You have used all 20 attempts for this task'; end if;

  insert into public.submissions (task_id, user_id, attempt, link, note, file_path, file_name, link_checked)
  values (p_task, uid, n, link, coalesce(trim(p_note), ''), p_file_path, left(p_file_name, 200),
    case when link is not null then exists (
      select 1 from public.link_checks c where c.user_id = uid and c.link = trim(p_link) and c.checked_at > now() - interval '1 hour') end);
end $$;
