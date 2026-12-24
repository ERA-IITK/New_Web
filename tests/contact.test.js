import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { makeDb, addUser, as, rpc } from '../tools/demo/db.js';

let db, admin, asha;
const send = (more = {}) => rpc(db, null, 'send_contact', { p_name: 'Meera', p_email: 'Meera@Example.com', p_message: 'Hello', ...more }, 'anon');

after(() => db.close());
before(async () => {
  db = await makeDb();
  await db.query("insert into public.admins (email) values ('head@iitk.ac.in')");
  [admin, asha] = [await addUser(db, 'head@iitk.ac.in'), await addUser(db, 'asha@iitk.ac.in')];
});

test('anyone can write, only admins can read, mark and delete', async () => {
  await send();
  for (const role of ['anon', 'authenticated']) await assert.rejects(as(db, asha, (tx) => tx.query('select * from public.contact_messages'), role), /permission denied/);
  await assert.rejects(rpc(db, asha, 'admin_mark_message', { p_id: 1, p_done: true }), /Admins only/);
  await assert.rejects(rpc(db, asha, 'admin_delete_message', { p_id: 1 }), /Admins only/);
  await assert.rejects(rpc(db, null, 'admin_delete_message', { p_id: 1 }, 'anon'), /permission denied/);
  const [m] = (await rpc(db, admin, 'admin_data')).messages;
  assert.deepEqual([m.name, m.email, m.message, m.is_done], ['Meera', 'meera@example.com', 'Hello', false]);
  await rpc(db, admin, 'admin_mark_message', { p_id: m.id, p_done: true });
  assert.equal((await rpc(db, admin, 'admin_data')).messages[0].is_done, true);
  await rpc(db, admin, 'admin_delete_message', { p_id: m.id });
  assert.equal((await rpc(db, admin, 'admin_data')).messages.length, 0);
});

test('bad input and floods are refused in plain words', async () => {
  await assert.rejects(send({ p_name: ' ' }), /your name/);
  await assert.rejects(send({ p_email: 'nope' }), /valid email/);
  await assert.rejects(send({ p_message: 'x'.repeat(5001) }), /too long/);
  for (let i = 0; i < 5; i++) await send();
  await assert.rejects(send(), /many messages/);
  for (let i = 0; i < 95; i++) await send({ p_email: `p${i}@example.com` });
  await assert.rejects(send({ p_email: 'new@example.com' }), /many messages/);
  await db.query("update public.contact_messages set created_at = now() - interval '2 hours'");
  await send();
});
