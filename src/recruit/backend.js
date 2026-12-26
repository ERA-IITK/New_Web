// The only file that knows where data lives. Screens call these functions and nothing else.
//   With VITE_SUPABASE_URL set: Supabase.
//   Without it, in `npm run dev`: a local demo database (tools/demo).
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_KEY;

export const isDemo = import.meta.env.DEV && !url;
export const isConfigured = Boolean(url && key) || isDemo;

const plain = (message) => {
  if (/timed out/i.test(message)) return 'This is taking too long. Check your internet and try again.';
  if (/failed to fetch|networkerror|load failed|imported module|importing a module/i.test(message)) return 'No connection. Check your internet and try again.';
  if (/token has expired or is invalid/i.test(message)) return 'That code is wrong or has expired. Ask for a new one.';
  if (/rate limit|only request this after/i.test(message)) return 'Too many codes requested. Wait a minute and try again.';
  if (/database error saving new user/i.test(message)) return 'Recruitment is not open yet.'; // refused by require_iitk_email
  if (/edge function/i.test(message)) return 'Could not check Kaggle just now. We try again every 10 minutes.';
  return message;
};
export const TYPES = { pdf: 'application/pdf', zip: 'application/zip', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
export const extension = (name) => name.split('.').pop().toLowerCase();
const check = ({ data, error }) => {
  if (error) throw Object.assign(new Error(plain(error.message)), { code: error.code });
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
    throw new Error(said?.error ?? (/internet/.test(reason) ? reason : 'Files cannot be reached right now. Try again in a minute, or paste a link instead.'));
  };
  return {
    signedIn: async () => {
      sb.auth.lastRefreshFailure = null; // the library repeats a failed renewal's answer for a minute, so "Try again" would do nothing
      const { data, error } = await sb.auth.getSession();
      if (error?.name === 'AuthRetryableFetchError') throw new Error(plain(error.message)); // no connection is not signed out
      return Boolean(data.session);
    },
    sendCode: async (email) => check(await sb.auth.signInWithOtp({ email })),
    verify: async (email, token) => check(await sb.auth.verifyOtp({ email, token, type: 'email' })),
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
    /** An address in this browser that shows the file. */
    fileUrl: async (path) => URL.createObjectURL(new Blob([await files({ open: path })], { type: TYPES[extension(path)] })),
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
    verify: async (email) => localStorage.setItem('era-demo-uid', await post('login', JSON.stringify({ email }))),
    signOut: async () => localStorage.removeItem('era-demo-uid'),
    rpc: (name, args = {}) => post('rpc', JSON.stringify({ uid: uid(), name, args })),
    upload: (task, file) => post('upload', file, { 'x-task': task, 'x-ext': extension(file.name), 'content-type': TYPES[extension(file.name)], 'x-uid': uid() }),
    fileUrl: async (path) => `/__demo/file?path=${encodeURIComponent(path)}`,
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
