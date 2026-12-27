// Links recruits hand in: Drive and GitHub only, opened by the server like a stranger would.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { makeDb, addUser, rpc } from '../tools/demo/db.js';
import { files } from '../supabase/functions/files/files.js';
import { checkLink, readLink } from '../supabase/functions/files/link.js';

const ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345', DRIVE = 'https://drive.google.com';
let db, asha, ravi, admin;
const answer = (status, location) => async () => new Response(null, { status, headers: location ? { location } : {} });
const client = (uid, role) => ({ rpc: (name, args) => rpc(db, uid, name, args, role).then((data) => ({ data }), (error) => ({ error })) });
const call = async (uid, link, fetch) => {
  const res = await files(new Request('https://x/files', { method: 'POST', headers: uid ? { authorization: `Bearer ${uid}` } : {}, body: JSON.stringify({ check: link }) }),
    { drive: {}, server: client(null, 'service_role'), signIn: async (id) => ({ id, person: client(id) }), fetch });
  return { status: res.status, ...await res.json() };
};
const submit = (uid, link, task = 1) => rpc(db, uid, 'submit_task', { p_task: task, p_link: link });
const inReview = async (uid, task = 1) => (await rpc(db, admin, 'admin_data')).submissions.find((s) => s.user_id === uid && s.task_id === task).link_checked;

after(() => db.close());
before(async () => {
  db = await makeDb();
  await db.query("insert into public.admins (email) values ('head@iitk.ac.in')");
  await db.query('update public.tasks set is_published = true where id in (1, 2)');
  [asha, ravi, admin] = [await addUser(db, 'asha@iitk.ac.in'), await addUser(db, 'ravi@iitk.ac.in'), await addUser(db, 'head@iitk.ac.in')];
  for (const u of [asha, ravi]) await rpc(db, u, 'save_profile', { p_full_name: 'A Name', p_roll_no: '260101', p_kaggle_username: '' });
});

test('every way people copy a Drive or GitHub link is understood', () => {
  for (const [link, address] of [
    [`${DRIVE}/file/d/${ID}/view?usp=sharing`, `${DRIVE}/file/d/${ID}/view`],
    [`  ${DRIVE}/file/d/${ID}/view?usp=drive_link&resourcekey=0-abc `, `${DRIVE}/file/d/${ID}/view?resourcekey=0-abc`],
    [`${DRIVE}/drive/u/1/folders/${ID}?usp=sharing`, `${DRIVE}/drive/folders/${ID}`],
    [`${DRIVE}/drive/mobile/folders/${ID}`, `${DRIVE}/drive/folders/${ID}`],
    [`${DRIVE}/open?id=${ID}&usp=drive_fs`, `${DRIVE}/open?id=${ID}`],
    [`https://docs.google.com/document/d/${ID}/edit?tab=t.0`, `${DRIVE}/file/d/${ID}/view`],
    [`https://docs.google.com/spreadsheets/u/0/d/${ID}/edit#gid=0`, `${DRIVE}/file/d/${ID}/view`],
    ['https://github.com/asha/work', 'https://github.com/asha/work'],
    ['http://www.github.com/asha/work.git', 'https://github.com/asha/work.git'],
    ['https://github.com/asha/work/tree/main/src?tab=readme#top', 'https://github.com/asha/work/tree/main/src'],
    ['https://gist.github.com/asha/0123456789abcdef', 'https://gist.github.com/asha/0123456789abcdef'],
  ]) assert.deepEqual(readLink(link), { address }, link);
});

test('other sites and links without any work behind them are refused, here and in the database', async () => {
  const strangers = ['https://dropbox.com/s/x', 'https://cad.onshape.com/documents/x', 'https://github.com.evil.example/a/b', 'https://evil.example/github.com/a/b',
    'https://github.com@evil.example/a/b', 'https://drive.google.com.evil.example/file/d/x', 'http://127.0.0.1/a/b', 'ftp://github.com/a/b', 'javascript:alert(1)', 'my work'];
  for (const link of strangers) {
    assert.match(readLink(link).problem, /Only Google Drive and GitHub/, link);
    await assert.rejects(submit(asha, link), /Only Google Drive and GitHub/, link);
  }
  for (const link of ['https://github.com:8080/a/b', 'https://me:pw@github.com/a/b']) assert.match(readLink(link).problem, /Only Google Drive/);
  for (const link of [`${DRIVE}/drive/my-drive`, `${DRIVE}/`, 'https://github.com/asha', 'https://github.com/', `${DRIVE}/open?id=../../x`]) assert.match(readLink(link).problem, /does not lead to your work/, link);
  assert.match(readLink(`https://github.com/a/${'b'.repeat(500)}`).problem, /too long/);
  await assert.rejects(submit(asha, `https://github.com/a/${'b'.repeat(500)}`), /too long/);
});

test('open passes, locked is refused with the fix, and no clear answer never blocks anyone', async () => {
  const drive = `${DRIVE}/file/d/${ID}/view`, git = 'https://github.com/asha/work', login = 'https://accounts.google.com/ServiceLogin?x=1';
  assert.deepEqual(await checkLink(drive, answer(200)), { checked: true });
  for (const no of [answer(401), answer(403), answer(404), answer(302, login)]) assert.match((await checkLink(drive, no)).problem, /Anyone with the link/);
  for (const no of [answer(404), answer(302, 'https://github.com/login?return_to=x')]) assert.match((await checkLink(git, no)).problem, /public on GitHub/);
  const strange = [answer(429), answer(500), answer(302), answer(302, 'https://www.google.com/sorry/index'), answer(302, drive), async () => { throw new Error('no connection'); }];
  for (const s of strange) assert.deepEqual(await checkLink(drive, s), { checked: false });

  const seen = []; // a moved repository is followed, anything outside Drive and GitHub is not visited
  await checkLink(git, async (url) => { seen.push(url); return new Response(null, { status: 301, headers: { location: seen.length === 1 ? '/asha/renamed' : 'http://127.0.0.1/secret' } }); });
  assert.deepEqual(seen, [git, 'https://github.com/asha/renamed']);
});

test('reviewers see whether the server opened exactly this link for this person', async () => {
  const link = 'https://github.com/asha/work';
  assert.deepEqual(await call(asha, link, answer(200)), { status: 200, checked: true });
  await submit(asha, link);
  assert.equal(await inReview(asha), true);
  await submit(asha, 'https://github.com/asha/other');
  assert.equal(await inReview(asha), false);
  await submit(ravi, link);
  assert.equal(await inReview(ravi), false); // someone else's check does not count

  assert.deepEqual(await call(ravi, link, answer(503)), { status: 200, checked: false });
  await submit(ravi, link, 2);
  assert.equal(await inReview(ravi, 2), false);
  const locked = await call(ravi, link, answer(404));
  assert.deepEqual([locked.status, /public on GitHub/.test(locked.error)], [400, true]);
  assert.equal((await call(null, link, answer(200))).status, 401);

  await db.query("update public.link_checks set checked_at = now() - interval '2 hours'");
  await submit(asha, link);
  assert.equal(await inReview(asha), false); // too long ago
});

test('browsers cannot claim that a link was checked', async () => {
  for (const role of ['anon', 'authenticated']) {
    await assert.rejects(rpc(db, asha, 'link_checked', { p_user: asha, p_link: 'x' }, role), /permission denied/);
    await assert.rejects(db.transaction(async (tx) => { await tx.exec(`set local role ${role}`); await tx.query('select * from public.link_checks'); }), /permission denied/);
  }
});
