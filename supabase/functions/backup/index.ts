// Lets the nightly backup (tools/backup/Code.gs, on Google's servers) read the data. The rules are in backup.js.
import { createClient } from '@supabase/supabase-js';
import { backup } from './backup.js';

const env = (k: string) => Deno.env.get(k) ?? '';
const named = (k: string) => { try { return JSON.parse(env(k)).default ?? ''; } catch { return ''; } };
const secretKey = named('SUPABASE_SECRET_KEYS') || env('SUPABASE_SERVICE_ROLE_KEY');
const db = createClient(env('SUPABASE_URL'), secretKey, { auth: { persistSession: false } });

Deno.serve((req) => backup(req, { password: env('BACKUP_PASSWORD'), db }));
