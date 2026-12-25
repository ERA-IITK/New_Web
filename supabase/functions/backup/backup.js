// POST {}               all tables as JSON, and the names of the uploaded files
// POST { files: [..] }  download links for up to 100 of those files, valid for 15 minutes
// Header x-backup-password: opens this function and nothing else. It cannot change or delete anything.
const digest = async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
async function same(a, b) { // compares every byte, so the time taken gives nothing away
  const [x, y] = [await digest(a), await digest(b)];
  return x.reduce((diff, v, i) => diff | (v ^ y[i]), 0) === 0;
}
const fail = (error, status) => Response.json({ error }, { status });

export async function backup(req, { password, db }) {
  if (req.method !== 'POST') return fail('Use POST', 405);
  if (password.length < 32) return fail('BACKUP_PASSWORD is not set on Supabase', 503);
  if (!(await same(req.headers.get('x-backup-password') ?? '', password))) return fail('Wrong backup password', 401);

  const { files } = (await req.json().catch(() => null)) ?? {};
  if (files === undefined) {
    const { data, error } = await db.rpc('backup_data');
    return error ? fail(error.message, 500) : Response.json(data);
  }
  if (!Array.isArray(files) || !files.length || files.length > 100 || !files.every((f) => typeof f === 'string')) {
    return fail('files must be a list of 1 to 100 names', 400);
  }
  const { data, error } = await db.storage.from('submissions').createSignedUrls(files, 900);
  return error ? fail(error.message, 500) : Response.json(data.map((f) => ({ path: f.path, url: f.signedUrl, error: f.error })));
}
