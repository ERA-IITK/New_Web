// The only file that knows where data lives. Screens call these functions and nothing else.
//   With VITE_SUPABASE_URL set: Supabase.
//   Without it, in `npm run dev`: a local demo database (tools/demo).
import { RULE } from './strong';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_KEY;

export const isDemo = import.meta.env.DEV && !url;
export const isConfigured = Boolean(url && key) || isDemo;

const plain = (message) => {
  if (/timed out/i.test(message)) return 'This is taking too long. Check your internet and try again.';
  if (/failed to fetch|networkerror|load failed|imported module|importing a module/i.test(message)) return 'No connection. Check your internet and try again.';
  if (/token has expired or is invalid/i.test(message)) return 'That code is wrong or has expired. Ask for a new one.';
  if (/invalid login credentials/i.test(message)) return 'Wrong email or password. If you have not signed up yet, get a code first.';
  if (/captcha/i.test(message)) return 'We could not check that you are a person. Reload the page and try again. An ad blocker can cause this.';
  if (/should contain at least one character/i.test(message)) return `That password is too simple. ${RULE}`;
  if (/different from the old password/i.test(message)) return 'That is already your password.';
  if (/only request this after/i.test(message)) return 'We sent you a code a moment ago. Use that one, or ask again when the timer ends.';
  if (/email rate limit/i.test(message)) return 'We cannot send more codes this hour. If you have a password, sign in with it. Otherwise try again later.';
  if (/rate limit/i.test(message)) return 'Too many tries. Wait a few minutes and try again.';
  if (/database error saving new user/i.test(message)) return 'Recruitment is not open yet.'; // refused by require_iitk_email
  if (/edge function/i.test(message)) return 'Could not check Kaggle just now. We try again every 10 minutes.';
  return message;
};
export const TYPES = { pdf: 'application/pdf', zip: 'application/zip', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
export const extension = (name) => name.split('.').pop().toLowerCase();
const check = ({ data, error }) => {
  // Someone who asks for codes too quickly is told how many seconds are left.
  if (error) throw Object.assign(new Error(plain(error.message)), { code: error.code, wait: Number(/only request this after (\d+)/i.exec(error.message)?.[1] ?? 0) });
  return data;
};

// Without a limit, a connection that hangs would leave the page waiting for minutes.
const limited = (input, init = {}) => {
  const address = String(input.url ?? input);
  // const upload = init.method === 'POST' && address.includes('/storage/v1/object/submissions/'); // before Drive, kept as a backup
  const file = address.includes('/upload/drive/') || (address.endsWith('/functions/v1/files') && String(init.body).startsWith('{"open"'));
  const renewal = address.includes('grant_type=refresh_token'); // tried again by itself, so a short limit recovers sooner
  const seconds = file ? 300 : renewal ? 8 : address.includes('/functions/v1/') ? 60 : 20; // 10 MB takes a while on a slow phone
  const stop = new AbortController();
  init.signal?.addEventListener('abort', () => stop.abort(init.signal.reason));
  setTimeout(() => stop.abort(new Error('Request timed out')), seconds * 1000); // does nothing once the answer is in
  return fetch(input, { ...init, signal: stop.signal });
};

async function supabaseBackend() {
  const { createClient } = await import('@supabase/supabase-js');
  const sb = createClient(url, key, { global: { fetch: limited } });
  // const bucket = sb.storage.from('submissions'); // before Drive, kept as a backup
  const files = async (body) => {
    const { data, error } = await sb.functions.invoke('files', { body });
    if (!error) return data;
    const said = await error.context?.json?.().catch(() => null); // the function's own words
    const reason = plain(String(error.context?.message ?? '')); // or why it was never reached
    throw Object.assign(new Error(said?.error ?? (/internet/.test(reason) ? reason : 'Files cannot be reached right now. Try again in a minute, or paste a link instead.')), { status: error.context?.status });
  };
  return {
    signedIn: async () => {
      sb.auth.lastRefreshFailure = null; // the library repeats a failed renewal's answer for a minute, so "Try again" would do nothing
      const { data, error } = await sb.auth.getSession();
      if (error?.name === 'AuthRetryableFetchError') throw new Error(plain(error.message)); // no connection is not signed out
      return Boolean(data.session);
    },
    sendCode: async (email, captchaToken) => check(await sb.auth.signInWithOtp({ email, options: { captchaToken } })),
    verify: async (email, token) => check(await sb.auth.verifyOtp({ email, token, type: 'email' })),
    signIn: async (email, password, captchaToken) => check(await sb.auth.signInWithPassword({ email, password, options: { captchaToken } })),
    /** Changing one needs a code (verify) from the last 15 minutes. The database checks that, and Supabase then only says that saving failed. */
    setPassword: async (password) => {
      const answer = await sb.auth.updateUser({ password });
      if (answer.error?.code === 'reauthentication_needed' || /password storage|error updating user/i.test(answer.error?.message)) {
        throw Object.assign(new Error('Your code is too old now. Ask for a new one.'), { code: 'code_needed' });
      }
      return check(answer);
    },
    signOut: () => sb.auth.signOut({ scope: 'local' }),
    rpc: async (name, args) => check(await sb.rpc(name, args)),
    // Before Drive, kept as a backup:
    // upload: async (path, file) => check(await bucket.upload(path, file, { contentType: file.type })),
    // fileUrl: async (path) => check(await bucket.createSignedUrl(path, 300)).signedUrl,
    /** Sends a file straight to the team's Google Drive and returns its path, for submit_task. */
    upload: async (task, file) => {
      const { path, url: to } = await files({ start: { task, name: file.name, size: file.size } });
      // Windows reports ZIPs under several names, so the type comes from the extension.
      const sent = await limited(to, { method: 'PUT', body: new Blob([file], { type: TYPES[extension(file.name)] }) })
        .catch((e) => { throw new Error(plain(e.message)); });
      if (!sent.ok) throw new Error('Google Drive did not take the file. Try again, or paste a link instead.');
      await files({ finish: { path, id: (await sent.json()).id } });
      return path;
    },
    /** Fails if we cannot open a Drive or GitHub link. If nobody could tell, it passes, and reviewers see that it was not checked. */
    checkLink: (link) => files({ check: link }).catch((e) => { if (e.status === 400) throw e; }),
    /** An address in this browser that shows the file. */
    // fileUrl: async (path) => URL.createObjectURL(new Blob([await files({ open: path })], { type: TYPES[extension(path)] })),
    /** A handed-in file on Google's own site, so nothing goes through Supabase. Only its owner and admins are told the address. */
    driveUrl: async (path) => {
      const id = check(await sb.rpc('upload_drive_id', { p_path: path }));
      if (!id) throw new Error('This file is not in Drive.');
      return `https://drive.google.com/file/d/${id}/view`;
    },
    /** Calls back when announcements change, and after a lost connection comes back. Returns a stop function. */
    onNews: (heard) => {
      let joined = false;
      const channel = sb.channel('portal', { config: { private: true } }).on('broadcast', { event: 'news' }, heard);
      sb.realtime.setAuth().then(() => channel.subscribe((status) => {
        if (status !== 'SUBSCRIBED') return;
        if (joined) heard();
        joined = true;
      }));
      return () => sb.removeChannel(channel);
    },
    syncKaggle: async (taskId) => check(await sb.functions.invoke('kaggle-sync', { body: { task_id: taskId } })),
  };
}

async function demoBackend() {
  const post = async (path, body, headers) => {
    const res = await fetch(`/__demo/${path}`, { method: 'POST', body, headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  };
  const uid = () => localStorage.getItem('era-demo-uid');
  return {
    signedIn: async () => Boolean(uid()),
    sendCode: async () => {},
    verify: async (email) => localStorage.setItem('era-demo-uid', await post('login', JSON.stringify({ email, code: true }))),
    signIn: async (email) => localStorage.setItem('era-demo-uid', await post('login', JSON.stringify({ email }))),
    setPassword: async () => { await post('password', JSON.stringify({ uid: uid() })); }, // never leaves the browser
    signOut: async () => localStorage.removeItem('era-demo-uid'),
    rpc: (name, args = {}) => post('rpc', JSON.stringify({ uid: uid(), name, args })),
    upload: (task, file) => post('upload', file, { 'x-task': task, 'x-ext': extension(file.name), 'content-type': TYPES[extension(file.name)], 'x-uid': uid() }),
    checkLink: (link) => post('check', JSON.stringify({ uid: uid(), link })),
    // fileUrl: async (path) => `/__demo/file?path=${encodeURIComponent(path)}`,
    driveUrl: async (path) => `/__demo/file?path=${encodeURIComponent(path)}`, // the demo has no Drive
    onNews: (heard) => {
      const listen = () => heard();
      import.meta.hot?.on('era:news', listen);
      return () => import.meta.hot?.off('era:news', listen);
    },
    syncKaggle: (taskId) => post('sync', JSON.stringify({ task_id: taskId })),
  };
}

let ready;
export const backend = () => (ready ??= (isDemo ? demoBackend() : supabaseBackend()).catch((e) => {
  ready = undefined; // so that "Try again" really tries again
  throw new Error(plain(e.message));
}));
export const rpc = async (name, args) => (await backend()).rpc(name, args);

// Supabase's free plan sends 5 GB a month, so nothing this page already has is sent again.
let kept = new Map(); // portal_home and admin_data, with the server's fingerprint of each part
let turns = new Map(); // the last request for each of the two
export const forget = () => { kept = new Map(); turns = new Map(); };

const loadChanges = async (name) => {
  const mine = kept;
  const { data, marks } = await rpc('portal_changes', { p_name: name, p_marks: mine.get(name)?.marks ?? {} });
  if (mine !== kept) return loadChanges(name); // signed out meanwhile, so this may be someone else's
  const had = mine.get(name);
  if (had && !Object.keys(marks).length) return had.data;
  mine.set(name, { data: { ...had?.data, ...data }, marks: { ...had?.marks, ...marks } });
  return mine.get(name).data;
};
/** portal_home or admin_data. The first call brings everything, later ones only the parts that changed. */
export const fresh = (name) => {
  const load = () => loadChanges(name);
  const turn = turns.has(name) ? turns.get(name).then(load, load) : load(); // one after the other, or both would bring everything
  turns.set(name, turn);
  return turn;
};

// BACKUP: files opened through Supabase, downloaded once per visit. `opened` was emptied in forget().
// let opened = new Map();
// /** An address in this browser that shows a submitted file. Downloaded once per visit. */
// export const fileUrl = (path) => {
//   const mine = opened;
//   if (!mine.has(path)) {
//     mine.set(path, backend().then((b) => b.fileUrl(path)).catch((e) => {
//       mine.delete(path); // so that the next click tries again
//       throw e;
//     }));
//   }
//   return mine.get(path);
// };
