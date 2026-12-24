// Reads a competition's leaderboard from Kaggle. Plain JS so it runs in Deno and in tests.
//
// Two calls, because neither has everything:
//   /leaderboard/view      the board as Kaggle shows it now (final standings once it closes)
//   /leaderboard/download  a zipped CSV that also lists each team's Kaggle usernames
import { unzipSync, strFromU8 } from 'fflate';

const API = 'https://www.kaggle.com/api/v1/competitions';

export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head = [], ...body] = rows;
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), r[i] ?? ''])));
}

/** team id -> lower-case usernames, from the downloaded zip */
export function membersByTeam(bytes) {
  const files = unzipSync(bytes);
  const name = Object.keys(files).find((n) => n.toLowerCase().endsWith('.csv'));
  if (!name) return new Map();
  return new Map(parseCsv(strFromU8(files[name])).map((r) => [
    String(r.TeamId),
    (r.TeamMemberUserNames ?? '').split(',').map((u) => u.trim().toLowerCase()).filter(Boolean),
  ]));
}

export async function fetchBoard(slug, authorization, fetcher = fetch) {
  const get = async (path) => {
    const res = await fetcher(`${API}/${slug}/leaderboard/${path}`, { headers: { authorization } });
    if (res.ok) return res;
    throw new Error({
      401: 'Kaggle rejected the API token',
      403: 'The Kaggle account behind the token has no access. Join or host the competition with it',
      404: `Kaggle has no competition called "${slug}"`,
      429: 'Kaggle is rate limiting us. It will retry',
    }[res.status] ?? `Kaggle answered ${res.status}`);
  };

  const teams = [];
  let token = '';
  for (let page = 0; page < 50; page++) {
    const q = new URLSearchParams({ pageSize: '200', ...(token && { pageToken: token }) });
    const body = await (await get(`view?${q}`)).json();
    teams.push(...(body.submissions ?? []));
    token = body.nextPageToken;
    if (!token) break;
  }

  let members = new Map(), warning = null;
  try {
    members = membersByTeam(new Uint8Array(await (await get('download')).arrayBuffer()));
  } catch (e) {
    warning = e.message;
  }
  if (teams.length && ![...members.values()].some((m) => m.length)) {
    warning = 'Kaggle did not list usernames, so recruits are matched by team name. ' +
      'Ask them to name their Kaggle team exactly like their username.';
  }

  if (token) warning = `Only the first ${teams.length} teams were copied. ${warning ?? ''}`.trim();

  const seen = new Set();
  const rows = [];
  for (const t of teams) {
    if (seen.has(t.teamId)) continue; // a team can shift between pages while we read
    seen.add(t.teamId);
    const name = t.teamName || 'Unnamed team';
    const listed = members.get(String(t.teamId)) ?? [];
    rows.push({
      team_id: t.teamId,
      rank: rows.length + 1,
      team_name: name,
      members: listed.length ? listed : [name.trim().toLowerCase()],
      score: t.score ?? null,
      submitted_at: t.submissionDate ?? null,
    });
  }
  return { rows, warning };
}
