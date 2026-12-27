// Links recruits hand in: which ones we take, and whether we can open them. Used by the page and by the server.
const WHERE = 'Only Google Drive and GitHub links work here. Put your work in one of them and paste that link.';
const WHAT = 'This link does not lead to your work. Open the file, folder or repository and copy its link again.';
const HOSTS = ['drive.google.com', 'docs.google.com', 'github.com', 'gist.github.com'];

/** { address } to look at, or { problem }. The address is built here, so the server never visits anything else. */
export function readLink(text) {
  if (String(text).trim().length > 500) return { problem: 'That link is too long. Copy it again from Drive or GitHub.' };
  let u;
  try { u = new URL(String(text).trim()); } catch { return { problem: WHERE }; }
  const host = u.hostname.replace(/^www\./, '');
  if (!/^https?:$/.test(u.protocol) || !HOSTS.includes(host) || u.port || u.username) return { problem: WHERE };
  if (host.endsWith('github.com')) {
    const parts = u.pathname.split('/').filter(Boolean); // owner/repository, or for a gist owner/id
    return parts.length < 2 ? { problem: WHAT } : { address: `https://${host}/${parts.join('/')}` };
  }
  const [, kind, id = u.searchParams.get('id')] = /\/(folders|d)\/([\w-]{20,})/.exec(u.pathname) ?? [];
  if (!/^[\w-]{20,}$/.test(id ?? '')) return { problem: WHAT };
  const key = u.searchParams.get('resourcekey'); // older Drive links do not open without it
  const path = kind === 'folders' ? `drive/folders/${id}?` : kind ? `file/d/${id}/view?` : `open?id=${id}&`; // Google Docs open as files too
  return { address: `https://drive.google.com/${path}${key ? `resourcekey=${encodeURIComponent(key)}` : ''}`.replace(/[?&]$/, '') };
}

/** Opens the link like a stranger would. { checked: true }, { problem }, or { checked: false } when Google or GitHub gave no clear answer. */
export async function checkLink(text, fetch = globalThis.fetch) {
  const { address, problem } = readLink(text);
  if (problem) return { problem };
  const closed = { problem: address.includes('github.com')
    ? 'We cannot open this link. Check it, and make the repository public on GitHub. Then submit again.'
    : 'We cannot open this link. In Drive press Share, choose "Anyone with the link", then submit again.' };
  try {
    const signal = AbortSignal.timeout(8000);
    let at = new URL(address);
    for (let hop = 0; hop < 5; hop += 1) {
      const res = await fetch(at.href, { redirect: 'manual', signal, headers: { 'user-agent': 'Mozilla/5.0 (compatible; link check)' } });
      await res.body?.cancel(); // only the answer matters, not the page
      if (res.status === 200) return { checked: true };
      if ([401, 403, 404, 410].includes(res.status)) return closed;
      const next = res.headers.get('location');
      if (res.status < 300 || res.status > 399 || !next) break;
      at = new URL(next, at);
      if (at.hostname === 'accounts.google.com' || (at.hostname === 'github.com' && at.pathname === '/login')) return closed;
      if (at.protocol !== 'https:' || !HOSTS.includes(at.hostname)) break;
    }
  } catch { /* no answer in time */ }
  return { checked: false };
}
