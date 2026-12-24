import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { makeDb, addUser, as, rpc } from '../tools/demo/db.js';

let db, admin, asha, ravi, meera;
const rows = (...list) => list.map(([team_id, team_name, score, ...members], i) => ({ team_id, rank: i + 1, team_name, score, members }));
const store = (slug, r, err = null) => rpc(db, null, 'kaggle_store', { p_task: 4, p_slug: slug, p_rows: r, p_error: err }, 'service_role');
const home = (u) => rpc(db, u, 'portal_home');
const board = (u, t = null) => rpc(db, u, 'leaderboard', { p_task: t });
const send = (u, t, link = 'https://github.com/x/y') => rpc(db, u, 'submit_task', { p_task: t, p_link: link });
const task = (h, id) => h.tasks.find((t) => t.id === id);

after(() => db.close());
before(async () => {
  db = await makeDb();
  await db.query("insert into public.admins (email) values ('head@iitk.ac.in')");
  [admin, asha, ravi, meera] = await Promise.all(['head', 'asha', 'ravi', 'meera'].map((n) => addUser(db, `${n}@iitk.ac.in`)));
  await db.query("update public.tasks set kaggle_slug = 'era-ball', is_published = true where id = 4");
});

test('only iitk.ac.in mailboxes can sign up', async () => {
  for (const e of ['a@gmail.com', 'a@iitk.ac.in.evil.com', 'a+2@iitk.ac.in', 'a@cse.iitk.ac.in', 'x@evil.com@iitk.ac.in', null]) {
    await assert.rejects(addUser(db, e), /iitk/, String(e));
  }
  await assert.rejects(db.query("update auth.users set email = 'a@gmail.com' where id = $1", [asha]), /iitk/);
});

test('no table or internal function is reachable from the browser', async () => {
  for (const role of ['anon', 'authenticated']) {
    for (const t of ['admins', 'profiles', 'domains', 'tasks', 'submissions', 'kaggle_rows']) {
      await assert.rejects(as(db, asha, (tx) => tx.query(`select * from public.${t}`), role), /permission denied/);
    }
    await assert.rejects(rpc(db, asha, 'kaggle_store', { p_task: 4, p_slug: 'era-ball', p_rows: [] }, role), /permission denied/);
    await assert.rejects(rpc(db, asha, 'task_done', { p_user: ravi }, role), /permission denied/);
  }
  await assert.rejects(rpc(db, null, 'portal_home', {}, 'anon'), /permission denied/);
});

test('recruits cannot use admin functions', async () => {
  await assert.rejects(rpc(db, asha, 'admin_data'), /Admins only/);
  await assert.rejects(rpc(db, asha, 'admin_attempts', { p_user: ravi, p_task: 1 }), /Admins only/);
  await assert.rejects(rpc(db, asha, 'admin_review', { p_id: 1, p_status: 'reviewed', p_score: 100, p_feedback: '' }), /Admins only/);
  await assert.rejects(rpc(db, asha, 'admin_save_domain', { p: { name: 'x' } }), /Admins only/);
  await assert.rejects(rpc(db, asha, 'admin_set_admin', { p_email: 'asha@iitk.ac.in', p_on: true }), /Admins only/);
});

test('profile is required before submitting, and Kaggle names are unique', async () => {
  await assert.rejects(send(asha, 3), /name and roll/);
  await rpc(db, asha, 'save_profile', { p_full_name: 'Asha Rao', p_roll_no: '240001', p_kaggle_username: ' AshaR ' });
  await rpc(db, ravi, 'save_profile', { p_full_name: 'Ravi Jain', p_roll_no: '240002', p_kaggle_username: 'ravi' });
  await rpc(db, meera, 'save_profile', { p_full_name: 'Meera Iyer', p_roll_no: '240003', p_kaggle_username: '' });
  await assert.rejects(rpc(db, meera, 'save_profile', { p_full_name: 'Meera Iyer', p_roll_no: '240003', p_kaggle_username: 'ashar' }), /already linked/);
  assert.equal((await home(asha)).me.kaggle_username, 'ashar');
});

test('submissions are checked', async () => {
  await assert.rejects(send(asha, 3, 'javascript:alert(1)'), /https/);
  await assert.rejects(send(asha, 3, ''), /link or a file/);
  await assert.rejects(send(asha, 4), /on Kaggle/);
  await assert.rejects(rpc(db, asha, 'submit_task', { p_task: 1, p_file_path: `${ravi}/1/a.pdf`, p_file_name: 'a.pdf' }), /did not upload/);
  await db.query("update public.tasks set deadline = now() - interval '1 minute' where id = 1");
  await assert.rejects(send(asha, 1), /deadline/);
  await db.query('update public.tasks set deadline = null where id = 1');
});

test('storage: own folder only, admin reads all', async () => {
  const put = (u, name) => as(db, u, (tx) => tx.query("insert into storage.objects (bucket_id, name) values ('submissions', $1)", [name]));
  const see = async (u) => (await as(db, u, (tx) => tx.query('select name from storage.objects'))).rows.length;
  await put(ravi, `${ravi}/1/a.pdf`);
  await assert.rejects(put(asha, `${ravi}/1/b.pdf`), /row-level security/);
  assert.deepEqual([await see(ravi), await see(asha), await see(admin)], [1, 0, 1]);
  await rpc(db, ravi, 'submit_task', { p_task: 1, p_file_path: `${ravi}/1/a.pdf`, p_file_name: 'a.pdf' });
  await assert.rejects(rpc(db, asha, 'submit_task', { p_task: 1, p_file_path: `${ravi}/1/a.pdf`, p_file_name: 'a.pdf' }), /did not upload/);
});

test('leaderboard opens only when every mandatory task is done', async () => {
  assert.deepEqual(await board(asha), { locked: true });
  await send(asha, 3);
  assert.deepEqual(await board(asha), { locked: true }, 'Kaggle task still missing');
  assert.deepEqual(await board(asha, 4), { locked: true });
  await store('era-ball', rows([11, 'Baseline', '0.99'], [12, 'asha team', '0.91', 'ashar'], [13, 'ravi', '0.80', 'ravi']));
  assert.equal((await home(asha)).unlocked, true);
  assert.equal((await board(asha)).locked, false);
  assert.deepEqual(await board(ravi), { locked: true }, 'ravi has not done task 3');
  assert.equal((await board(admin)).locked, false, 'admins always see it');
});

test('sending work back locks it again until resubmitted', async () => {
  const sub = (await rpc(db, admin, 'admin_data')).submissions.find((s) => s.user_id === asha);
  await assert.rejects(rpc(db, admin, 'admin_review', { p_id: sub.id, p_status: 'reviewed', p_score: 101, p_feedback: '' }), /between 0 and 100/);
  await rpc(db, admin, 'admin_review', { p_id: sub.id, p_status: 'returned', p_score: null, p_feedback: 'Repo is private' });
  let h = await home(asha);
  assert.equal(h.unlocked, false);
  assert.equal(task(h, 3).attempts[0].feedback, 'Repo is private');
  await send(asha, 3);
  h = await home(asha);
  assert.equal(h.unlocked, true);
  assert.equal(task(h, 3).attempts.length, 2);
});

test('Kaggle board matches Kaggle: same order, ranks and score text', async () => {
  const b = await board(asha, 4);
  assert.deepEqual(b.rows.map((r) => [r.rank, r.team, r.score, r.name, r.me]), [
    [1, 'Baseline', '0.99', 'Baseline', false],
    [2, 'asha team', '0.91', 'Asha Rao', true],
    [3, 'ravi', '0.80', 'Ravi Jain', false]]);
  await store('era-ball', rows([13, 'ravi', '0.95', 'ravi'], [12, 'asha team', '0.91', 'ashar']));
  assert.deepEqual((await board(asha, 4)).rows.map((r) => r.team), ['ravi', 'asha team']);
});

test('a failed sync keeps the last good board; a stale one is ignored', async () => {
  await store('era-ball', null, 'Kaggle answered 500');
  assert.equal((await board(asha, 4)).rows.length, 2);
  await store('some-other-comp', rows([99, 'wrong', '1']));
  assert.equal((await board(asha, 4)).rows.length, 2);
  const t = (await rpc(db, admin, 'admin_data')).domains.find((d) => d.id === 4).task;
  assert.equal(t.kaggle_error, 'Kaggle answered 500');
});

test('overall board adds graded points and Kaggle points', async () => {
  const sub = (await rpc(db, admin, 'admin_data')).submissions.find((s) => s.user_id === asha);
  await rpc(db, admin, 'admin_review', { p_id: sub.id, p_status: 'reviewed', p_score: 80, p_feedback: '' });
  const { rows: r } = await board(asha);
  // asha: 80 + rank 2 of 2 = 50.   ravi: rank 1 of 2 = 100, task 1 not graded yet
  assert.deepEqual(r.map((x) => [x.rank, x.name, Number(x.score), x.tasks]), [[1, 'Asha Rao', 130, 2], [2, 'Ravi Jain', 100, 1]]);
  assert.ok(!JSON.stringify(r).includes('@'), 'no emails on the board');
});

test('one Kaggle fetch per minute, whoever asks', async () => {
  const claim = () => rpc(db, null, 'kaggle_claim', { p_task: 4, p_min_age_seconds: 55 }, 'service_role');
  assert.equal((await claim()).length, 1);
  assert.equal((await claim()).length, 0);
});

test('one task per domain; changing the competition clears the old board', async () => {
  await assert.rejects(db.query("insert into public.tasks (domain_id, title) values (1, 'second')"), /unique/);
  const d = (await rpc(db, admin, 'admin_data')).domains.find((x) => x.id === 4);
  await rpc(db, admin, 'admin_save_domain', { p: d });
  assert.equal((await board(admin, 4)).rows.length, 2, 'unchanged slug keeps the board');
  await rpc(db, admin, 'admin_save_domain', { p: { ...d, task: { ...d.task, kaggle_slug: 'era-ball-2' } } });
  assert.equal((await board(admin, 4)).rows.length, 0);
  await assert.rejects(rpc(db, admin, 'admin_save_domain', { p: { ...d, task: { ...d.task, kaggle_slug: '' } } }), /Kaggle competition link/);
  const id = await rpc(db, admin, 'admin_save_domain', { p: { name: 'Controls', task: { title: 'Tune it', kind: 'review', is_mandatory: false, is_published: false, max_points: 50 } } });
  assert.equal(id, 5);
});

test('admins: add, remove, but never yourself', async () => {
  await rpc(db, admin, 'admin_set_admin', { p_email: 'Meera@iitk.ac.in', p_on: true });
  assert.equal(await rpc(db, meera, 'is_admin'), true);
  await assert.rejects(rpc(db, meera, 'admin_set_admin', { p_email: 'meera@iitk.ac.in', p_on: false }), /another admin/);
  await rpc(db, admin, 'admin_set_admin', { p_email: 'meera@iitk.ac.in', p_on: false });
  assert.equal(await rpc(db, meera, 'is_admin'), false);
});
