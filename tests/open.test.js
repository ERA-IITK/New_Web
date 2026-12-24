import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { makeDb, addUser, rpc } from '../tools/demo/db.js';

let db, head;
after(() => db.close());
before(async () => {
  db = await makeDb({ open: false });
  await db.query("insert into public.admins (email) values ('head@iitk.ac.in')");
  head = await addUser(db, 'Head@iitk.ac.in');
});

test('a new portal is closed: only admins get an account', async () => {
  assert.equal(await rpc(db, null, 'portal_open', {}, 'anon'), false);
  await assert.rejects(addUser(db, 'asha@iitk.ac.in'), /not open yet/);
  assert.equal((await rpc(db, head, 'portal_home')).is_open, false);
});

test('announcements stay private while closed', async () => {
  await rpc(db, head, 'admin_save_news', { p: { title: 'Hello', body: 'World', is_public: true } });
  assert.deepEqual(await rpc(db, null, 'public_news', {}, 'anon'), []);
});

test('only an admin opens it, and closing it shuts recruits out again', async () => {
  await assert.rejects(rpc(db, null, 'admin_set_open', { p_open: true }, 'anon'), /permission denied/);
  await rpc(db, head, 'admin_set_open', { p_open: true });
  assert.equal((await rpc(db, null, 'public_news', {}, 'anon')).length, 1);
  const asha = await addUser(db, 'asha@iitk.ac.in');
  assert.equal((await rpc(db, asha, 'portal_home')).is_open, true);
  await assert.rejects(rpc(db, asha, 'admin_set_open', { p_open: false }), /Admins only/);
  await rpc(db, head, 'admin_set_open', { p_open: false });
  await assert.rejects(rpc(db, asha, 'portal_home'), /not open yet/);
  await assert.rejects(rpc(db, asha, 'portal_home_data'), /permission denied/);
  await assert.rejects(rpc(db, asha, 'public_news_data'), /permission denied/);
});
