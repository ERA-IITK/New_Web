import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { makeDb, addUser, rpc } from '../tools/demo/db.js';

let db, head, asha, ravi;
const changes = (who, p_name, p_marks = {}, role) => rpc(db, who, 'portal_changes', { p_name, p_marks }, role);

after(() => db.close());
before(async () => {
  db = await makeDb();
  await db.query("insert into public.admins (email) values ('head@iitk.ac.in')");
  [head, asha, ravi] = [await addUser(db, 'head@iitk.ac.in'), await addUser(db, 'asha@iitk.ac.in'), await addUser(db, 'ravi@iitk.ac.in')];
  await rpc(db, asha, 'save_profile', { p_full_name: 'Asha Rao', p_roll_no: '260101', p_kaggle_username: '' });
  await rpc(db, ravi, 'save_profile', { p_full_name: 'Ravi Kumar', p_roll_no: '260102', p_kaggle_username: '' });
});

test('changes: everything the first time, nothing when nothing happened', async () => {
  for (const [who, name] of [[asha, 'portal_home'], [head, 'portal_home'], [head, 'admin_data']]) {
    const first = await changes(who, name);
    assert.deepEqual(first.data, await rpc(db, who, name));
    assert.deepEqual(Object.keys(first.marks).sort(), Object.keys(first.data).sort());
    assert.deepEqual(await changes(who, name, first.marks), { data: {}, marks: {} });
  }
});

test('changes: only the parts that changed, and together they are the full answer', async () => {
  const home = await changes(asha, 'portal_home'), admin = await changes(head, 'admin_data');
  await rpc(db, asha, 'submit_task', { p_task: 1, p_link: 'https://github.com/asha/work' });

  const next = await changes(asha, 'portal_home', home.marks);
  assert.deepEqual(Object.keys(next.data), ['tasks']);
  assert.deepEqual({ ...home.data, ...next.data }, await rpc(db, asha, 'portal_home'));

  const seen = await changes(head, 'admin_data', admin.marks);
  assert.ok(seen.data.submissions.length === 1 && !('domains' in seen.data));
  assert.deepEqual({ ...admin.data, ...seen.data }, await rpc(db, head, 'admin_data'));

  await db.query("insert into public.announcements (title) values ('Hello')");
  assert.deepEqual(Object.keys((await changes(asha, 'portal_home', { ...home.marks, ...next.marks })).data), ['news']);
  // Something that becomes empty is a change too.
  const full = await changes(asha, 'portal_home');
  await db.query('delete from public.announcements');
  assert.deepEqual((await changes(asha, 'portal_home', full.marks)).data, { news: [] });
});

test("changes: someone else's marks, broken marks and no marks still give your own data", async () => {
  const hers = await changes(asha, 'portal_home');
  const his = await changes(ravi, 'portal_home', hers.marks);
  assert.equal(his.data.me.full_name, 'Ravi Kumar');
  assert.deepEqual({ ...hers.data, ...his.data }, await rpc(db, ravi, 'portal_home'));
  for (const marks of [null, [], { me: 5, tasks: null, nonsense: 'x' }]) {
    assert.deepEqual((await changes(ravi, 'portal_home', marks)).data, await rpc(db, ravi, 'portal_home'));
  }
});

test('changes: shows nobody anything new', async () => {
  await assert.rejects(changes(asha, 'admin_data'), /Admins only/);
  await assert.rejects(changes(null, 'portal_home', {}, 'anon'), /permission denied/);
  await assert.rejects(changes(null, 'portal_home'), /Not signed in/);
  for (const name of ['admin_data_messages', 'backup', '', null]) await assert.rejects(changes(head, name), /Nothing by that name/);
  await db.exec('update public.portal_settings set is_open = false');
  await assert.rejects(changes(asha, 'portal_home'), (e) => e.code === '42501');
  assert.equal((await changes(head, 'portal_home')).data.is_open, false);
  await db.exec('update public.portal_settings set is_open = true');
});
