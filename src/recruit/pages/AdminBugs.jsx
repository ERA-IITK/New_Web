import React, { useState } from 'react';
import { rpc } from '../backend';
import { useBounty } from '../bounty';
import { localTime, useAction, usePortal, when } from '../lib';
import { Button, Field, Problem } from '../ui';

const needsWork = (b) => b.status === 'new' || (b.status === 'accepted' && b.fixes.some((f) => f.status === 'new') && !b.fixes.some((f) => f.status === 'accepted'));
export const bugsWaiting = (data) => data.bugs.filter(needsWork).length;
const label = (b) => (b.status === 'new' ? 'New report' : b.status === 'accepted' ? (needsWork(b) ? 'Fix to check' : b.fixes.some((f) => f.status === 'accepted') ? 'Fixed' : 'Accepted, no fix yet') : b.status === 'duplicate' ? `Duplicate of ${b.duplicate_of}` : 'Not accepted');

export default function AdminBugs({ data, refresh, id }) {
  const [all, setAll] = useState(false);
  const settings = id === 'settings' || !data.bugs.length;
  const list = data.bugs.filter((b) => all || needsWork(b));
  const chosen = settings ? null : data.bugs.find((b) => b.id === Number(id)) ?? list[0];
  return (
    <div className="review">
      <div className="queue">
        <a className="button" href="#/admin/bugs/settings">Bounty settings</a>
        {data.bugs.length > 0 && <select aria-label="Show" value={all ? 'all' : 'todo'} onChange={(e) => setAll(e.target.value === 'all')}><option value="todo">To check</option><option value="all">All reports</option></select>}
        {list.length === 0 && <p>{data.bugs.length ? 'Nothing waiting.' : 'No reports yet.'}</p>}
        <ul>
          {list.map((b) => (
            <li key={b.id}>
              <a href={`#/admin/bugs/${b.id}`} aria-current={b === chosen ? 'true' : undefined}>
                <b>{b.title}</b><span>{b.id}. {b.by}{b.is_security && ', security'}</span><small>{label(b)}</small>
              </a>
            </li>
          ))}
        </ul>
      </div>
      {settings ? <Settings key={JSON.stringify(data.bounty)} bounty={data.bounty} refresh={refresh} /> : chosen ? <Judge key={`${chosen.id}${chosen.status}`} bug={chosen} bugs={data.bugs} refresh={refresh} /> : <p>All reports are checked.</p>}
    </div>
  );
}

function Judge({ bug: b, bugs, refresh }) {
  const { say } = usePortal();
  const [note, setNote] = useState(b.note);
  const [security, setSecurity] = useState(b.is_security);
  const [twin, setTwin] = useState(b.duplicate_of ?? '');
  const earlier = bugs.filter((x) => x.id < b.id && x.status !== 'duplicate' && x.status !== 'rejected');
  const judge = useAction(async (status, severity = 'major') => {
    await rpc('admin_judge_bug', { p_id: b.id, p_status: status, p_severity: severity, p_security: security, p_duplicate_of: twin ? Number(twin) : null, p_note: note });
    location.hash = `#/admin/bugs/${b.id}`; // stay here: there may be a fix to check
    say({ accepted: 'Accepted.', duplicate: 'Marked as a duplicate.', rejected: 'Not accepted.' }[status]);
    await refresh(); // the server works out the points
  });
  return (
    <section className="reviewer">
      <h2>{b.title}</h2>
      <p className="meta">Bug {b.id} by {b.by}, {b.email}. {when(b.created_at)}, {b.in_window ? 'inside' : 'after'} the report window. {b.area === 'task' ? 'Task material' : 'Website'}.</p>
      <p className="quote">{b.steps}</p>
      {b.link && <p><a href={b.link} target="_blank" rel="noreferrer">{b.link}</a></p>}
      <p className="status" data-done={b.status === 'accepted' || undefined}>{label(b)}{b.status === 'accepted' && `. Report earns ${b.points}`}</p>
      <label className="check"><input type="checkbox" checked={security} onChange={(e) => setSecurity(e.target.checked)} /> Security problem. Stays hidden from other recruits and always earns points.</label>
      <Field label="Note to the reporter" hint="Needed if you do not accept it."><textarea rows="3" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="row">
        <Button busy={judge.is('accepted')} disabled={judge.busy} onClick={() => judge.run('accepted')}>Accept</Button>
        <Button quiet busy={judge.is('accepted', 'minor')} disabled={judge.busy} onClick={() => judge.run('accepted', 'minor')}>Accept as small</Button>
        <Button quiet busy={judge.is('rejected')} disabled={judge.busy || !note.trim()} onClick={() => judge.run('rejected')}>Do not accept</Button>
      </div>
      {earlier.length > 0 && (
        <div className="row">
          <select aria-label="Earlier report" value={twin} onChange={(e) => setTwin(e.target.value)}><option value="">Same as an earlier report?</option>{earlier.map((x) => <option key={x.id} value={x.id}>{x.id}. {x.title}</option>)}</select>
          <Button quiet busy={judge.is('duplicate')} disabled={judge.busy || !twin} onClick={() => judge.run('duplicate')}>Mark as duplicate</Button>
        </div>
      )}
      <Problem>{judge.error}</Problem>
      {b.fixes.map((f) => <Fix key={`${f.id}${f.status}`} fix={f} bug={b} refresh={refresh} />)}
    </section>
  );
}

function Fix({ fix: f, bug, refresh }) {
  const { say } = usePortal();
  const [reply, setReply] = useState(f.reply);
  const judge = useAction(async (status) => {
    await rpc('admin_judge_fix', { p_id: f.id, p_status: status, p_reply: reply });
    say(status === 'accepted' ? 'Fix accepted.' : 'Fix not accepted.');
    await refresh();
  });
  return (
    <div className="older kaggle-box">
      <p><b>Fix by {f.by}</b>, {when(f.created_at)}. {{ new: 'Waiting', accepted: 'Accepted', rejected: 'Not accepted' }[f.status]}.</p>
      <p><a href={f.link} target="_blank" rel="noreferrer">{f.link}</a></p>
      {f.note && <p className="quote">{f.note}</p>}
      <Field label="Reply"><input value={reply} onChange={(e) => setReply(e.target.value)} /></Field>
      <div className="row">
        <Button quiet busy={judge.is('accepted')} disabled={judge.busy || bug.status !== 'accepted' || f.status === 'accepted'} onClick={() => judge.run('accepted')}>Accept fix</Button>
        <Button quiet busy={judge.is('rejected')} disabled={judge.busy || !reply.trim() || f.status === 'rejected'} onClick={() => judge.run('rejected')}>Do not accept</Button>
      </div>
      {bug.status !== 'accepted' && <p className="hint">Accept the report before its fix.</p>}
      <Problem>{judge.error}</Problem>
    </div>
  );
}

function Settings({ bounty, refresh }) {
  const { say, change: refreshHome } = usePortal();
  const [b, setB] = useState(bounty);
  const state = useBounty(bounty.is_published ? bounty : null);
  const set = (k, v) => setB({ ...b, [k]: v });
  const saved = b === bounty; // the announcement is written from what is saved, not from what is being typed
  const save = useAction(async () => {
    await rpc('admin_save_bounty', { p: b });
    say('Saved.');
    refresh();
    refreshHome();
  });
  const num = (k, name, max = 100) => <Field label={name}><input type="number" required min={k === 'report_hours' ? 1 : 0} max={max} value={b[k]} onChange={(e) => set(k, e.target.value)} /></Field>;
  const time = (k, name, hint) => <Field label={name} hint={hint}><input type="datetime-local" required={k === 'starts_at' && b.is_published} value={localTime(b[k])} onChange={(e) => set(k, e.target.value ? new Date(e.target.value).toISOString() : null)} /></Field>;
  return (
    <form className="reviewer" onSubmit={(e) => { e.preventDefault(); save.run(); }}>
      <h2>Bug bounty</h2>
      <p>{state ? state.text : 'Recruits cannot see it yet'}.</p>
      <div className="pair even">{time('starts_at', 'Starts')}{time('ends_at', 'Ends (optional)', 'Mandatory work handed in after this does not unlock bounty points.')}</div>
      <div className="pair even">{num('report_hours', 'Hours when reports earn points', 720)}{num('cap', 'Most points per person', 1000)}</div>
      <div className="trio">{num('report_points', 'Report')}{num('fix_points', 'Fix')}{num('minor_points', 'Small slip')}</div>
      <Field label="Code address" hint="Recruits copy the site from here to look for bugs, so it must be public."><input type="url" required value={b.repo_url} onChange={(e) => set('repo_url', e.target.value)} /></Field>
      <label className="check"><input type="checkbox" checked={b.is_published} onChange={(e) => set('is_published', e.target.checked)} /> Show it to recruits. Before the start they see a countdown.</label>
      <Problem>{save.error}</Problem>
      <div className="row"><Button type="submit" busy={save.busy}>Save</Button>{saved && bounty.starts_at && <a className="button" href="#/admin/news/bounty">Announce it</a>}</div>
      <p className="hint">{saved ? 'If you change the time after announcing it, update the announcement too.' : 'Save first, then announce it.'}</p>
    </form>
  );
}
