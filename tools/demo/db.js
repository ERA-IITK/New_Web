// Runs the real migration in an in-process Postgres. Used by the tests and by `npm run dev`.
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const root = new URL('../../', import.meta.url);
const sql = (p) => readFile(new URL(p, root), 'utf8');

export async function makeDb({ open = true } = {}) {
  const db = new PGlite();
  await db.exec(await sql('tools/demo/supabase-stub.sql'));
  const dir = 'supabase/migrations/';
  for (const f of (await readdir(new URL(dir, root))).sort()) await db.exec(await sql(dir + f));
  await db.exec(await sql('supabase/seed.sql'));
  if (open) await db.exec('update public.portal_settings set is_open = true where id');
  return db;
}

export async function addUser(db, email) {
  const { rows } = await db.query('insert into auth.users (email) values ($1) returning id', [email]);
  return rows[0].id;
}

/** What Supabase notes down when someone signs in with a code from their email. */
export const typeCode = (db, id, method = 'otp') => db.query('with s as (insert into auth.sessions (user_id) values ($1) returning id) insert into auth.mfa_amr_claims (session_id, authentication_method) select id, $2 from s', [id, method]);

/** Run queries exactly as a signed-in browser would: role + user id, then roll back to superuser. */
export const as = (db, uid, fn, role = 'authenticated') =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('request.uid', $1, true)", [uid ?? '']);
    await tx.exec(`set local role ${role}`);
    return fn(tx);
  });

/** Call a database function with named arguments, like supabase.rpc(). */
export async function rpc(db, uid, name, args = {}, role) {
  if (!/^[a-z_]+$/.test(name)) throw new Error('Bad function name');
  const keys = Object.keys(args);
  if (!keys.every((k) => /^[a-z_]+$/.test(k))) throw new Error('Bad argument name');
  const values = keys.map((k) => (args[k] && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
  const list = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
  const { rows } = await as(db, uid, (tx) => tx.query(`select * from public.${name}(${list})`, values), role);
  const first = rows[0];
  return first && Object.keys(first).length === 1 && name in first ? first[name] : rows;
}
