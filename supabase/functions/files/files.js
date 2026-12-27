// All are POST, from someone signed in. The file itself goes from the browser straight to Google.
//   { start: { task, name, size } }  may I? Answers { path, url }: send the file to that url with PUT
//   { finish: { path, id } }         checks in Drive that it arrived and is what its name says. Only then can it be submitted,
//                                    and only then does its link open for people without access to the folder
//   { check: link }                  can we open this Drive or GitHub link? Refuses if not. Answers { checked: false } if they do not say
import { problemWith } from './check.js';
import { checkLink } from './link.js';

const TYPES = { pdf: 'application/pdf', zip: 'application/zip', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
const MAX = 10 * 1024 * 1024;
const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id';
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
  'access-control-max-age': '7200', // or browsers ask for permission again before every request
};
const json = (body, status = 200) => Response.json(body, { status, headers: cors });
const refuse = (message, status = 400) => Object.assign(new Error(message), { status });

export async function files(req, { drive, server, signIn, fetch = globalThis.fetch }) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  try {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
    const { id, person } = token ? await signIn(token) : {};
    if (!id) throw refuse('Sign in first', 401);
    const ask = async (client, name, args) => {
      const { data, error } = await client.rpc(name, args);
      if (error) throw refuse(error.message);
      return data;
    };

    const { start, finish, check } = (await req.json().catch(() => null)) ?? {};
    if (start) {
      const name = String(start.name ?? ''), ext = name.split('.').pop().toLowerCase();
      if (!Object.hasOwn(TYPES, ext)) throw refuse('Files must be PDF, ZIP, PNG or JPG');
      if (!Number.isInteger(start.size) || start.size < 1) throw refuse('That file is empty');
      if (start.size > MAX) throw refuse('That file is over 10 MB. Put it on Drive and paste the link instead');
      await drive.ready(); // before the database counts this upload
      const { path, label } = await ask(person, 'upload_start', { p_task: start.task, p_ext: ext });
      return json({ path, url: await drive.start({ path, name: `${label} - ${name.slice(-150)}`, type: TYPES[ext], size: start.size, origin: req.headers.get('origin') }) });
    }
    if (finish) {
      const path = String(finish.path), at = String(finish.id);
      const file = path.startsWith(`${id}/`) && /^[\w-]{10,100}$/.test(at) ? await drive.look(at) : null;
      // The path was written into the file by us at the start, so nobody can hand in some other file.
      if (!file || file.trashed || file.appProperties?.path !== path) throw refuse('The file did not upload. Try again');
      if (!(Number(file.size) <= MAX)) throw refuse('That file is over 10 MB. Put it on Drive and paste the link instead');
      const ext = path.split('.').pop();
      const body = await drive.read(at, ext === 'zip' ? null : 1024);
      const problem = body ? problemWith(ext, new Uint8Array(await new Response(body).arrayBuffer())) : 'The file did not upload. Try again';
      if (problem) {
        await drive.trash(at).catch((e) => console.error(e.message)); // it cannot be submitted either way
        throw refuse(problem);
      }
      await ask(server, 'upload_finish', { p_user: id, p_path: path, p_drive_id: at });
      // The file is safe by now, so a problem here must not stop anyone from submitting. Reviewers have the folder.
      await drive.share(at).catch((e) => console.error(`The link of ${at} stays closed. ${e.message}`));
      return json({ path });
    }
    if (typeof check === 'string') {
      const { checked, problem } = await checkLink(check, fetch);
      if (problem) throw refuse(problem);
      if (checked) await ask(server, 'link_checked', { p_user: id, p_link: check });
      return json({ checked });
    }
    // BACKUP: { open: path } sent the file itself, your own or any if you are an admin. It used up Supabase's 5 GB a month.
    // if (typeof open === 'string') {
    //   const at = await ask(person, 'upload_drive_id', { p_path: open });
    //   const body = at && await drive.read(at);
    //   if (!body) throw refuse('This file is no longer in Drive', 404);
    //   return new Response(body, { headers: { ...cors, 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store' } });
    // }
    throw refuse('Nothing to do');
  } catch (e) {
    if (e.status) return json({ error: e.message }, e.status);
    console.error(e.message); // Supabase > Edge Functions > files > Logs
    return json({ error: 'Files cannot be reached right now. Try again in a minute, or paste a link instead' }, 502);
  }
}

/** Finds out who a token belongs to. `person` asks the database with that person's own rights. */
export const signInWith = (createClient, url, key) => async (token) => {
  // The capital A matters: supabase-js adds its own "Authorization", and with both spellings Supabase refuses everyone.
  const person = createClient(url, key, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data } = await person.auth.getUser(token);
  return { id: data?.user?.id, person };
};

/** Google gives short passes to the script in the team's account (doPost in tools/backup/Code.gs), and that hands them to us. */
export function connectDrive({ address, password, fetch = globalThis.fetch, now = Date.now, wait = (ms) => new Promise((done) => { setTimeout(done, ms); }) }) {
  let pass, until = 0; // kept for 20 minutes, and renewed at once if Google refuses it
  const renew = async () => {
    if (!/^https:\/\/script\.google\.com\//.test(address) || password.length < 32) throw new Error('DRIVE_URL or BACKUP_PASSWORD is not set on Supabase');
    const res = await fetch(address, { method: 'POST', body: JSON.stringify({ password }), signal: AbortSignal.timeout(25000) });
    const text = await res.text();
    let answer;
    try { answer = JSON.parse(text); } catch { throw new Error(`The Google script answered ${res.status} without a pass. Is it deployed for "Anyone"?`); }
    if (!answer.token || !answer.folder) throw new Error(`The Google script said: ${answer.error}`);
    return answer;
  };
  const ready = (again = false) => {
    if (again || !pass || now() > until) {
      until = now() + 20 * 60000;
      const mine = renew();
      pass = mine;
      mine.catch(() => { if (pass === mine) pass = null; }); // the next person tries again
    }
    return pass;
  };

  /** One request to Google. Renews the pass if it was refused, and tries three times when Google is busy. */
  const google = async (url, options = () => ({}), renewOn = [401]) => {
    let renewed = false;
    for (let attempt = 1; ; attempt += 1) {
      const { token, folder } = await ready();
      const { headers, ...rest } = options(folder);
      const res = await fetch(url, { ...rest, headers: { ...headers, authorization: `Bearer ${token}` } });
      if (res.ok) return res;
      const said = (await res.text()).slice(0, 300);
      if (!renewed && renewOn.includes(res.status)) { renewed = true; await ready(true); }
      else if (res.status === 404) return null;
      else if (attempt < 3 && (res.status === 429 || res.status >= 500 || /rateLimit/i.test(said))) await wait(attempt * 700);
      else throw new Error(`Google answered ${res.status}: ${said}`);
    }
  };

  return {
    ready,
    start: async ({ path, name, type, size, origin }) => {
      const res = await google(UPLOAD, (folder) => ({
        method: 'POST',
        // Google lets a web page send the file only if the page's address is named here.
        headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': type, 'x-upload-content-length': String(size), ...(origin && { origin }) },
        body: JSON.stringify({ name, parents: [folder], appProperties: { path } }),
      }), [401, 404]); // 404: someone deleted the folder. The script makes a new one
      const url = res?.headers.get('location');
      if (!url) throw new Error('Google gave no address for the upload');
      return url;
    },
    look: async (id) => (await google(`${FILES}/${id}?fields=size,trashed,appProperties`))?.json(),
    read: async (id, first) => (await google(`${FILES}/${id}?alt=media`, () => ({ headers: first ? { range: `bytes=0-${first - 1}` } : {} })))?.body,
    /** Whoever has the link can look at this one file, without a Google account. The folder and the other files stay closed. */
    share: async (id) => {
      const res = await google(`${FILES}/${id}/permissions?fields=id`, () => ({
        method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"type":"anyone","role":"reader","allowFileDiscovery":false}',
      }));
      if (!res) throw new Error('Google does not find the file');
    },
    trash: (id) => google(`${FILES}/${id}`, () => ({ method: 'PATCH', headers: { 'content-type': 'application/json' }, body: '{"trashed":true}' })),
  };
}
