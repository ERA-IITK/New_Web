// Files handed in: the database rules, the function and the Google script together, with a pretend Google.
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { makeDb, addUser, rpc } from '../tools/demo/db.js';
import { connectDrive, files } from '../supabase/functions/files/files.js';

const PASSWORD = 'p'.repeat(72), SCRIPT = 'https://script.google.com/macros/s/x/exec', MB = 1024 * 1024;
let db, asha, ravi, admin, g, drive;

function google() {
  const s = { files: new Map(), sessions: new Map(), saved: { PASSWORD }, token: 1, passes: 0, busy: 0, clock: 0, deployed: true };
  const add = (f) => { const id = `drive-file-${s.files.size + 1}`; s.files.set(id, { trashed: false, ...f }); return id; };
  const api = (url, o = {}) => { // [status, body, headers]
    const u = new URL(url), h = Object.fromEntries(Object.entries(o.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
    if (s.busy > 0) { s.busy -= 1; return [503, 'busy']; }
    if (h.authorization !== `Bearer t${s.token}`) return [401, 'expired'];
    const body = o.body ?? o.payload;
    if (u.pathname.startsWith('/upload')) {
      const meta = JSON.parse(body), folder = s.files.get(meta.parents[0]);
      if (!folder) return [404, 'File not found'];
      const at = `https://www.googleapis.com/upload/drive/v3/files?upload_id=${s.sessions.size + 1}`;
      s.sessions.set(at, { meta, type: h['x-upload-content-type'], size: h['x-upload-content-length'], origin: h.origin });
      return [200, '', { location: at }];
    }
    if ((o.method ?? 'GET').toUpperCase() === 'POST') return [200, JSON.stringify({ id: add(JSON.parse(body)) })];
    const f = s.files.get(u.pathname.split('/').pop());
    if (!f) return [404, 'File not found'];
    return [200, u.searchParams.get('alt') === 'media' ? f.content : JSON.stringify({ size: String(f.content?.length ?? 0), trashed: f.trashed, appProperties: f.appProperties })];
  };
  const props = { getProperty: (k) => s.saved[k] ?? null, setProperty: (k, v) => { s.saved[k] = v; } };
  const script = vm.createContext({
    console, PropertiesService: { getScriptProperties: () => props },
    LockService: { getUserLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    ScriptApp: { getOAuthToken: () => `t${s.token}` }, Utilities: { sleep: () => {} },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (text) => ({ setMimeType: () => text }) },
    UrlFetchApp: { fetch: (url, o) => { const [status, text] = api(url, o); return { getResponseCode: () => status, getContentText: () => text }; } },
  });
  s.fetch = async (url, o) => {
    if (url === SCRIPT) {
      s.passes += 1;
      return new Response(s.deployed ? script.doPost({ postData: { contents: o.body } }) : '<html>Sign in</html>');
    }
    const [status, text, headers] = api(url, o);
    return new Response(text, { status, headers });
  };
  /** What the browser does: no pass, just the address it was given. */
  s.put = (url, content) => { const { meta } = s.sessions.get(url); return add({ ...meta, content }); };
  s.load = readFile(new URL('../tools/backup/Code.gs', import.meta.url), 'utf8').then((code) => vm.runInContext(code, script));
  s.script = script;
  return s;
}

const client = (uid, role) => ({ rpc: (name, args) => rpc(db, uid, name, args, role).then((data) => ({ data }), (error) => ({ error })) });
const call = async (uid, body, set = drive) => {
  const res = await files(new Request('https://x/files', {
    method: 'POST', headers: { ...(uid && { authorization: `Bearer ${uid}` }), origin: 'https://era.sntiitk.co.in' }, body: JSON.stringify(body),
  }), { drive: set, server: client(null, 'service_role'), signIn: async (token) => ({ id: token, person: client(token) }) });
  return { status: res.status, body: body.open && res.ok ? await res.text() : await res.json() };
};
const start = (uid, name = 'My report.pdf', size = 5, task = 1) => call(uid, { start: { task, name, size } });
const upload = async (uid, content = 'hello', name) => {
  const { body: { path, url, error } } = await start(uid, name);
  assert.equal(error, undefined);
  const id = g.put(url, content);
  return { path, id, done: await call(uid, { finish: { path, id } }) };
};
const connect = (more) => connectDrive({ address: SCRIPT, password: PASSWORD, fetch: g.fetch, now: () => g.clock, wait: async () => {}, ...more });

after(() => db.close());
before(async () => {
  db = await makeDb();
  await db.query("insert into public.admins (email) values ('head@iitk.ac.in')");
  await db.query("update public.tasks set is_published = true, kaggle_slug = 'era-test' where id = 4");
  [asha, ravi, admin] = [await addUser(db, 'asha@iitk.ac.in'), await addUser(db, 'ravi@iitk.ac.in'), await addUser(db, 'head@iitk.ac.in')];
  for (const [u, n] of [[asha, 'Asha'], [ravi, 'Ravi']]) await rpc(db, u, 'save_profile', { p_full_name: n, p_roll_no: '250101', p_kaggle_username: '' });
});
beforeEach(async () => { await db.exec('delete from public.uploads'); g = google(); await g.load; drive = connect(); });

test('a file goes to Drive, is submitted, and opens for its owner and admins only', async () => {
  const { path, done } = await upload(asha);
  assert.equal(done.status, 200);
  const [folder, file] = [...g.files.values()];
  assert.equal(folder.name, 'ERA recruit submissions');
  assert.equal(file.name, 'asha - Mechanical Design & Electronics - My report.pdf');
  assert.deepEqual({ ...[...g.sessions.values()][0], meta: 0 }, { meta: 0, type: 'application/pdf', size: '5', origin: 'https://era.sntiitk.co.in' });

  await assert.rejects(rpc(db, ravi, 'submit_task', { p_task: 1, p_file_path: path, p_file_name: 'x.pdf' }), /did not upload/);
  await rpc(db, asha, 'submit_task', { p_task: 1, p_file_path: path, p_file_name: 'My report.pdf' });
  assert.equal((await call(asha, { open: path })).body, 'hello');
  assert.equal((await call(admin, { open: path })).body, 'hello');
  assert.equal((await call(ravi, { open: path })).status, 404);
});

test('nothing can be submitted before it has arrived, and only the same file counts', async () => {
  const { body: { path, url } } = await start(asha);
  const submit = () => rpc(db, asha, 'submit_task', { p_task: 1, p_file_path: path, p_file_name: 'x.pdf' });
  await assert.rejects(submit(), /did not upload/);
  const other = await upload(ravi);
  for (const [who, id] of [[asha, other.id], [asha, 'made-up-id-123'], [asha, '../../x'], [asha, undefined], [ravi, g.put(url, 'hello')]]) {
    assert.match((await call(who, { finish: { path, id } })).body.error, /did not upload/);
  }
  assert.match((await call(asha, { finish: { path, id: g.put(url, 'x'.repeat(10 * MB + 1)) } })).body.error, /over 10 MB/);
  const id = g.put(url, 'hello');
  g.files.get(id).trashed = true;
  assert.equal((await call(asha, { finish: { path, id } })).status, 400);
  await assert.rejects(submit(), /did not upload/);
  g.files.get(id).trashed = false;
  assert.equal((await call(asha, { finish: { path, id } })).status, 200);
  assert.equal((await call(asha, { finish: { path, id } })).status, 200); // sent twice on a bad connection
  await submit();
});

test('wrong files, closed tasks and strangers are refused before anything reaches Google', async () => {
  for (const [name, size, why] of [['x.exe', 5, /PDF, ZIP/], ['x.constructor', 5, /PDF, ZIP/], ['x.pdf', 0, /empty/], ['x.pdf', '5', /empty/], ['x.pdf', 10 * MB + 1, /over 10 MB/]]) {
    assert.match((await start(asha, name, size)).body.error, why);
  }
  assert.match((await start(asha, 'x.pdf', 5, 4)).body.error, /on Kaggle/);
  assert.match((await start(asha, 'x.pdf', 5, 999)).body.error, /not open/);
  assert.match((await start(admin)).body.error, /name and roll number/);
  await db.query("update public.tasks set deadline = now() - interval '1 minute' where id = 1");
  assert.match((await start(asha)).body.error, /deadline/);
  await db.query('update public.tasks set deadline = null where id = 1');
  assert.equal((await start(null)).status, 401);
  assert.equal((await call(asha, {})).status, 400);
  assert.equal(g.sessions.size, 0);
  assert.equal((await start(asha, 'REPORT.PDF')).status, 200);
});

test('40 files a person; unfinished ones count for a day', async () => {
  await db.query("insert into public.uploads (path, user_id) select 'p' || i, $1 from generate_series(1, 40) i", [asha]);
  assert.match((await start(asha)).body.error, /all 40/);
  assert.equal((await start(ravi)).status, 200);
  await db.query("update public.uploads set created_at = now() - interval '2 days' where user_id = $1", [asha]);
  assert.equal((await start(asha)).status, 200);
  await db.query("update public.uploads set drive_id = path where user_id = $1 and path like 'p%'", [asha]);
  assert.match((await start(asha)).body.error, /all 40/);
});

test('browsers cannot touch the list of files or claim that one arrived', async () => {
  for (const role of ['anon', 'authenticated']) {
    await assert.rejects(rpc(db, asha, 'upload_finish', { p_user: asha, p_path: 'x', p_drive_id: 'y' }, role), /permission denied/);
    await assert.rejects(db.transaction(async (tx) => { await tx.exec(`set local role ${role}`); await tx.query('select * from public.uploads'); }), /permission denied/);
  }
  for (const f of [['upload_start', { p_task: 1, p_ext: 'pdf' }], ['upload_drive_id', { p_path: 'x' }]]) await assert.rejects(rpc(db, asha, ...f, 'anon'), /permission denied/);
});

test('the pass is reused, renewed when it expires, and renewed early when Google refuses it', async () => {
  await Promise.all(Array.from({ length: 10 }, () => start(asha)));
  assert.equal(g.passes, 1);
  g.token = 2;
  const all = await Promise.all(Array.from({ length: 5 }, () => start(asha)));
  assert.ok(all.every((r) => r.status === 200));
  const before = g.passes;
  g.clock += 21 * 60000;
  assert.equal((await start(asha)).status, 200);
  assert.equal(g.passes, before + 1);
});

test('a busy Google is asked again, and a deleted folder is made again', async () => {
  await start(asha);
  g.busy = 2;
  assert.equal((await start(asha)).status, 200);
  g.files.clear();
  assert.equal((await start(asha)).status, 200);
  assert.deepEqual([...g.files.values()].map((f) => f.name), ['ERA recruit submissions']);
  g.files.get(g.saved.UPLOADS).trashed = true;
  const old = g.saved.UPLOADS;
  g.clock += 21 * 60000;
  assert.equal((await start(asha)).status, 200);
  assert.notEqual(g.saved.UPLOADS, old);
});

test('a file deleted in Drive is reported plainly', async () => {
  const { path, id } = await upload(asha);
  g.files.delete(id);
  const r = await call(asha, { open: path });
  assert.deepEqual([r.status, r.body.error], [404, 'This file is no longer in Drive']);
});

test('when Google is not set up or down, people are told to paste a link, nothing is counted, and it recovers', async (t) => {
  const log = t.mock.method(console, 'error', () => {});
  for (const bad of [{ address: '' }, { address: 'https://evil.example/x' }, { password: '' }, { password: 'w'.repeat(72) }]) {
    const r = await call(asha, { start: { task: 1, name: 'a.pdf', size: 5 } }, connect(bad));
    assert.equal(r.status, 502);
    assert.match(r.body.error, /paste a link/);
  }
  g.deployed = false;
  assert.equal((await start(asha)).status, 502);
  assert.equal((await db.query('select count(*)::int n from public.uploads')).rows[0].n, 0);
  assert.ok(log.mock.calls.every((c) => !c.arguments[0].includes(PASSWORD)));
  g.deployed = true;
  assert.equal((await start(asha)).status, 200);
});

test('the Google script answers only to the password', () => {
  const ask = (e) => JSON.parse(g.script.doPost(e));
  for (const e of [undefined, {}, { postData: { contents: 'x' } }, { postData: { contents: '{}' } }, { postData: { contents: '{"password":"no"}' } }]) assert.deepEqual(ask(e), { error: 'Wrong password' });
  delete g.saved.PASSWORD;
  assert.deepEqual(ask({ postData: { contents: '{}' } }), { error: 'Wrong password' }); // not set up: closed, not open
});
