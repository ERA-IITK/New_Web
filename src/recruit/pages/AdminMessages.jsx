import React, { useState } from 'react';
import { rpc } from '../backend';
import { useAction, usePortal, when } from '../lib';
import { Button, Problem } from '../ui';

export default function AdminMessages({ data, refresh, id }) {
  const [all, setAll] = useState(false);
  const list = data.messages.filter((m) => all || !m.is_done);
  const chosen = data.messages.find((m) => m.id === Number(id)) ?? list[0];
  return (
    <div className="review">
      <div className="queue">
        <select aria-label="Show" value={all ? 'all' : 'open'} onChange={(e) => setAll(e.target.value === 'all')}><option value="open">To answer</option><option value="all">All messages</option></select>
        {list.length === 0 && <p>{data.messages.length ? 'All answered.' : 'No messages yet. They come from the contact form on the home page.'}</p>}
        <ul>
          {list.map((m) => (
            <li key={m.id}>
              <a href={`#/admin/messages/${m.id}`} aria-current={m === chosen ? 'true' : undefined}>
                <b>{m.name}</b>{m.organization && <span>{m.organization}</span>}<small>{when(m.created_at)}{m.is_done && ', answered'}</small>
              </a>
            </li>
          ))}
        </ul>
      </div>
      {chosen && <Message key={chosen.id} m={chosen} refresh={refresh} />}
    </div>
  );
}

function Message({ m, refresh }) {
  const { say } = usePortal();
  const [sure, setSure] = useState(false);
  const mark = useAction(async () => {
    await rpc('admin_mark_message', { p_id: m.id, p_done: !m.is_done });
    location.hash = '#/admin/messages';
    await refresh();
    say(m.is_done ? 'Moved back to the list.' : 'Marked as answered.');
  });
  const remove = useAction(async () => {
    await rpc('admin_delete_message', { p_id: m.id });
    location.hash = '#/admin/messages';
    await refresh();
    say('Deleted.');
  });
  return (
    <section className="reviewer">
      <h2>{m.name}</h2>
      <p className="meta">{m.organization && `${m.organization}. `}{when(m.created_at)}.</p>
      <p><a href={`mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent('Your message to ERA IITK')}`}>{m.email}</a>{m.contact && `, ${m.contact}`}</p>
      <p className="quote">{m.message || 'No message, only contact details.'}</p>
      <Problem>{mark.error || remove.error}</Problem>
      <div className="row">
        <Button busy={mark.busy} onClick={() => mark.run()}>{m.is_done ? 'Not answered yet' : 'Mark as answered'}</Button>
        {sure
          ? <><Button quiet busy={remove.busy} onClick={() => remove.run()}>Yes, delete it</Button><button type="button" className="plain" onClick={() => setSure(false)}>Keep it</button></>
          : <button type="button" className="plain" onClick={() => setSure(true)}>Delete</button>}
      </div>
    </section>
  );
}
