// POST { task_id? }  Copies Kaggle leaderboards into Postgres.
//   cron:             header x-cron-secret, syncs every board that is due
//   signed-in people: "check now". One fetch per board per minute, whoever asks
import { createClient } from '@supabase/supabase-js';
import { fetchBoard } from './kaggle.js';

const env = (k: string) => Deno.env.get(k) ?? '';
const named = (k: string) => { try { return JSON.parse(env(k)).default ?? ''; } catch { return ''; } };
const url = env('SUPABASE_URL');
const secretKey = named('SUPABASE_SECRET_KEYS') || env('SUPABASE_SERVICE_ROLE_KEY');
const publicKey = named('SUPABASE_PUBLISHABLE_KEYS') || env('SUPABASE_ANON_KEY');

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
  'access-control-max-age': '7200', // or browsers ask for permission again before every request
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

function kaggleAuth() {
  if (env('KAGGLE_API_TOKEN')) return `Bearer ${env('KAGGLE_API_TOKEN')}`;
  if (env('KAGGLE_USERNAME') && env('KAGGLE_KEY')) {
    return `Basic ${btoa(`${env('KAGGLE_USERNAME')}:${env('KAGGLE_KEY')}`)}`;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const cronSecret = env('CRON_SECRET');
  const isCron = cronSecret !== '' && req.headers.get('x-cron-secret') === cronSecret;
  if (!isCron) {
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
    const { data } = await createClient(url, publicKey).auth.getUser(token);
    if (!data?.user) return json({ error: 'Sign in first' }, 401);
  }

  const { task_id = null } = await req.json().catch(() => ({}));
  if (!isCron && !Number.isInteger(task_id)) return json({ error: 'task_id is required' }, 400);

  const db = createClient(url, secretKey, { auth: { persistSession: false } });
  const { data: due, error } = await db.rpc('kaggle_claim', { p_task: task_id, p_min_age_seconds: 55 });
  if (error) return json({ error: error.message }, 500);

  const auth = kaggleAuth();
  const results = await Promise.all(due.map(async (t: { id: number; kaggle_slug: string }) => {
    let rows = null, message: string | null = null;
    try {
      if (!auth) throw new Error('No Kaggle token is set on the server');
      ({ rows, warning: message } = await fetchBoard(t.kaggle_slug, auth));
    } catch (e) {
      message = (e as Error).message;
    }
    const saved = await db.rpc('kaggle_store',
      { p_task: t.id, p_slug: t.kaggle_slug, p_rows: rows, p_error: message });
    return { task_id: t.id, teams: rows?.length ?? null, message: saved.error?.message ?? message };
  }));
  return json({ synced: results });
});
