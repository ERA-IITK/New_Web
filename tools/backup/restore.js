// Turns a backup file into SQL that puts everything back:
//   node tools/backup/restore.js "era-backup 2027-01-05 03.12.json" > restore.sql
// Run the result in the SQL editor of a Supabase project that has all of supabase/migrations.
// It REPLACES the tables in that project. Steps: RECRUITMENT.md, "Backups".
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const name = (s) => `"${s.replaceAll('"', '""')}"`;
const quote = (value) => {
  const text = JSON.stringify(value);
  let tag = '$backup$';
  for (let i = 0; text.includes(tag); i += 1) tag = `$backup${i}$`;
  return `${tag}${text}${tag}::jsonb`;
};

export function restoreSql({ taken_at, tables }) {
  const all = Object.keys(tables).map((t) => `public.${name(t)}`);
  const people = quote(tables.profiles.map(({ id, email, created_at }) => ({ id, email, created_at })));
  const fill = Object.entries(tables).filter(([, rows]) => rows.length).map(([t, rows]) => {
    const columns = [...new Set(rows.flatMap(Object.keys))].map(name).join(', ');
    return `insert into public.${name(t)} (${columns})\n  select ${columns} from jsonb_populate_recordset(null::public.${name(t)}, ${quote(rows)});`;
  });
  return `-- ERA recruitment portal, backup of ${taken_at}. This replaces what is in the tables now.
begin;
set local session_replication_role = replica; -- no triggers and no order to follow while the rows go in
truncate ${all.join(', ')};
delete from auth.users u using jsonb_to_recordset(${people}) p(id uuid, email text) where u.email = p.email and u.id <> p.id;
insert into auth.users (id, email, created_at, updated_at, email_confirmed_at, instance_id, aud, role, raw_app_meta_data,
    raw_user_meta_data, confirmation_token, recovery_token, email_change, email_change_token_new)
  select id, email, created_at, now(), created_at, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    '{"provider": "email", "providers": ["email"]}', '{}', '', '', '', ''
  from jsonb_to_recordset(${people}) p(id uuid, email text, created_at timestamptz) on conflict (id) do nothing;
${fill.join('\n')}
do $$ declare c record; begin -- new rows continue counting after the restored ones
  for c in select attrelid::regclass::text t, attname::text a from pg_attribute join pg_class on oid = attrelid
    where relnamespace = 'public'::regnamespace and attidentity <> ''
  loop
    execute format('select setval(pg_get_serial_sequence(%L, %L), coalesce(max(%I), 0) + 1, false) from %s', c.t, c.a, c.a, c.t);
  end loop;
end $$;
commit;
`;
}

if (process.argv[2] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(restoreSql(JSON.parse(readFileSync(process.argv[2], 'utf8'))));
}
