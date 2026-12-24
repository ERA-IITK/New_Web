import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { makeDb, addUser, as, rpc } from '../tools/demo/db.js';

let db, admin, asha, ravi;
const home = (u) => rpc(db, u, 'portal_home');
const report = (u, more = {}) => rpc(db, u, 'report_bug', {
  p_area: 'website', p_title: 'Save button does nothing', p_steps: 'Open the profile page, change the name, press Save.', ...more });
const judge = (id, more = {}) => rpc(db, admin, 'admin_judge_bug', { p_id: id, p_status: 'accepted', ...more });
const bounty = (more = {}) => rpc(db, admin, 'admin_save_bounty', { p: {
  is_published: true, starts_at: new Date(Date.now() - 3600e3).toISOString(), ends_at: null, report_hours: 12,
  report_points: 5, fix_points: 5, minor_points: 1, cap: 30, repo_url: 'https://github.com/x/y', ...more } });
const earned = async (u) => (await home(u)).bounty.earned;

after(() => db.close());
before(async () => {
  db = await makeDb();
  await db.query("insert into public.admins (email) values ('head@iitk.ac.in')");
  [admin, asha, ravi] = await Promise.all(['head', 'asha', 'ravi'].map((n) => addUser(db, `${n}@iitk.ac.in`)));
  for (const [u, n] of [[asha, 'Asha Rao'], [ravi, 'Ravi Jain']]) await rpc(db, u, 'save_profile', { p_full_name: n, p_roll_no: '240001', p_kaggle_username: '' });
});

test('new tables and helpers are closed to the browser; recruits cannot administer', async () => {
  for (const t of ['announcements', 'bounty', 'bugs', 'bug_fixes']) {
    for (const role of ['anon', 'authenticated']) await assert.rejects(as(db, asha, (tx) => tx.query(`select * from public.${t}`), role), /permission denied/);
  }
  for (const f of ['bounty_ledger', 'portal_home_tasks', 'admin_data_tasks']) await assert.rejects(rpc(db, asha, f), /permission denied/);
  await assert.rejects(rpc(db, null, 'portal_home', {}, 'anon'), /permission denied/);
  await assert.rejects(rpc(db, asha, 'admin_data'), /Admins only/);
  await assert.rejects(rpc(db, asha, 'admin_save_news', { p: { title: 'x' } }), /Admins only/);
  await assert.rejects(rpc(db, asha, 'admin_delete_news', { p_id: 1 }), /Admins only/);
  await assert.rejects(rpc(db, asha, 'admin_save_bounty', { p: {} }), /Admins only/);
  await assert.rejects(rpc(db, asha, 'admin_judge_bug', { p_id: 1, p_status: 'accepted' }), /Admins only/);
  await assert.rejects(rpc(db, asha, 'admin_judge_fix', { p_id: 1, p_status: 'accepted' }), /Admins only/);
});

test('announcements: scheduled ones stay hidden, only public ones reach the sign-in page', async () => {
  const post = (p) => rpc(db, admin, 'admin_save_news', { p });
  const later = await post({ title: 'Later', publish_at: new Date(Date.now() + 3600e3).toISOString(), is_public: true });
  await post({ title: 'Members' });
  await post({ title: 'Everyone', is_public: true, is_pinned: true });
  assert.deepEqual((await home(asha)).news.map((n) => n.title), ['Everyone', 'Members']);
  assert.equal((await home(asha)).news[0].by, 'head');
  const open = await rpc(db, null, 'public_news', {}, 'anon');
  assert.deepEqual(open.map((n) => n.title), ['Everyone']);
  assert.ok(!JSON.stringify(open).includes('head'), 'the author is not public');
  await post({ id: later, title: 'Now', publish_at: '' });
  assert.ok((await home(asha)).news.some((n) => n.title === 'Now'));
  await rpc(db, admin, 'admin_delete_news', { p_id: later });
  assert.equal((await home(asha)).news.length, 2);
});

test('live signal: sent on every change, says nothing, and only the database can send it', async () => {
  const sent = async () => (await db.query('select * from realtime.messages')).rows;
  await db.query('delete from realtime.messages');
  const at = new Date(Date.now() + 3600e3).toISOString();
  const id = await rpc(db, admin, 'admin_save_news', { p: { title: 'Secret until later', publish_at: at } });
  assert.deepEqual(await sent(), [{ topic: 'portal', extension: 'broadcast', event: 'news', payload: {}, private: true }]);
  const seen = await home(asha);
  assert.equal(+new Date(seen.next_news_at), +new Date(at));
  assert.ok(!JSON.stringify(seen).includes('Secret'));
  await rpc(db, admin, 'admin_delete_news', { p_id: id });
  assert.equal((await sent()).length, 2);
  assert.equal((await home(asha)).next_news_at, null);

  const hear = (topic, role) => as(db, asha, async (tx) => {
    await tx.query("select set_config('realtime.topic', $1, true)", [topic]);
    return (await tx.query('select * from realtime.messages')).rows.length;
  }, role);
  assert.equal(await hear('portal', 'authenticated'), 2);
  assert.equal(await hear('other', 'authenticated'), 0);
  assert.equal(await hear('portal', 'anon'), 0);
  await assert.rejects(as(db, asha, (tx) => tx.query("insert into realtime.messages (topic, extension) values ('portal', 'broadcast')")), /row-level security/);
});

test('start time is announced before reports open, and the end closes them', async () => {
  assert.equal((await home(asha)).bounty, null, 'hidden until an admin shows it');
  await assert.rejects(bounty({ starts_at: null }), /start time/);
  await bounty({ starts_at: new Date(Date.now() + 86400e3).toISOString() });
  assert.ok((await home(asha)).bounty.starts_at, 'recruits can see when it starts');
  await assert.rejects(report(asha), /not started/);
  await bounty({ starts_at: new Date(Date.now() - 7200e3).toISOString(), ends_at: new Date(Date.now() - 3600e3).toISOString() });
  await assert.rejects(report(asha), /over/);
  await bounty();
});

test('+5 for a report, +5 for the fix, and nothing before review', async () => {
  const id = await report(asha, { p_fix_link: 'https://github.com/x/y/pull/1' });
  assert.equal(await earned(asha), 0);
  const fix = (await rpc(db, admin, 'admin_data')).bugs[0].fixes[0].id;
  await assert.rejects(rpc(db, admin, 'admin_judge_fix', { p_id: fix, p_status: 'accepted' }), /report first/);
  await judge(id);
  assert.equal(await earned(asha), 5);
  await rpc(db, admin, 'admin_judge_fix', { p_id: fix, p_status: 'accepted' });
  assert.equal(await earned(asha), 10);
  await assert.rejects(rpc(db, ravi, 'submit_fix', { p_bug: id, p_link: 'https://x.y/z' }), /already fixed/);
});

test('someone else can fix an accepted bug', async () => {
  const id = await report(asha, { p_title: 'Table is cut off' });
  await assert.rejects(rpc(db, ravi, 'submit_fix', { p_bug: id, p_link: 'https://x.y/z' }), /not open/, 'not accepted yet');
  await judge(id);
  assert.deepEqual((await home(ravi)).bounty.open.map((b) => b.id), [id]);
  await rpc(db, ravi, 'submit_fix', { p_bug: id, p_link: 'https://x.y/z' });
  await assert.rejects(rpc(db, ravi, 'submit_fix', { p_bug: id, p_link: 'https://x.y/z' }), /already waiting/);
  const fix = (await rpc(db, admin, 'admin_data')).bugs.find((b) => b.id === id).fixes[0].id;
  await rpc(db, admin, 'admin_judge_fix', { p_id: fix, p_status: 'accepted' });
  assert.equal(await earned(ravi), 5);
});

test('security bugs stay private and always count; late ordinary reports do not', async () => {
  const [sec, plain] = [await report(ravi, { p_title: 'Can read files', p_security: true }), await report(ravi, { p_title: 'Late report' })];
  await db.query("update public.bugs set created_at = now() + interval '20 hours' where id = any($1)", [[sec, plain]]);
  await judge(sec, { p_security: true });
  await judge(plain);
  assert.equal(await earned(ravi), 10, '5 for the earlier fix, 5 for security, 0 for the late one');
  const seen = await home(asha);
  assert.deepEqual(seen.bounty.open.map((b) => b.id), [plain]);
  assert.ok(!JSON.stringify(seen).includes('Can read files'));
  await assert.rejects(rpc(db, asha, 'submit_fix', { p_bug: sec, p_link: 'https://x.y/z' }), /not open/);
});

test('duplicates, rejections, minor slips and spam', async () => {
  const id = await report(ravi, { p_title: 'Typo on home page' });
  await assert.rejects(judge(id, { p_status: 'duplicate', p_duplicate_of: id }), /earlier report/);
  await assert.rejects(judge(id, { p_status: 'rejected' }), /Say why/);
  await judge(id, { p_status: 'duplicate', p_duplicate_of: 1 });
  assert.equal(await earned(ravi), 10);
  await judge(id, { p_severity: 'minor' });
  assert.equal(await earned(ravi), 11);
  await assert.rejects(report(ravi, { p_steps: 'broken' }), /steps/);
  for (let i = 0; i < 10; i++) await report(ravi, { p_title: `Report ${i} of many` });
  await assert.rejects(report(ravi), /10 reports waiting/);
});

test('points are capped and join the board only after mandatory work is scored', async () => {
  await db.query("update public.bugs set status = 'accepted' where user_id = $1", [ravi]);
  assert.equal(await earned(ravi), 30);
  const rows = async () => (await rpc(db, admin, 'leaderboard')).rows;
  assert.deepEqual(await rows(), [], 'nobody has done the mandatory task');
  await rpc(db, ravi, 'submit_task', { p_task: 3, p_link: 'https://github.com/x/y' });
  assert.equal((await home(ravi)).bounty.counts, false, 'handed in, not scored');
  assert.deepEqual(await rows(), []);
  const sub = (await rpc(db, admin, 'admin_data')).submissions[0];
  await rpc(db, admin, 'admin_review', { p_id: sub.id, p_status: 'reviewed', p_score: 70, p_feedback: '' });
  assert.deepEqual((await rows()).map((r) => [r.name, Number(r.score), Number(r.bugs), r.tasks]), [['Ravi Jain', 100, 30, 1]]);
  assert.equal(Number((await rpc(db, admin, 'leaderboard', { p_task: 3 })).rows[0].score), 70, 'task boards stay pure');
  // the same work handed in after the bounty ended would not count
  await bounty({ ends_at: new Date(Date.now() + 60e3).toISOString() });
  await db.query("update public.submissions set created_at = now() + interval '1 hour'");
  assert.equal((await home(ravi)).bounty.counts, false);
});

// Supabase loads pg-safeupdate for browser calls; the local database does not, so look at the code itself.
test('no function updates or deletes without a WHERE', async () => {
  const { rows } = await db.query("select proname, prosrc from pg_proc where pronamespace = 'public'::regnamespace");
  const bare = rows.flatMap(({ proname, prosrc }) => prosrc.replace(/--.*/g, '').split(';')
    .filter((q) => /\b(update|delete from)\s+public\./i.test(q) && !/\bwhere\b/i.test(q)).map(() => proname));
  assert.ok(rows.length > 20);
  assert.deepEqual(bare, []);
});
