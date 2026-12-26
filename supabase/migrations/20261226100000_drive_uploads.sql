-- Files recruits hand in now go straight to Google Drive (supabase/functions/files), not to Supabase's 1 GB.
-- This table remembers which Drive file belongs to whom. drive_id stays empty until the file has really arrived.
create table public.uploads (
  path text primary key, -- person/task/time.pdf, the same names as before
  user_id uuid not null references public.profiles (id) on delete cascade,
  drive_id text unique,
  created_at timestamptz not null default now()
);
create index uploads_user on public.uploads (user_id);
alter table public.uploads enable row level security;
revoke all on public.uploads from anon, authenticated;

-- Asked before a file is sent. 40 files a person, and an upload that never finished stops counting after a day.
create function public.upload_start(p_task int, p_ext text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  t public.tasks;
  uid uuid := auth.uid();
  who text;
  new_path text;
begin
  -- Locking the person's row keeps two quick clicks from passing the limit together.
  select split_part(email, '@', 1) into who from public.profiles
    where id = uid and full_name <> '' and roll_no <> '' for update;
  if not found then raise exception 'Fill in your name and roll number first'; end if;
  select * into t from public.tasks where id = p_task and is_published;
  if not found then raise exception 'This task is not open'; end if;
  if t.kind <> 'review' then raise exception 'Submit this task on Kaggle'; end if;
  if t.deadline < now() then raise exception 'The deadline for this task has passed'; end if;
  if p_ext is null or p_ext not in ('pdf', 'zip', 'png', 'jpg', 'jpeg') then
    raise exception 'Files must be PDF, ZIP, PNG or JPG';
  end if;
  if (select count(*) from public.uploads
      where user_id = uid and (drive_id is not null or created_at > now() - interval '1 day')) >= 40 then
    raise exception 'You have used all 40 file uploads. Paste a link instead';
  end if;
  new_path := format('%s/%s/%s.%s', uid, p_task, (extract(epoch from clock_timestamp()) * 1000)::bigint, p_ext);
  insert into public.uploads (path, user_id) values (new_path, uid);
  return jsonb_build_object('path', new_path, 'label', -- the label starts the name in Drive
    who || ' - ' || (select name from public.domains where id = t.domain_id));
end $$;

-- Only the function may say that a file has arrived, after looking in Drive.
create function public.upload_finish(p_user uuid, p_path text, p_drive_id text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.uploads set drive_id = p_drive_id
    where path = p_path and user_id = p_user and (drive_id is null or drive_id = p_drive_id);
  if not found then raise exception 'The file did not upload. Try again'; end if;
end $$;

-- Recruits open their own files, admins open all.
create function public.upload_drive_id(p_path text) returns text
language sql stable security definer set search_path = '' as $$
  select drive_id from public.uploads
    where path = p_path and (user_id = auth.uid() or public.is_admin());
$$;

revoke execute on function public.upload_start(int, text), public.upload_finish(uuid, text, text),
  public.upload_drive_id(text) from public, anon, authenticated;
grant execute on function public.upload_start(int, text), public.upload_drive_id(text) to authenticated;
grant execute on function public.upload_finish(uuid, text, text) to service_role;

-- Same as before, except where it looks for the file.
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
  if link is not null and (link !~* '^https?://[^\s]+$' or length(link) > 500) then
    raise exception 'The link must start with https://';
  end if;
  if length(p_note) > 4000 then raise exception 'Keep the note under 4000 characters'; end if;
  -- Before, with Supabase Storage (kept as a backup):
  -- if p_file_path is not null and not exists (
  --   select 1 from storage.objects o
  --   where o.bucket_id = 'submissions' and o.name = p_file_path
  --     and starts_with(p_file_path, uid || '/')) then
  if p_file_path is not null and not exists (
    select 1 from public.uploads u
    where u.path = p_file_path and u.user_id = uid and u.drive_id is not null) then
    raise exception 'The file did not upload. Try again';
  end if;

  select coalesce(max(attempt), 0) + 1 into n
    from public.submissions where task_id = p_task and user_id = uid;
  if n > 20 then raise exception 'You have used all 20 attempts for this task'; end if;

  insert into public.submissions (task_id, user_id, attempt, link, note, file_path, file_name)
  values (p_task, uid, n, link, coalesce(trim(p_note), ''), p_file_path, left(p_file_name, 200));
end $$;

-- Nothing goes into Supabase Storage any more. To go back, create the policy again:
-- create policy "recruits upload to their own folder" on storage.objects
--   for insert to authenticated
--   with check (bucket_id = 'submissions' and public.can_upload(name));
drop policy "recruits upload to their own folder" on storage.objects;
