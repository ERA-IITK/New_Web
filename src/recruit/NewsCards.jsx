import React, { useEffect, useState } from 'react';
import { when } from './lib';
import { Prose } from './ui';

const STAY = 15000;

/** New announcements, and answers to this person's questions, slide in from the side with their full text, newest at the bottom. */
export default function NewsCards({ items, onClose }) {
  return <div className="cards" role="status">{items.map((n) => <Card key={n.id} item={n} onClose={onClose} />)}</div>;
}

function Card({ item, onClose }) {
  const [held, setHeld] = useState(false); // someone is reading it
  const [going, setGoing] = useState(false);
  useEffect(() => {
    if (held || going) return undefined;
    const id = setTimeout(() => setGoing(true), STAY);
    return () => clearTimeout(id);
  }, [held, going]);
  useEffect(() => {
    if (!going) return undefined;
    const id = setTimeout(() => onClose(item.id), 250); // after it has slid out
    return () => clearTimeout(id);
  }, [going, item.id, onClose]);
  return (
    <article className="card" data-going={going || undefined}
      onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <header>
        <span className="brand-loop" aria-hidden="true" />
        <b>{item.by || 'ERA'}</b>
        <small>{when(item.publish_at)}</small>
        <button type="button" aria-label="Close" onClick={() => setGoing(true)}>×</button>
      </header>
      <h2>{item.title}</h2>
      {item.body && <div className="card-body"><Prose text={item.body} /></div>}
      <a href={item.href ?? '#/news'} onClick={() => setGoing(true)}>{item.href ? 'Open Q&A' : 'All news'}</a>
    </article>
  );
}
