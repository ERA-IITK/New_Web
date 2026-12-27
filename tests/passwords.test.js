import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { makeDb, addUser, rpc, typeCode } from '../tools/demo/db.js';

let db, asha;
const has = async (id) => (await rpc(db, id, 'portal_home')).me.has_password;
const stored = async (id) => (await db.query('select encrypted_password as p from auth.users where id = $1', [id])).rows[0].p;
const set = (id, text) => db.query('update auth.users set encrypted_password = $2 where id = $1', [id, text]);

after(() => db.close());
before(async () => { db = await makeDb(); asha = await addUser(db, 'asha@iitk.ac.in'); });

test('passwords: one that comes before the code is dropped', async () => {
  const { rows } = await db.query("insert into auth.users (email, encrypted_password) values ('victim@iitk.ac.in', 'chosen by a stranger') returning id");
  assert.equal(await stored(rows[0].id), '');
  await set(rows[0].id, 'again, still before the code'); // Supabase does not do this, but it must not count as chosen
  assert.equal(await has(rows[0].id), false);
});

test('passwords: the portal knows who still has to choose one', async () => {
  assert.equal(await has(asha), false);
  await db.query('update auth.users set email_confirmed_at = now() where id = $1', [asha]);
  assert.equal(await has(asha), false);
  await set(asha, 'hash one');
  assert.equal(await stored(asha), 'hash one');
  assert.equal(await has(asha), true);
  await typeCode(db, asha);
  await set(asha, 'hash two'); // changing it, and saving a profile, keep it that way
  await rpc(db, asha, 'save_profile', { p_full_name: 'Asha Rao', p_roll_no: '260101', p_kaggle_username: '' });
  assert.equal(await has(asha), true);
});

test('passwords: changing one takes a code from the last 15 minutes, for admins too', async () => {
  await db.query("insert into public.admins (email) values ('boss@iitk.ac.in')");
  for (const email of ['ravi@iitk.ac.in', 'boss@iitk.ac.in']) {
    const id = await addUser(db, email), other = await addUser(db, `friend-of-${email}`);
    await db.query('update auth.users set email_confirmed_at = now() where id = $1', [id]);
    await set(id, 'first'); // nobody gets in without a password except by a code, so the first one needs no other
    const refused = async () => { await assert.rejects(set(id, 'changed'), /Ask for a new one/); assert.equal(await stored(id), 'first'); };
    await refused();
    await typeCode(db, id, 'password'); // signed in just now, but with the password
    await typeCode(db, other); // someone else's code
    await refused();
    await typeCode(db, id);
    await db.query("update auth.mfa_amr_claims set created_at = now() - interval '16 minutes'");
    await refused();
    await typeCode(db, id);
    await set(id, 'changed');
    assert.equal(await stored(id), 'changed');
    await db.query("update auth.mfa_amr_claims set created_at = now() - interval '1 day'");
    await db.query('update auth.users set encrypted_password = encrypted_password, updated_at = now() where id = $1', [id]); // Supabase saving other things
  }
});

test('passwords: never part of what the portal sends or backs up', async () => {
  await db.query("insert into public.admins (email) values ('head@iitk.ac.in')");
  const head = await addUser(db, 'head@iitk.ac.in');
  const all = [await rpc(db, asha, 'portal_home'), await rpc(db, head, 'admin_data'), (await db.query('select * from public.profiles')).rows];
  assert.doesNotMatch(JSON.stringify(all), /hash two/);
  await assert.rejects(rpc(db, asha, 'password_chosen'), /permission denied|trigger/);
});
