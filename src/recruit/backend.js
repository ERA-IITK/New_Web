// The only file that knows where data lives. Screens call these functions and nothing else.
//   With VITE_SUPABASE_URL set: Supabase.
//   Without it, in `npm run dev`: a local demo database (tools/demo).
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_KEY;

export const isDemo = import.meta.env.DEV && !url;
export const isConfigured = Boolean(url && key) || isDemo;

const plain = (message) => {
  if (/failed to fetch|networkerror|load failed/i.test(message)) return 'No connection. Check your internet and try again.';
  if (/token has expired or is invalid/i.test(message)) return 'That code is wrong or has expired. Ask for a new one.';
  if (/rate limit|only request this after/i.test(message)) return 'Too many codes requested. Wait a minute and try again.';
  if (/database error saving new user/i.test(message)) return 'Recruitment is not open yet.'; // refused by require_iitk_email
  if (/edge function/i.test(message)) return 'Could not check Kaggle just now. We try again every 10 minutes.';
  return message;
};
const check = ({ data, error }) => {
  if (error) throw Object.assign(new Error(plain(error.message)), { code: error.code });
  return data;
};

async function supabaseBackend() {
  const { createClient } = await import('@supabase/supabase-js');
  const sb = createClient(url, key);
  const bucket = sb.storage.from('submissions');
  return {
    signedIn: async () => Boolean((await sb.auth.getSession()).data.session),
    sendCode: async (email) => check(await sb.auth.signInWithOtp({ email })),
    verify: async (email, token) => check(await sb.auth.verifyOtp({ email, token, type: 'email' })),
    signOut: () => sb.auth.signOut({ scope: 'local' }),
    rpc: async (name, args) => check(await sb.rpc(name, args)),
    upload: async (path, file) => check(await bucket.upload(path, file, { contentType: file.type })),
    fileUrl: async (path) => check(await bucket.createSignedUrl(path, 300)).signedUrl,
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
    upload: (path, file) => post('upload', file, { 'x-path': encodeURIComponent(path), 'x-uid': uid() }),
    fileUrl: async (path) => `/__demo/file?path=${encodeURIComponent(path)}`,
    onNews: (heard) => {
      let listening = true; // Vite 4 has no hot.off, so stop by ignoring it
      import.meta.hot?.on('era:news', () => { if (listening) heard(); });
      return () => { listening = false; };
    },
    syncKaggle: (taskId) => post('sync', JSON.stringify({ task_id: taskId })),
  };
}

let ready;
export const backend = () => (ready ??= isDemo ? demoBackend() : supabaseBackend());
export const rpc = async (name, args) => (await backend()).rpc(name, args);
