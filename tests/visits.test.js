import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { makeDb, addUser, as, rpc } from '../tools/demo/db.js';

let db, admin, asha;
const visit = (uid = null, role = 'anon') => rpc(db, uid, 'count_visit', {}, role);
const days = () => rpc(db, admin, 'admin_visits');
const india = (ago = 0) => new Date(Date.now() + 5.5 * 3600e3 - ago * 864e5).toISOString().slice(0, 10);

after(() => db.close());
beforeEach(() => db.query('delete from public.visits'));
before(async () => {
  db = await makeDb();
  await db.query("insert into public.admins (email) values ('head@iitk.ac.in')");
  [admin, asha] = [await addUser(db, 'head@iitk.ac.in'), await addUser(db, 'asha@iitk.ac.in')];
});

test('anyone is counted, only admins can see the numbers', async () => {
  await visit();
  await visit(asha, 'authenticated');
  assert.deepEqual(await days(), [{ day: india(), visitors: 2 }]);
  await assert.rejects(rpc(db, asha, 'admin_visits'), /Admins only/);
  await assert.rejects(rpc(db, null, 'admin_visits', {}, 'anon'), /permission denied/);
  for (const role of ['anon', 'authenticated']) {
    await assert.rejects(as(db, asha, (tx) => tx.query('select * from public.visits'), role), /permission denied/);
    await assert.rejects(as(db, asha, (tx) => tx.query('update public.visits set visitors = 999'), role), /permission denied/);
  }
});

test('works while the portal is closed to recruits', async () => {
  await db.query('update public.portal_settings set is_open = false where id');
  await visit();
  assert.equal((await days())[0].visitors, 1);
  await db.query('update public.portal_settings set is_open = true where id');
});

test('nothing counted yet is an empty list', async () => assert.deepEqual(await days(), []));

test('shows 30 days, with 0 for a day without visitors', async () => {
  const past = (ago, n) => db.query('insert into public.visits values ($1, $2)', [india(ago), n]);
  await past(3, 7);
  await visit();
  assert.deepEqual(await days(), [[3, 7], [2, 0], [1, 0], [0, 1]].map(([ago, visitors]) => ({ day: india(ago), visitors })));
  await past(40, 5);
  const list = await days();
  assert.deepEqual([list.length, list[0], list[29]], [30, { day: india(29), visitors: 0 }, { day: india(), visitors: 1 }]);
});

test('a new day starts at midnight in India, whatever clock the server uses', async () => {
  for (const zone of ['UTC', 'America/Los_Angeles', 'Pacific/Auckland']) {
    await db.query(`set time zone '${zone}'`);
    await db.query('delete from public.visits');
    await visit();
    assert.deepEqual(await days(), [{ day: india(), visitors: 1 }], zone);
  }
  await db.query('reset time zone');
});
