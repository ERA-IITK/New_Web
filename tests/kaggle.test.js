import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { fetchBoard, parseCsv } from '../supabase/functions/kaggle-sync/kaggle.js';

const csv = '\uFEFFRank,TeamId,TeamName,LastSubmissionDate,Score,SubmissionCount,TeamMemberUserNames\r\n' +
  '1,7,"Rao, Asha ""A""",2026-12-20 10:00:00,0.91,3,"AshaR,helper"\r\n2,8,ravi,2026-12-21 10:00:00,0.80,1,ravi\r\n';
const team = (teamId, teamName, score) => ({ teamId, teamName, score, submissionDate: '2026-12-20T10:00:00Z' });

function kaggle({ pages, zip = zipSync({ 'era-publicleaderboard.csv': strToU8(csv) }), status = 200 }) {
  const calls = [];
  const fetcher = async (url, { headers }) => {
    calls.push(url);
    assert.equal(headers.authorization, 'Bearer t');
    if (status !== 200) return new Response('', { status });
    if (url.includes('/download')) return zip ? new Response(zip) : new Response('', { status: 500 });
    const token = new URL(url).searchParams.get('pageToken');
    const i = Number(token ?? 0);
    return Response.json({ submissions: pages[i], nextPageToken: pages[i + 1] ? String(i + 1) : '' });
  };
  return { calls, fetcher };
}

test('csv with quotes, commas, BOM and CRLF', () => {
  assert.deepEqual(parseCsv(csv).map((r) => [r.TeamId, r.TeamName, r.TeamMemberUserNames]),
    [['7', 'Rao, Asha "A"', 'AshaR,helper'], ['8', 'ravi', 'ravi']]);
});

test('follows pages, keeps Kaggle order, attaches usernames', async () => {
  // view order differs from the CSV, as it does once private scores are out: view wins
  const { fetcher } = kaggle({ pages: [[team(8, 'ravi', '0.88')], [team(8, 'ravi', '0.88'), team(7, 'Rao', '0.85')]] });
  const { rows, warning } = await fetchBoard('era-ball', 'Bearer t', fetcher);
  assert.equal(warning, null);
  assert.deepEqual(rows.map((r) => [r.rank, r.team_id, r.score, r.members]), [[1, 8, '0.88', ['ravi']], [2, 7, '0.85', ['ashar', 'helper']]]);
});

test('without usernames it falls back to team names and says so', async () => {
  const { fetcher } = kaggle({ pages: [[team(8, 'Ravi', '0.88')]], zip: null });
  const { rows, warning } = await fetchBoard('era-ball', 'Bearer t', fetcher);
  assert.deepEqual(rows[0].members, ['ravi']);
  assert.match(warning, /team name/);
});

test('empty board and plain-words errors', async () => {
  assert.deepEqual((await fetchBoard('era-ball', 'Bearer t', kaggle({ pages: [[]] }).fetcher)).rows, []);
  for (const [status, words] of [[401, /token/], [403, /no access/], [404, /no competition/]]) {
    await assert.rejects(fetchBoard('era-ball', 'Bearer t', kaggle({ pages: [[]], status }).fetcher), words);
  }
});

test('a board too long to copy says so', async () => {
  let n = 0;
  const endless = async (url) => (url.includes('/view')
    ? Response.json({ submissions: [{ teamId: ++n, teamName: `t${n}`, score: '1' }], nextPageToken: 'more' })
    : new Response('', { status: 404 }));
  const { rows, warning } = await fetchBoard('big', 'x', endless);
  assert.equal(rows.length, 50);
  assert.match(warning, /Only the first 50 teams/);
});
