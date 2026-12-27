-- The few pieces of Supabase the migration relies on, so it can run in PGlite.
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema storage;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, encrypted_password text, created_at timestamptz, updated_at timestamptz,
  email_confirmed_at timestamptz, instance_id uuid, aud text, role text, raw_app_meta_data jsonb, raw_user_meta_data jsonb,
  confirmation_token text, recovery_token text, email_change text, email_change_token_new text);
create table auth.sessions (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users (id) on delete cascade);
create table auth.mfa_amr_claims (id uuid primary key default gen_random_uuid(), session_id uuid references auth.sessions (id) on delete cascade,
  authentication_method text, created_at timestamptz not null default now());
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, unique (bucket_id, name));
alter table storage.objects enable row level security;
create schema realtime;
create table realtime.messages (topic text, extension text, event text, payload jsonb, private boolean);
alter table realtime.messages enable row level security;
create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$;
create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as
  $$ insert into realtime.messages values (topic, 'broadcast', event, payload, private) $$;
grant select, insert on realtime.messages to anon, authenticated;
grant usage on schema public, auth, storage, realtime to anon, authenticated, service_role;
grant select, insert on storage.objects to authenticated;
grant all on storage.objects to service_role;
-- Supabase's own defaults hand every new function to these roles; the migration must undo that.
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
