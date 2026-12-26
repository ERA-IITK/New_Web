// Files recruits hand in. They live in the team's Google Drive, not on Supabase. The rules are in files.js.
import { createClient } from '@supabase/supabase-js';
import { connectDrive, files } from './files.js';

const env = (k: string) => Deno.env.get(k) ?? '';
const named = (k: string) => { try { return JSON.parse(env(k)).default ?? ''; } catch { return ''; } };
const url = env('SUPABASE_URL');
const secretKey = named('SUPABASE_SECRET_KEYS') || env('SUPABASE_SERVICE_ROLE_KEY');
const publicKey = named('SUPABASE_PUBLISHABLE_KEYS') || env('SUPABASE_ANON_KEY');

const drive = connectDrive({ address: env('DRIVE_URL'), password: env('BACKUP_PASSWORD') });
const server = createClient(url, secretKey, { auth: { persistSession: false } });

Deno.serve((req) => files(req, {
  drive,
  server,
  signIn: async (token: string) => {
    const person = createClient(url, publicKey, { auth: { persistSession: false }, global: { headers: { authorization: `Bearer ${token}` } } });
    const { data } = await person.auth.getUser(token);
    return { id: data?.user?.id, person };
  },
}));
