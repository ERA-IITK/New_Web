import React, { useRef, useState } from 'react';
import { rpc } from '../backend';
import { go, useAction, usePortal, when } from '../lib';
import { Button, Field, Problem } from '../ui';

export const questionsWaiting = (data) => (data.questions ?? []).filter((q) => !q.answer).length;

export default function AdminQuestions({ data, change, id }) {
  const [show, setShow] = useState('waiting');
  const all = data.questions ?? []; // missing in a copy saved by an older version
  const list = show === 'waiting' ? all.filter((q) => !q.answer).reverse() : all.filter((q) => show === 'all' || q.is_public);
  // Hold on to the open one, so a background refresh cannot swap it while someone is typing.
  const held = useRef(null);
  const chosen = all.find((q) => q.id === Number(id || held.current)) ?? list[0];
  held.current = chosen?.id ?? null;
  const [, redraw] = useState();
  /** `now` is what the question looks like from here on, or nothing if it was deleted. */
  const done = async (now) => {
    await go('#/admin/questions');
    change((d) => ({ ...d, questions: d.questions.flatMap((q) => (q.id !== chosen.id ? [q] : now ? [{ ...q, ...now }] : [])) }));
    if (show !== 'waiting') return; // editing a shared answer: stay on it
    held.current = null; // only after the address changed, or a redraw would hold the same question again
    redraw({});
  };
  return (
    <div className="review">
      <div className="queue">
        <select aria-label="Show" value={show} onChange={(e) => { held.current = null; setShow(e.target.value); if (id) location.hash = '#/admin/questions'; }}>
          <option value="waiting">To answer</option><option value="public">Shared with recruits</option><option value="all">All questions</option>
        </select>
        {list.length === 0 && <p>{show === 'waiting' && all.length ? 'All answered.' : 'No questions here yet.'}</p>}
        <ul>
          {list.map((q) => (
            <li key={q.id}>
              <a href={`#/admin/questions/${q.id}`} aria-current={q === chosen ? 'true' : undefined}>
                <b className="clip">{q.question}</b>
                <small>{q.by}, {when(q.created_at)}{q.answer && (q.is_public ? ', shared' : ', answered privately')}{q.is_pinned && ', pinned'}</small>
              </a>
            </li>
          ))}
        </ul>
      </div>
      {chosen && <Answer key={chosen.id} q={chosen} data={data} done={done} />}
    </div>
  );
}

function Answer({ q, data, done }) {
  const { say } = usePortal();
  const [a, setA] = useState({ answer: q.answer ?? '', shared: q.shared_question ?? q.question, is_public: q.is_public, is_pinned: q.is_pinned, task: q.task_id ?? '' });
  const [sure, setSure] = useState(false);
  const set = (k, v) => setA({ ...a, [k]: v });
  const save = useAction(async () => {
    await rpc('admin_answer_question', {
      p_id: q.id, p_answer: a.answer, p_public: a.is_public, p_shared_question: a.is_public ? a.shared : null, p_pinned: a.is_pinned, p_task: a.task ? Number(a.task) : null,
    });
    await done({ answer: a.answer, is_public: a.is_public, shared_question: a.is_public ? a.shared : null, is_pinned: a.is_pinned, task_id: a.task ? Number(a.task) : null });
    say(a.is_public ? 'Answered and shared with every recruit.' : `Answered. Only ${q.by} sees it.`);
  });
  const remove = useAction(async () => {
    await rpc('admin_delete_question', { p_id: q.id });
    await done();
    say('Deleted.');
  });
  return (
    <form className="reviewer" onSubmit={(e) => { e.preventDefault(); save.run(); }}>
      <div>
        <h2>{q.by}</h2>
        <p className="meta">{q.email}, {when(q.created_at)}{q.answered_by && `. Answered by ${q.answered_by.split('@')[0]}`}</p>
      </div>
      <p className="asked">{q.question}</p>
      <Field label="Answer" hint="Leave an empty line between paragraphs. Start lines with - for a list. Links work on their own.">
        <textarea required rows="6" maxLength="5000" value={a.answer} onChange={(e) => set('answer', e.target.value)} />
      </Field>
      <fieldset className="choices">
        <legend>Who sees it?</legend>
        <label><input type="radio" name="who" checked={!a.is_public} onChange={() => set('is_public', false)} /> Only {q.by}</label>
        <label><input type="radio" name="who" checked={a.is_public} onChange={() => set('is_public', true)} /> Every signed-in recruit, without the name</label>
      </fieldset>
      {a.is_public && (
        <>
          <Field label="The question as everyone sees it" hint="Take out names, personal details and anything that gives away a solution.">
            <textarea required rows="3" minLength="10" maxLength="1000" value={a.shared} onChange={(e) => set('shared', e.target.value)} />
          </Field>
          <label className="check"><input type="checkbox" checked={a.is_pinned} onChange={(e) => set('is_pinned', e.target.checked)} /> Pin it to the top of the list.</label>
        </>
      )}
      <Field label="Topic">
        <select value={a.task} onChange={(e) => set('task', e.target.value)}>
          <option value="">General</option>
          {data.domains.filter((d) => d.task).map((d) => <option key={d.task.id} value={d.task.id}>{d.name}: {d.task.title}{d.task.is_published ? '' : ' (hidden, so the answer is too)'}</option>)}
        </select>
      </Field>
      <Problem>{save.error || remove.error}</Problem>
      <div className="row">
        <Button type="submit" busy={save.busy}>{q.answer ? 'Update' : a.is_public ? 'Answer and share' : 'Answer'}</Button>
        {sure
          ? <><Button quiet busy={remove.busy} onClick={() => remove.run()}>Yes, delete it</Button><button type="button" className="plain" onClick={() => setSure(false)}>Keep it</button></>
          : <button type="button" className="plain" onClick={() => setSure(true)}>Delete</button>}
      </div>
    </form>
  );
}
