import React, { useEffect, useRef, useState } from 'react';
import { rpc } from '../backend';
import { cache, markAnswersRead, unreadAnswers, useAction, useCached, usePortal, when } from '../lib';
import { search, similar } from '../questions';
import { Button, Field, Problem, Prose } from '../ui';

const DRAFT = 'era:draft:question';

/** Ask on one side, everything already answered on the other. `task` comes from a task page's link. */
export default function Questions({ task }) {
  const { tasks, questions_mark: mark } = usePortal();
  const { data: shared, error, refresh } = useCached('era:questions', () => rpc('public_questions'));
  const seen = useRef(mark);
  useEffect(() => { // the live signal refreshes portal_home, and its mark tells us when the shared list changed
    if (seen.current !== mark) { seen.current = mark; refresh(); }
  }, [mark, refresh]);
  const about = tasks.some((t) => t.id === task) ? task : null;
  return (
    <main className="page qna">
      <div className="lead">
        <h1>Q&amp;A</h1>
        <p>Ask us about a task or the team. Similar answers show up while you type.</p>
      </div>
      <div className="qna-side">
        <Ask about={about} shared={shared ?? []} />
        <Mine />
      </div>
      <Shared about={about} list={shared} error={error} />
    </main>
  );
}

const Topics = ({ general }) => {
  const { tasks } = usePortal();
  return <><option value="">{general}</option>{tasks.map((t) => <option key={t.id} value={t.id}>{t.domain}: {t.title}</option>)}</>;
};

function Ask({ about, shared }) {
  const { refresh, say } = usePortal();
  const [text, setText] = useState(() => cache.get(DRAFT) ?? '');
  const [topic, setTopic] = useState(about ?? '');
  const alike = similar(shared, text);
  const write = (value) => { setText(value); cache.set(DRAFT, value || null); };
  const send = useAction(async () => {
    await rpc('ask_question', { p_question: text, p_task: topic ? Number(topic) : null });
    write('');
    await refresh();
    say('Asked. The answer will show up here.');
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); send.run(); }}>
      <h2>Ask a question</h2>
      <Field label="What is it about?">
        <select value={topic} onChange={(e) => setTopic(e.target.value)}><Topics general="General" /></select>
      </Field>
      <Field label="Your question" hint="Only the admins see it. If they share the answer with every recruit, your name is left out.">
        <textarea required minLength="10" maxLength="1000" rows="4" value={text} onChange={(e) => write(e.target.value)} />
      </Field>
      {alike.length > 0 && <div className="alike"><p><b>Already answered?</b></p>{alike.map((q) => <Answered key={q.id} q={q} />)}</div>}
      <Problem>{send.error}</Problem>
      <Button type="submit" busy={send.busy} disabled={text.trim().length < 10}>{send.busy ? 'Sending' : 'Ask'}</Button>
    </form>
  );
}

function Mine() {
  const { questions } = usePortal();
  const [fresh] = useState(() => new Set(unreadAnswers(questions).map((q) => q.id))); // opened when the page opens
  useEffect(() => { markAnswersRead(questions); }, [questions]);
  if (!questions.length) return null;
  return (
    <section className="qna-list">
      <h2>Your questions</h2>
      {questions.map((q) => (q.answer
        ? <Answered key={q.id} q={q} open={fresh.has(q.id)} note={`Answered ${when(q.answered_at)}${q.is_public ? ', shared with everyone' : ', only you can see it'}`} />
        : <div key={q.id} className="waiting"><p>{q.question}</p><small>Waiting for an answer, asked {when(q.created_at)}</small></div>))}
    </section>
  );
}

function Shared({ about, list, error }) {
  const { tasks } = usePortal();
  const [text, setText] = useState('');
  const [topic, setTopic] = useState(about ?? '');
  if (!list) return <section>{error ? <Problem>{error}</Problem> : <div className="blank" aria-busy="true" />}</section>;
  const found = search(list, text).filter((q) => !topic || q.task_id === Number(topic));
  const groups = [
    ['Pinned', found.filter((q) => q.is_pinned)],
    ['General', found.filter((q) => !q.is_pinned && !q.task_id)],
    ...tasks.map((t) => [t.domain, found.filter((q) => !q.is_pinned && q.task_id === t.id)]),
  ].filter(([, items]) => items.length);
  return (
    <section className="qna-all" aria-label="Answered questions">
      <div className="qna-find">
        <input type="search" aria-label="Search the answers" placeholder="Search the answers" value={text} onChange={(e) => setText(e.target.value)} />
        <select aria-label="Topic" value={topic} onChange={(e) => setTopic(e.target.value)}><Topics general="Every topic" /></select>
      </div>
      <Problem>{error}</Problem>
      {groups.length === 0 && <p>{list.length ? 'No answer matches. Ask us instead.' : 'No shared answers yet. Be the first to ask.'}</p>}
      {groups.map(([name, items]) => (
        <div className="qna-list" key={name}>
          <h2>{name}</h2>
          {items.map((q) => <Answered key={q.id} q={q} />)}
        </div>
      ))}
    </section>
  );
}

const Answered = ({ q, note, open }) => (
  <details open={open}>
    <summary><span>{q.question}</span></summary>
    <Prose text={q.answer} />
    <small>{note ?? `Answered ${when(q.answered_at)}`}</small>
  </details>
);
