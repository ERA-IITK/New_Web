import React, { useEffect, useMemo, useRef, useState } from 'react';
import { backend, fresh, rpc } from '../backend';
import { go, kaggleSlug, kaggleUrl, localTime, useAction, useCached, usePortal, when } from '../lib';
import { Button, Field, FileButton, Problem, Scene } from '../ui';
import { scenes } from '../ascii';
import AdminNews from './AdminNews';
import AdminMessages from './AdminMessages';
import AdminBugs, { bugsWaiting } from './AdminBugs';
import AdminVisits from './AdminVisits';
import AdminQuestions, { questionsWaiting } from './AdminQuestions';

export default function Admin({ tab, id }) {
  const { data, error, refresh, change } = useCached('era:admin', () => fresh('admin_data'));
  // New submissions should appear while this page stays open.
  useEffect(() => {
    refresh();
    const timer = setInterval(() => document.visibilityState === 'visible' && refresh(), 60000);
    return () => clearInterval(timer);
  }, [tab, refresh]);
  if (!data) return <main className="page">{error ? <Problem>{error}</Problem> : <div className="blank" aria-busy="true" />}</main>;
  const waiting = data.submissions.filter((s) => s.status === 'submitted').length;
  const unanswered = data.messages.filter((m) => !m.is_done).length;
  const props = { data, refresh, change, id };
  return (
    <main className="page">
      <h1 className="sr-only">Admin</h1>
      <nav className="tabs" aria-label="Admin">
        {[['review', `Review${waiting ? ` (${waiting})` : ''}`], ['tasks', 'Tasks'], ['people', `Recruits (${data.recruits.length})`], ['news', 'News'], ['questions', `Q&A${questionsWaiting(data) ? ` (${questionsWaiting(data)})` : ''}`], ['bugs', `Bugs${bugsWaiting(data) ? ` (${bugsWaiting(data)})` : ''}`], ['messages', `Messages${unanswered ? ` (${unanswered})` : ''}`], ['visitors', 'Visitors']].map(([to, name]) => (
          <a key={to} href={`#/admin/${to}`} aria-current={tab === to ? 'page' : undefined}>{name}</a>
        ))}
      </nav>
      <Problem>{error}</Problem>
      {tab === 'tasks' ? <TaskEditor {...props} /> : tab === 'people' ? <People {...props} /> : tab === 'news' ? <AdminNews {...props} /> : tab === 'questions' ? <AdminQuestions {...props} /> : tab === 'bugs' ? <AdminBugs {...props} /> : tab === 'messages' ? <AdminMessages {...props} /> : tab === 'visitors' ? <AdminVisits /> : <Review {...props} />}
    </main>
  );
}

// ───────────────────────── review ─────────────────────────

function Review({ data, change, id }) {
  const [show, setShow] = useState('submitted');
  const [taskId, setTaskId] = useState('');
  const tasks = useMemo(() => new Map(data.domains.filter((d) => d.task).map((d) => [d.task.id, { ...d.task, domain: d.name }])), [data]);
  const people = useMemo(() => new Map(data.recruits.map((r) => [r.id, r])), [data]);
  const list = data.submissions.filter((s) => (show === 'all' || s.status === show) && (!taskId || s.task_id === Number(taskId)));
  // Hold on to the open entry, so a background refresh cannot swap it while someone is typing.
  const held = useRef(null);
  const chosen = data.submissions.find((s) => s.id === Number(id || held.current)) ?? list[0];
  held.current = chosen?.id ?? null;
  const filter = (set) => (e) => { held.current = null; set(e.target.value); if (id) location.hash = '#/admin/review'; };

  const [, redraw] = useState();
  const next = async (result) => {
    const i = list.findIndex((s) => s.id === chosen.id);
    const after = list[i + 1] ?? list.find((s) => s.id !== chosen.id);
    await go(`#/admin/review${after ? `/${after.id}` : ''}`);
    change((d) => ({ ...d, submissions: d.submissions.map((s) => (s.id === chosen.id ? { ...s, ...result } : s)) }));
    if (after) return;
    held.current = null; // only after the address changed, or a redraw would hold the same entry again
    redraw({});
  };

  return (
    <div className="review">
      <div className="queue">
        <div className="filters">
          <select aria-label="Status" value={show} onChange={filter(setShow)}>
            <option value="submitted">To review</option><option value="reviewed">Scored</option><option value="returned">Sent back</option><option value="all">All</option>
          </select>
          <select aria-label="Task" value={taskId} onChange={filter(setTaskId)}>
            <option value="">Every task</option>{[...tasks.values()].filter((t) => t.kind === 'review').map((t) => <option key={t.id} value={t.id}>{t.domain}</option>)}
          </select>
        </div>
        {list.length === 0 && <p>{show === 'submitted' ? 'Nothing waiting for review.' : 'Nothing here.'}</p>}
        <ul>
          {list.map((s) => (
            <li key={s.id}>
              <a href={`#/admin/review/${s.id}`} aria-current={s === chosen ? 'true' : undefined}>
                <b>{people.get(s.user_id)?.full_name ?? 'Team member'}</b>
                <span>{tasks.get(s.task_id)?.domain}</span>
                <small>{s.status === 'reviewed' ? `${s.score} points` : when(s.created_at)}</small>
              </a>
            </li>
          ))}
        </ul>
      </div>
      {chosen && <Reviewer key={chosen.id} sub={chosen} task={tasks.get(chosen.task_id)} person={people.get(chosen.user_id)} onDone={next} />}
    </div>
  );
}

function Reviewer({ sub, task, person, onDone }) {
  const { say } = usePortal();
  const [score, setScore] = useState(sub.score ?? '');
  const [feedback, setFeedback] = useState(sub.feedback);
  const [older, setOlder] = useState([]);
  const save = useAction(async (status) => {
    const result = { status, score: status === 'reviewed' ? Number(score) : null };
    await rpc('admin_review', { p_id: sub.id, p_status: status, p_score: result.score, p_feedback: feedback });
    say(status === 'reviewed' ? `Saved ${score} for ${person?.full_name ?? 'this entry'}.` : 'Sent back.');
    await onDone({ ...result, feedback });
  });
  useEffect(() => {
    if (sub.attempt > 1) rpc('admin_attempts', { p_user: sub.user_id, p_task: sub.task_id }).then((a) => setOlder(a.filter((x) => x.id !== sub.id)), () => {});
  }, [sub]);
  const valid = score !== '' && Number(score) >= 0 && Number(score) <= task.max_points;
  const Work = ({ s }) => (
    <>
      {s.link && <p><a href={s.link} target="_blank" rel="noreferrer">{s.link}</a>{s.link_checked === false && <small className="hint"> Not checked: Drive or GitHub did not answer when this was submitted.</small>}</p>}
      {s.file_path && <FileButton path={s.file_path} name={s.file_name} />}
      {s.note && <p className="quote">{s.note}</p>}
    </>
  );
  return (
    <section className="reviewer">
      <h2>{person?.full_name ?? 'Team member'}</h2>
      <p className="meta">{person && `${person.roll_no}, ${person.email}. `}{task.title}. Attempt {sub.attempt}, {when(sub.created_at)}.</p>
      <Work s={sub} />
      <form onSubmit={(e) => { e.preventDefault(); if (valid) save.run('reviewed'); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && valid) { e.preventDefault(); save.run('reviewed'); } }}>
        <Field label={`Score out of ${task.max_points}`}>
          <input type="number" min="0" max={task.max_points} step="any" value={score} onChange={(e) => setScore(e.target.value)} />
        </Field>
        <Field label="Feedback" hint="The recruit sees this."><textarea rows="5" value={feedback} onChange={(e) => setFeedback(e.target.value)} /></Field>
        <Problem>{save.error}</Problem>
        <div className="row">
          <Button type="submit" busy={save.is('reviewed')} disabled={save.busy || !valid} title="Ctrl + Enter">Save and open next</Button>
          <Button quiet busy={save.is('returned')} disabled={save.busy || !feedback.trim()} onClick={() => save.run('returned')}>Send back for changes</Button>
        </div>
        <p className="hint">Sending back needs feedback. A mandatory task that is sent back locks their leaderboard until they resubmit.</p>
      </form>
      {sub.reviewed_by && <p className="hint">Last reviewed by {sub.reviewed_by}, {when(sub.reviewed_at)}.</p>}
      {older.length > 0 && <details><summary>Earlier attempts ({older.length})</summary>{older.map((s) => <div key={s.id} className="older"><b>Attempt {s.attempt}</b>{s.status === 'reviewed' && `, ${s.score} points`}<Work s={s} /></div>)}</details>}
    </section>
  );
}

// ───────────────────────── tasks ─────────────────────────

const blank = { name: '', blurb: '', art: 'ball', task: { title: '', brief: '', kind: 'review', is_mandatory: false, is_published: false, max_points: 100, deadline: null, kaggle_slug: null } };
const ART = { gear: 'Gears', field: 'Football field', path: 'Path planner', track: 'Ball tracker', ball: 'Football', bug: 'Beetle' };

function TaskEditor({ data, refresh, id }) {
  const chosen = id === 'new' ? blank : data.domains.find((d) => d.id === Number(id)) ?? data.domains[0] ?? blank;
  return (
    <div className="review">
      <div className="queue">
        <ul>
          {data.domains.map((d) => (
            <li key={d.id}>
              <a href={`#/admin/tasks/${d.id}`} aria-current={d === chosen ? 'true' : undefined}>
                <b>{d.name}</b><span>{d.task?.title ?? 'No task yet'}</span>
                <small>{d.task?.is_published ? (d.task.is_mandatory ? 'Live, mandatory' : 'Live, optional') : 'Hidden'}</small>
              </a>
            </li>
          ))}
        </ul>
        <a className="button" href="#/admin/tasks/new">Add a domain</a>
      </div>
      <DomainForm key={chosen.id ?? 'new'} domain={chosen} refresh={refresh} />
    </div>
  );
}

function DomainForm({ domain, refresh }) {
  const { say, change: refreshHome } = usePortal();
  const [d, setD] = useState({ ...domain, task: { ...blank.task, ...domain.task } });
  const t = d.task;
  const set = (k) => (e) => setD({ ...d, [k]: e.target.value });
  const setT = (k, v) => setD({ ...d, task: { ...t, [k]: v } });
  const save = useAction(async () => {
    const id = await rpc('admin_save_domain', { p: { ...d, task: { ...t, kaggle_slug: kaggleSlug(t.kaggle_slug ?? '') } } });
    say('Saved.');
    const all = Promise.all([refresh(), refreshHome()]);
    if (domain.id) return;
    await all; // the new one has to be in the list before it can be opened
    location.hash = `#/admin/tasks/${id}`;
  });
  const sync = useAction(async () => {
    const { synced } = await (await backend()).syncKaggle(domain.task.id);
    refresh();
    if (!synced.length) return say('Already copied within the last minute.');
    if (synced[0].teams === null) throw new Error(synced[0].message);
    return say(`Copied ${synced[0].teams} teams from Kaggle.`);
  });
  const live = domain.task; // what the server has, as opposed to what is being typed

  return (
    <form className="reviewer" onSubmit={(e) => { e.preventDefault(); save.run(); }}>
      <Field label="Domain"><input required maxLength="80" value={d.name} onChange={set('name')} /></Field>
      <Field label="One line about the domain"><input maxLength="160" value={d.blurb} onChange={set('blurb')} /></Field>
      <Field label="Picture">
        <select value={d.art} onChange={set('art')}>{Object.keys(scenes).map((k) => <option key={k} value={k}>{ART[k] ?? k}</option>)}</select>
      </Field>
      <div className="preview"><Scene name={d.art} label={ART[d.art]} /></div>
      <Field label="Task title"><input required maxLength="120" value={t.title} onChange={(e) => setT('title', e.target.value)} /></Field>
      <Field label="Brief" hint="Leave an empty line between paragraphs. Start lines with - for a list. Links work on their own.">
        <textarea rows="9" value={t.brief} onChange={(e) => setT('brief', e.target.value)} />
      </Field>
      <fieldset className="choices">
        <legend>How is it scored?</legend>
        <label><input type="radio" name="kind" checked={t.kind === 'review'} onChange={() => setT('kind', 'review')} /> By a reviewer</label>
        <label><input type="radio" name="kind" checked={t.kind === 'kaggle'} onChange={() => setT('kind', 'kaggle')} /> By a Kaggle competition</label>
      </fieldset>
      {t.kind === 'kaggle' && (
        <div className="kaggle-box">
          <Field label="Kaggle competition" hint={t.kaggle_slug ? kaggleUrl(kaggleSlug(t.kaggle_slug)) : 'Paste the competition link.'}>
            <input value={t.kaggle_slug ?? ''} placeholder="https://www.kaggle.com/competitions/" onChange={(e) => setT('kaggle_slug', e.target.value)}
              onBlur={(e) => setT('kaggle_slug', kaggleSlug(e.target.value))} />
          </Field>
          {live?.kaggle_slug && live.kaggle_slug === t.kaggle_slug && (
            <>
              <Button quiet busy={sync.busy} onClick={() => sync.run()}>{sync.busy ? 'Copying the board' : 'Copy the board now'}</Button>
              <p className="hint">{live.kaggle_synced_at ? `${live.kaggle_teams} teams, copied ${when(live.kaggle_synced_at)}.` : 'Not copied yet.'}</p>
            </>
          )}
          <Problem>{sync.error || (live?.kaggle_slug === t.kaggle_slug && live?.kaggle_error)}</Problem>
        </div>
      )}
      <div className="pair">
        <Field label="Points"><input type="number" required min="1" max="1000" value={t.max_points} onChange={(e) => setT('max_points', e.target.value)} /></Field>
        <Field label="Deadline (optional)"><input type="datetime-local" value={localTime(t.deadline)} onChange={(e) => setT('deadline', e.target.value ? new Date(e.target.value).toISOString() : null)} /></Field>
      </div>
      <label className="check"><input type="checkbox" checked={t.is_mandatory} onChange={(e) => setT('is_mandatory', e.target.checked)} /> Mandatory. Recruits must finish it to open the leaderboard.</label>
      <label className="check"><input type="checkbox" checked={t.is_published} onChange={(e) => setT('is_published', e.target.checked)} /> Live. Recruits can see it.</label>
      <Problem>{save.error}</Problem>
      <Button type="submit" busy={save.busy}>Save</Button>
    </form>
  );
}

// ───────────────────────── recruits ─────────────────────────

function People({ data, change }) {
  const { me, say, is_open: isOpen, change: changeHome } = usePortal();
  const [q, setQ] = useState('');
  const [email, setEmail] = useState('');
  const tasks = data.domains.filter((d) => d.task?.is_published).map((d) => ({ ...d.task, domain: d.name }));
  const latest = useMemo(() => new Map(data.submissions.map((s) => [`${s.user_id}:${s.task_id}`, s])), [data]);
  const cell = (r, t) => {
    if (t.kind === 'kaggle') return r.done.includes(t.id) ? 'On board' : '';
    const s = latest.get(`${r.id}:${t.id}`);
    return !s ? '' : s.status === 'reviewed' ? String(s.score) : s.status === 'returned' ? 'Sent back' : 'To review';
  };
  const list = data.recruits.filter((r) => `${r.full_name} ${r.roll_no} ${r.email} ${r.kaggle_username ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));

  const download = () => {
    // A leading = + - @ would run as a formula when the file is opened in Excel.
    const safe = (v) => `"${String(v ?? '').replace(/^[=+\-@\t]/, "'$&").replace(/"/g, '""')}"`;
    const lines = [['Name', 'Roll number', 'Email', 'Kaggle', ...tasks.map((t) => t.domain), 'Leaderboard open'],
      ...list.map((r) => [r.full_name, r.roll_no, r.email, r.kaggle_username, ...tasks.map((t) => cell(r, t)), r.unlocked ? 'Yes' : 'No'])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`\uFEFF${lines.map((l) => l.map(safe).join(',')).join('\r\n')}`], { type: 'text/csv' }));
    a.download = 'era-recruits.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const setAdmin = useAction(async (who, on) => {
    await rpc('admin_set_admin', { p_email: who, p_on: on });
    setEmail('');
    const other = data.admins.filter((a) => a !== who.trim().toLowerCase());
    change((all) => ({ ...all, admins: on ? [...other, who.trim().toLowerCase()].sort() : other }));
    say(on ? `${who} is an admin now.` : `${who} is no longer an admin.`);
  });

  const setOpen = useAction(async (open) => {
    await rpc('admin_set_open', { p_open: open });
    changeHome((h) => ({ ...h, is_open: open }));
    say(open ? 'Open. Anyone with an IITK email can sign in now.' : 'Closed. Only admins can sign in now.');
  });

  return (
    <>
      <div className="row">
        <p>{isOpen ? 'The portal is open to everyone with an IITK email.' : 'The portal is closed. Only admins can sign in.'}</p>
        <Button quiet busy={setOpen.busy} onClick={() => setOpen.run(!isOpen)}>{isOpen ? 'Close the portal' : 'Open the portal'}</Button>
      </div>
      <Problem>{setOpen.error}</Problem>
      <div className="row spread">
        <input type="search" aria-label="Search recruits" placeholder="Search name, roll number, email" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button quiet onClick={download}>Download CSV</Button>
      </div>
      <div className="scroll">
        <table className="board people">
          <thead><tr><th scope="col">Name</th><th scope="col">Roll no.</th><th scope="col">Kaggle</th>{tasks.map((t) => <th scope="col" key={t.id}>{t.domain}{t.is_mandatory && ' *'}</th>)}<th scope="col">Board</th></tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td>{r.full_name || 'No name yet'}<small>{r.email}</small></td><td>{r.roll_no}</td><td>{r.kaggle_username}</td>
                {tasks.map((t) => { const s = latest.get(`${r.id}:${t.id}`); return <td key={t.id}>{s ? <a href={`#/admin/review/${s.id}`}>{cell(r, t)}</a> : cell(r, t)}</td>; })}
                <td>{r.unlocked ? 'Open' : 'Locked'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">* mandatory</p>
      <section className="admins">
        <h2>Admins</h2>
        <ul>{data.admins.map((a) => <li key={a}>{a} {a !== me.email && <button type="button" className="plain" disabled={setAdmin.busy} aria-busy={setAdmin.is(a, false) || undefined} onClick={() => setAdmin.run(a, false)}>Remove</button>}</li>)}</ul>
        <form className="row" onSubmit={(e) => { e.preventDefault(); setAdmin.run(email, true); }}>
          <input type="email" required aria-label="New admin's IITK email" placeholder="name@iitk.ac.in" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" quiet busy={setAdmin.is(email, true)} disabled={setAdmin.busy}>Add admin</Button>
        </form>
        <Problem>{setAdmin.error}</Problem>
      </section>
    </>
  );
}
