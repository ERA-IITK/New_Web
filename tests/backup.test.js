import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { makeDb, addUser, rpc } from '../tools/demo/db.js';
import { backup } from '../supabase/functions/backup/backup.js';
import { restoreSql } from '../tools/backup/restore.js';

const PASSWORD = 'p'.repeat(72);
let db, asha, files;

// Stands in for supabase-js inside the function.
const client = {
  rpc: (name) => rpc(db, null, name, {}, 'service_role').then((data) => ({ data }), (error) => ({ error })),
  storage: { from: () => ({ createSignedUrls: async (list) => ({ data: list.map((path) => ({ path, signedUrl: `https://files/${path}`, error: null })) }) }) },
};
const call = async (body, password = PASSWORD, set = PASSWORD) => {
  const res = await backup(new Request('https://x/backup', {
    method: 'POST', headers: { 'x-backup-password': password }, body: JSON.stringify(body),
  }), { password: set, db: client });
  return { status: res.status, body: await res.json() };
};

after(() => db.close());
before(async () => {
  db = await makeDb();
  await db.query("insert into public.admins (email) values ('head@iitk.ac.in')");
  asha = await addUser(db, 'asha@iitk.ac.in');
  await db.query("update public.profiles set full_name = 'Asha $backup$ O''Neil \"é\"', roll_no = '250101' where id = $1", [asha]);
  files = [`${asha}/1/1.pdf`, `${asha}/1/2.zip`, `${asha}/2/3.png`];
  for (const f of files) await db.query("insert into storage.objects (bucket_id, name) values ('submissions', $1)", [f]);
  await db.query('insert into public.submissions (task_id, user_id, attempt, file_path, score) select id, $1, 1, $2, 7.25 from public.tasks limit 1', [asha, files[0]]);
  await rpc(db, null, 'count_visit', {}, 'anon');
  await rpc(db, null, 'link_checked', { p_user: asha, p_link: 'https://github.com/asha/work' }, 'service_role');
});

test('only the server can read a backup, not visitors, recruits or admins', async () => {
  for (const role of ['anon', 'authenticated']) await assert.rejects(rpc(db, asha, 'backup_data', {}, role), /permission denied/);
});

test('the function needs the right password', async () => {
  assert.equal((await call({}, 'wrong')).status, 401);
  assert.equal((await call({}, '')).status, 401);
  assert.equal((await call({}, '', '')).status, 503); // not set up: closed, not open
  assert.equal((await call({}, 'short', 'short')).status, 503);
  assert.equal((await call({})).status, 200);
  for (const bad of [[], 'x', [1], Array(101).fill('x')]) assert.equal((await call({ files: bad })).status, 400);
});

test('a backup holds every table and every file name', async () => {
  const { body } = await call({});
  const { rows } = await db.query("select tablename from pg_tables where schemaname = 'public' order by 1");
  assert.deepEqual(Object.keys(body.tables).sort(), rows.map((r) => r.tablename).sort());
  assert.deepEqual(body.files, [...files].sort());
  assert.equal(body.tables.submissions[0].score, 7.25);
});

test('a backup can be put back into another project, and new entries still work there', async () => {
  const { body } = await call({});
  const other = await makeDb();
  await addUser(other, 'asha@iitk.ac.in'); // signed in there before the restore, so under another id
  await other.exec(restoreSql(body));
  const again = await rpc(other, null, 'backup_data', {}, 'service_role');
  assert.deepEqual(again.tables, body.tables);
  await other.exec(restoreSql(body)); // a second time changes nothing
  assert.deepEqual((await rpc(other, null, 'backup_data', {}, 'service_role')).tables, body.tables);

  assert.equal((await rpc(other, asha, 'portal_home')).me.full_name, 'Asha $backup$ O\'Neil "é"');
  await rpc(other, null, 'send_contact', { p_name: 'New', p_email: 'new@example.com' }, 'anon');
  const { rows } = await other.query('insert into public.submissions (task_id, user_id, attempt, link) select task_id, user_id, 2, \'https://x\' from public.submissions returning id');
  assert.ok(rows[0].id > body.tables.submissions[0].id);
  await addUser(other, 'ravi@iitk.ac.in');
  assert.equal((await other.query('select count(*)::int n from public.profiles')).rows[0].n, body.tables.profiles.length + 1);
  await other.close();
});

// ── the Google script, with a pretend Drive ──

async function google(data) {
  const g = { drive: [], triggers: [], saved: {}, log: [], broken: new Set(), busy: 0, now: Date.UTC(2027, 0, 1, 22), fetches: 0, asked: [] };
  const answer = (status, body, headers = {}) => ({
    getResponseCode: () => status, getContentText: () => (typeof body === 'string' ? body : JSON.stringify(body)), getHeaders: () => headers,
    getBlob: () => ({ getContentType: () => 'application/pdf', getBytes: () => `bytes of ${body}` }),
  });
  const starts = new Map();
  const add = (f) => { g.drive.push({ id: `id${g.drive.length + 1}`, ...f }); return answer(200, { id: g.drive.at(-1).id }); };
  const fetch = (url, o = {}) => {
    g.fetches += 1;
    if (g.busy-- > 0) return answer(503, 'busy');
    const u = new URL(url), body = o.payload && o.contentType === 'application/json' && o.method !== 'put' ? JSON.parse(o.payload) : null;
    if (u.hostname.endsWith('supabase.co')) {
      if (o.headers['x-backup-password'] !== g.saved.PASSWORD) return answer(401, 'Wrong backup password');
      if (!body.files) return answer(200, data);
      g.asked.push(...body.files);
      return answer(200, body.files.map((path) => (g.broken.has(path) ? { path, url: null, error: 'Object not found' } : { path, url: `https://files.test/${path}` })));
    }
    if (u.hostname === 'files.test') { g.now += g.slow ?? 0; return answer(200, u.pathname.slice(1)); }
    assert.equal(o.headers.authorization, 'Bearer token');
    if (url === 'start') throw new Error('unreachable');
    if (u.pathname.startsWith('/upload')) { const at = `https://www.googleapis.com/put/${starts.size}`; starts.set(at, body); return answer(200, {}, { Location: at }); }
    if (starts.has(url)) return add({ ...starts.get(url), content: o.payload });
    if (o.method === 'patch') { Object.assign(g.drive.find((f) => u.pathname.endsWith(`/${f.id}`)), body); return answer(200, {}); }
    if (o.method === 'post') return add(body);
    const live = g.drive.filter((f) => !f.trashed), from = Number(u.searchParams.get('pageToken') ?? 0); // two at a time, to test the pages
    return answer(200, { files: live.slice(from, from + 2), ...(from + 2 < live.length && { nextPageToken: String(from + 2) }) });
  };
  let n = 0;
  const props = { getProperty: (k) => g.saved[k] ?? null, setProperty: (k, v) => { g.saved[k] = v; } };
  const trigger = (name) => { const t = { getHandlerFunction: () => name }; const b = { timeBased: () => b, everyDays: () => b, atHour: () => b, after: () => b, create: () => g.triggers.push(t) }; return b; };
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [g.now])); } static now() { return g.now; } }
  g.run = vm.createContext({
    Date: Clock, console: { log: (s) => g.log.push(s) }, UrlFetchApp: { fetch },
    PropertiesService: { getScriptProperties: () => props }, LockService: { getScriptLock: () => ({ tryLock: () => true }) },
    Utilities: { getUuid: () => `0000-${n += 1}`.padEnd(36, 'x'), sleep: () => {}, formatDate: (d) => new Date(+d + 5.5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ').replace(':', '.') },
    ScriptApp: { getProjectTriggers: () => [...g.triggers], deleteTrigger: (t) => g.triggers.splice(g.triggers.indexOf(t), 1), newTrigger: trigger, getOAuthToken: () => 'token' },
  });
  vm.runInContext(await readFile(new URL('../tools/backup/Code.gs', import.meta.url), 'utf8'), g.run);
  g.names = () => g.triggers.map((t) => t.getHandlerFunction());
  g.live = () => g.drive.filter((f) => !f.trashed);
  g.path = (f) => { const p = g.drive.find((x) => x.id === f.parents?.[0]); return (p ? g.path(p) + '/' : '') + f.name; };
  g.uploads = () => g.live().filter((f) => f.content && !f.name.endsWith('.json')).map(g.path).sort();
  g.copies = () => g.live().filter((f) => f.name.endsWith('.json'));
  g.run.setUp();
  return g;
}

test('the script saves the data and each file once, in the same folders', async () => {
  const { body } = await call({});
  const g = await google(body);
  g.run.setUp(); // twice by mistake
  assert.deepEqual(g.names(), ['backUp']);
  assert.ok(g.saved.PASSWORD.length >= 32 && g.log[0] === g.log[1]);

  g.run.backUp();
  assert.equal(g.copies()[0].name, 'era-backup 2027-01-02 03.30.json');
  assert.deepEqual(JSON.parse(g.copies()[0].content), body);
  assert.deepEqual(g.uploads(), files.map((f) => `ERA website backups/submissions/${f}`).sort());
  g.asked = [];
  g.drive[0].name = 'renamed by hand';
  g.now += 864e5;
  g.run.backUp();
  assert.deepEqual(g.asked, []); // nothing new, so nothing is copied again
  assert.equal(g.uploads().length, 3);
  assert.equal(g.copies().length, 2);
  assert.equal(new Set(g.live().map(g.path)).size, g.live().length); // no folder or file twice
});

test('it keeps the newest 30 copies and never removes uploads', async () => {
  const g = await google((await call({})).body);
  for (let day = 0; day < 33; day += 1) { g.run.backUp(); g.now += 864e5; }
  assert.equal(g.copies().length, 30);
  assert.equal(g.copies().map((f) => f.name).sort()[0], 'era-backup 2027-01-05 03.30.json');
  assert.equal(g.uploads().length, 3);
});

test('one bad file does not stop the others, and is reported', async () => {
  const g = await google((await call({})).body);
  g.broken.add(files[0]);
  assert.throws(() => g.run.backUp(), /1 files were not copied.*Object not found/);
  assert.equal(g.uploads().length, 2);
  g.broken.clear();
  g.run.backUp();
  assert.equal(g.uploads().length, 3);
});

test('with too many files for one run it continues by itself', async () => {
  const g = await google((await call({})).body);
  g.slow = 3 * 60000;
  g.run.backUp();
  assert.equal(g.uploads().length, 2);
  assert.deepEqual(g.names(), ['backUp', 'copyRemainingFiles']);
  g.run.copyRemainingFiles();
  assert.equal(g.uploads().length, 3);
  assert.deepEqual(g.names(), ['backUp']);
  assert.equal(g.copies().length, 1); // the data itself only once
});

test('it waits for a busy server, and reports a wrong password or an incomplete answer without saving', async () => {
  const { body } = await call({});
  let g = await google(body);
  g.busy = 2;
  g.run.backUp();
  assert.equal(g.copies().length, 1);

  g = await google({ error: 'x' });
  assert.throws(() => g.run.backUp(), /incomplete backup/);
  assert.equal(g.copies().length, 0);

  g = await google(body);
  vm.runInContext("ask = () => request(ADDRESS, { headers: { 'x-backup-password': 'old' } }).getContentText()", g.run);
  g.fetches = 0;
  assert.throws(() => g.run.backUp(), /answered 401/);
  assert.equal(g.fetches, 1); // no point in trying again
});
