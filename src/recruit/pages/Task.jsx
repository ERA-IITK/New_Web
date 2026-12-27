import React, { useRef, useState } from 'react';
import { backend, extension, rpc, TYPES } from '../backend';
import { cache, isPast, kaggleUrl, kaggleUser, statusOf, useAction, usePortal, when } from '../lib';
import { Button, Field, FileButton, Problem, Prose, Scene } from '../ui';
import Film from '../Film';
import { prepare } from '../clean';
import { readLink } from '../../../supabase/functions/files/link.js';

const MB = 1024 * 1024;

export default function Task({ id }) {
  const { tasks } = usePortal();
  const task = tasks.find((t) => t.id === id);
  if (!task) return <main className="page narrow"><h1>This task is not open</h1><p><a href="#/">Back to tasks</a></p></main>;
  const closed = isPast(task.deadline);

  return (
    <main className="page task">
      <div className="task-art" data-done={task.done || undefined}><Scene name={task.art} cols={96} rows={18} label={`${task.domain}, drawn in text characters`} /></div>
      <article>
        <p className="crumb"><a href="#/">Tasks</a> / {task.domain}</p>
        <h1>{task.title}</h1>
        <p className="meta">
          {task.is_mandatory ? 'Mandatory' : 'Optional'}. {task.max_points} points. {task.deadline ? `${closed ? 'Closed' : 'Due'} ${when(task.deadline)}.` : 'No deadline.'}
        </p>
        {task.blurb && <p><b>{task.blurb}</b></p>}
        <Prose text={task.brief} />
        <p><a href={`#/questions/${task.id}`}>Questions about this task</a></p>
      </article>
      <aside>
        <p className="status" data-done={task.done || undefined}>{statusOf(task)}</p>
        {task.kind === 'kaggle' ? <Kaggle task={task} /> : closed ? <p>Submissions for this task are closed.</p> : <Submit task={task} />}
      </aside>
      {task.attempts && <Attempts task={task} />}
      <Film name="happen" />
    </main>
  );
}

function Submit({ task }) {
  const { change, say } = usePortal();
  const draftKey = `era:draft:${task.id}`;
  const [draft, setDraft] = useState(() => cache.get(draftKey) ?? { link: '', note: '' });
  const [file, setFile] = useState(null);
  const edit = (k) => (e) => { const d = { ...draft, [k]: e.target.value }; setDraft(d); cache.set(draftKey, d); };

  // The link is looked at as soon as it is typed, so that Submit does not have to wait for Google or GitHub.
  const looked = useRef({});
  const look = (link) => {
    const { of, at, answer } = looked.current;
    if (of === link && Date.now() - at < 30 * 60000) return answer; // the server remembers it for an hour
    const mine = { of: link, at: Date.now(), answer: backend().then((b) => b.checkLink(link)) };
    looked.current = mine;
    mine.answer.catch(() => { if (looked.current === mine) looked.current = {}; }); // they may share it now, so look again next time
    return mine.answer;
  };
  const lookEarly = () => {
    const link = draft.link.trim();
    if (link && !readLink(link).problem) look(link).catch(() => {}); // Submit says what is wrong
  };

  const send = useAction(async () => {
    const link = draft.link.trim();
    if (link) {
      const { problem } = readLink(link);
      if (problem) throw new Error(problem);
      await look(link);
    }
    let path = null;
    if (file) {
      if (!file.size) throw new Error('That file is empty.');
      if (!Object.hasOwn(TYPES, extension(file.name))) throw new Error('Files must be PDF, ZIP, PNG or JPG.');
      const ready = await prepare(file, extension(file.name), 10 * MB);
      if (ready.size > 10 * MB) throw new Error('That file is over 10 MB. Put it on Drive and paste the link instead.');
      // Before Drive, kept as a backup:
      // path = `${me.id}/${task.id}/${Date.now()}.${ext}`;
      // await (await backend()).upload(path, new File([file], file.name, { type: TYPES[ext] }));
      path = await (await backend()).upload(task.id, ready);
    }
    await rpc('submit_task', { p_task: task.id, p_link: link, p_note: draft.note, p_file_path: path, p_file_name: file?.name ?? null });
    cache.set(draftKey, null);
    setDraft({ link: '', note: '' });
    setFile(null);
    say('Submitted.');
    change().then((after) => after?.unlocked && !task.done && say('Submitted. The leaderboard is open to you now.'));
  });

  return (
    <form onSubmit={(e) => { e.preventDefault(); send.run(); }}>
      {/* BACKUP hint: GitHub, Drive, Onshape or anything we can open. Check that it is shared. */}
      <Field label="Link" hint="Google Drive or GitHub only. In Drive, share it with Anyone with the link. On GitHub, make the repository public. Do not change, lock or delete it until the results are out.">
        <input type="url" value={draft.link} onChange={edit('link')} onBlur={lookEarly} placeholder="https://" />
      </Field>
      <Field label="File" hint="PDF, ZIP, PNG or JPG, up to 10 MB. Place and camera details are removed from pictures, and system files from ZIPs.">
        <input type="file" key={file ? 'has' : 'none'} accept=".pdf,.zip,.png,.jpg,.jpeg" onChange={(e) => e.target.files[0] && setFile(e.target.files[0])} hidden={Boolean(file)} />
        {file && <span className="picked">{file.name} <button type="button" className="plain" onClick={(e) => { e.preventDefault(); setFile(null); }}>Remove</button></span>}
      </Field>
      <Field label="Note to the reviewer">
        <textarea rows="4" maxLength="4000" value={draft.note} onChange={edit('note')} />
      </Field>
      <Problem>{send.error}</Problem>
      <Button type="submit" busy={send.busy} disabled={!draft.link.trim() && !file}>
        {send.busy ? 'Submitting' : task.attempts ? 'Submit again' : 'Submit'}
      </Button>
      {task.attempts && <p className="hint">We review your latest attempt.</p>}
    </form>
  );
}

function Kaggle({ task }) {
  const { me, refresh, change, say } = usePortal();
  const [name, setName] = useState(me.kaggle_username ?? '');
  const linked = me.kaggle_username && kaggleUser(name) === me.kaggle_username;

  const link = useAction(async () => {
    await rpc('save_profile', { p_full_name: me.full_name, p_roll_no: me.roll_no, p_kaggle_username: kaggleUser(name) });
    setName(kaggleUser(name));
    change((h) => ({ ...h, me: { ...h.me, kaggle_username: kaggleUser(name) } }));
    say('Kaggle account linked.');
  });
  const check = useAction(async () => {
    const { synced } = await (await backend()).syncKaggle(task.id);
    const after = await refresh();
    if (after.tasks.find((t) => t.id === task.id)?.done) return say(after.unlocked ? 'Found you. The leaderboard is open.' : 'Found you on the board.');
    if (synced.some((s) => s.teams === null)) throw new Error('Kaggle did not answer just now. We try again every 10 minutes.');
    throw new Error(`${me.kaggle_username} is not on the Kaggle board yet. Submit there first, then check again in a minute.`);
  });

  return (
    <ol className="steps">
      <li>
        <form onSubmit={(e) => { e.preventDefault(); link.run(); }}>
          <Field label="Link your Kaggle account" hint="The name after kaggle.com/ in your profile address.">
            <input value={name} autoCapitalize="none" spellCheck="false" placeholder="username" readOnly={task.done}
              onChange={(e) => setName(e.target.value)} />
          </Field>
          {!linked && <Button type="submit" busy={link.busy} disabled={!name}>Link account</Button>}
          <Problem>{link.error}</Problem>
        </form>
      </li>
      <li>
        <p>Join the competition and submit your predictions there.</p>
        <a className="button" href={kaggleUrl(task.kaggle_slug)} target="_blank" rel="noreferrer">Open on Kaggle</a>
      </li>
      <li>
        <p>{task.done ? 'You are on the board. Your best Kaggle score counts.' : 'Your entry shows up here within 10 minutes, or check now.'}</p>
        <Button quiet busy={check.busy} disabled={!linked} onClick={() => check.run()}>{check.busy ? 'Checking Kaggle' : task.done ? 'Refresh from Kaggle' : 'Check now'}</Button>
        <Problem>{check.error}</Problem>
        {task.kaggle_synced_at && <p className="hint">Last copied from Kaggle {when(task.kaggle_synced_at)}.</p>}
      </li>
    </ol>
  );
}

function Attempts({ task }) {
  return (
    <section className="attempts">
      <h2>Your attempts</h2>
      <ol reversed>
        {task.attempts.map((a) => (
          <li key={a.attempt}>
            <p><b>{when(a.created_at)}</b> {a.status === 'reviewed' ? `Scored ${a.score} of ${task.max_points}` : a.status === 'returned' ? 'Sent back' : 'Waiting for review'}</p>
            {a.link && <p><a href={a.link} target="_blank" rel="noreferrer">{a.link}</a></p>}
            {a.file_path && <FileButton path={a.file_path} name={a.file_name} />}
            {a.note && <p className="quote">{a.note}</p>}
            {a.feedback && <div className="feedback"><b>Feedback</b><Prose text={a.feedback} /></div>}
          </li>
        ))}
      </ol>
    </section>
  );
}
