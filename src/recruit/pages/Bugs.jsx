import React, { useState } from 'react';
import { rpc } from '../backend';
import { rulesOf, SAFETY, useBounty } from '../bounty';
import { cache, useAction, usePortal, when } from '../lib';
import { Button, Field, Problem, Prose, Scene } from '../ui';

export default function Bugs() {
  const { bounty: b } = usePortal();
  const state = useBounty(b);
  if (!b) return <main className="page narrow"><h1>Bug bounty</h1><p>There is no bug bounty right now.</p></main>;
  return (
    <main className="page task">
      <div className="task-art"><Scene name="bug" cols={96} rows={16} label="A beetle walking, drawn in text characters" /></div>
      <article>
        <h1>Bug bounty</h1>
        <p className="status" data-done={state.open || undefined}>{state.text}</p>
        <Prose text={rulesOf(b).map((r) => `- ${r}`).join('\n')} />
        <h2>Safety rules</h2>
        <Prose text={SAFETY.map((r) => `- ${r}`).join('\n')} />
        <h2>Get the demo copy</h2>
        <p>It runs the same site and database rules on made-up data. You need Git and Node 20 or newer.</p>
        <pre className="cmd">{`git clone ${b.repo_url} era-web\ncd era-web\nnpm install\nnpm run dev`}</pre>
        <p>Then open <code>http://localhost:5173/recruit/</code>.</p>
      </article>
      <aside>
        <p className="tally"><b>{b.earned}</b> of {b.cap} bounty points{b.earned > 0 && !b.counts && '. Pending until your mandatory tasks are done and scored'}</p>
        {state.open ? <Report late={state.late} /> : <p>{state.text}. {new Date(b.starts_at) > new Date() && 'The report form opens here at that time.'}</p>}
      </aside>
      <Mine b={b} />
      {b.open.length > 0 && (
        <section className="attempts">
          <h2>Bugs waiting for a fix</h2>
          <ol>{b.open.map((x) => <OpenBug key={x.id} bug={x} canFix={state.open} sent={b.my_fixes.some((f) => f.bug_id === x.id && f.status === 'new')} />)}</ol>
        </section>
      )}
    </main>
  );
}

const DRAFT = 'era:draft:bug';
const blank = { area: 'website', title: '', steps: '', link: '', fix: '', security: false };

function Report({ late }) {
  const { change, say } = usePortal();
  const [f, setF] = useState(() => cache.get(DRAFT) ?? blank);
  const [agreed, setAgreed] = useState(false);
  const set = (k, v) => { const n = { ...f, [k]: v }; setF(n); cache.set(DRAFT, n); };
  const send = useAction(async () => {
    await rpc('report_bug', { p_area: f.area, p_title: f.title, p_steps: f.steps, p_security: f.security, p_link: f.link, p_fix_link: f.fix });
    cache.set(DRAFT, null);
    setF(blank);
    setAgreed(false);
    change();
    say('Reported. We will check it soon.');
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); send.run(); }}>
      <h2>Report a bug</h2>
      {late && !f.security && <p className="hint">Reports alone no longer earn points. Add a fix, or mark it if it is a security problem.</p>}
      <Field label="Where is it?">
        <select value={f.area} onChange={(e) => set('area', e.target.value)}><option value="website">The website</option><option value="task">A task brief, data or starter code</option></select>
      </Field>
      <Field label="What is wrong?"><input required minLength="5" maxLength="120" value={f.title} onChange={(e) => set('title', e.target.value)} /></Field>
      <Field label="How can we see it?" hint="The steps, what you expected and what happened instead.">
        <textarea required minLength="20" maxLength="4000" rows="6" value={f.steps} onChange={(e) => set('steps', e.target.value)} />
      </Field>
      <Field label="Screenshot or video link (optional)"><input type="url" placeholder="https://" value={f.link} onChange={(e) => set('link', e.target.value)} /></Field>
      <Field label="Fix (optional)" hint={f.security ? 'Do not open a public pull request. Share the patch as a private Drive link.' : 'Link to your pull request. You can also add it later.'}>
        <input type="url" placeholder="https://" value={f.fix} onChange={(e) => set('fix', e.target.value)} />
      </Field>
      <label className="check"><input type="checkbox" checked={f.security} onChange={(e) => set('security', e.target.checked)} /> This is a security problem. Only admins will see it.</label>
      <label className="check"><input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /> I followed the safety rules.</label>
      <Problem>{send.error}</Problem>
      <Button type="submit" busy={send.busy}>{send.busy ? 'Sending' : 'Send report'}</Button>
    </form>
  );
}

const verdict = (x) => ({
  new: 'Waiting for an admin', accepted: `Accepted, +${x.points ?? 0}`, rejected: 'Not accepted', duplicate: `Already reported as bug ${x.duplicate_of}`,
}[x.status]);

function Mine({ b }) {
  if (!b.mine.length && !b.my_fixes.length) return null;
  const waiting = (id) => b.my_fixes.some((f) => f.bug_id === id && f.status === 'new');
  return (
    <section className="attempts">
      <h2>Your reports and fixes</h2>
      <ol>
        {b.mine.map((x) => (
          <li key={`b${x.id}`}>
            <p><b>{x.title}</b> {x.is_security && '(security, private)'}</p>
            <p>Bug {x.id}, {when(x.created_at)}. {verdict(x)}.{x.fixed && ' Fixed.'}</p>
            {x.note && <p className="quote">{x.note}</p>}
            {['new', 'accepted'].includes(x.status) && !x.fixed && !waiting(x.id) && <FixForm bug={x} />}
          </li>
        ))}
        {b.my_fixes.map((x) => (
          <li key={`f${x.id}`}>
            <p><b>Fix for: {x.title}</b></p>
            <p>{when(x.created_at)}. {verdict(x)}. <a href={x.link} target="_blank" rel="noreferrer">Open fix</a></p>
            {x.reply && <p className="quote">{x.reply}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

function OpenBug({ bug, canFix, sent }) {
  return (
    <li>
      <p><b>{bug.title}</b></p>
      <p className="meta">Bug {bug.id}, {bug.area === 'task' ? 'task material' : 'website'}{bug.severity === 'minor' && ', small'}</p>
      <details><summary>Steps</summary><p className="quote">{bug.steps}</p></details>
      {sent ? <p>Your fix is waiting for an admin.</p> : canFix && <FixForm bug={bug} />}
    </li>
  );
}

function FixForm({ bug }) {
  const { change, say } = usePortal();
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState('');
  const send = useAction(async () => {
    await rpc('submit_fix', { p_bug: bug.id, p_link: link });
    say('Fix sent.');
    await change(); // then this form goes away
  });
  if (!open) return <p><button type="button" className="plain" onClick={() => setOpen(true)}>Add a fix</button></p>;
  return (
    <form className="inline" onSubmit={(e) => { e.preventDefault(); send.run(); }}>
      <div className="row">
        <input type="url" required autoFocus aria-label="Link to your fix" placeholder={bug.is_security ? 'Private link, not a public pull request' : 'https://github.com/.../pull/1'} value={link} onChange={(e) => setLink(e.target.value)} />
        <Button type="submit" quiet busy={send.busy}>Send fix</Button>
      </div>
      <Problem>{send.error}</Problem>
    </form>
  );
}
