import React, { useState } from 'react';
import { rpc } from '../backend';
import { announcementFor } from '../bounty';
import { go, isPast, localTime, useAction, usePortal, when } from '../lib';
import { Button, Field, Problem } from '../ui';
import { NewsItem } from './News';

const blank = { title: '', body: '', publish_at: null, is_pinned: false, is_public: false };

/** Ready-made texts, filled from what is already in the portal. */
const drafts = {
  new: () => blank,
  bounty: (data) => ({ ...blank, ...announcementFor(data.bounty), is_pinned: true }),
  deadlines: (data) => {
    const due = data.domains.filter((d) => d.task?.is_published && d.task.deadline && !isPast(d.task.deadline))
      .sort((a, b) => new Date(a.task.deadline) - new Date(b.task.deadline));
    return { ...blank, title: 'Upcoming deadlines', body: due.map((d) => `- ${d.task.title} (${d.name}): ${when(d.task.deadline)}${d.task.is_mandatory ? ', mandatory' : ''}`).join('\n') };
  },
};

export default function AdminNews({ data, change, id = 'new' }) {
  const item = drafts[id]?.(data) ?? data.news.find((n) => n.id === Number(id)) ?? blank;
  return (
    <div className="review">
      <div className="queue">
        <a className="button" href="#/admin/news/new">Write an announcement</a>
        <p>Or start from: <a href="#/admin/news/bounty">Bug bounty</a>, <a href="#/admin/news/deadlines">Deadlines</a></p>
        <ul>
          {data.news.map((n) => (
            <li key={n.id}>
              <a href={`#/admin/news/${n.id}`} aria-current={n === item ? 'true' : undefined}>
                <b>{n.title}</b>
                <small>{isPast(n.publish_at) ? `Live since ${when(n.publish_at)}` : `Scheduled for ${when(n.publish_at)}`}{n.is_pinned && ', pinned'}</small>
              </a>
            </li>
          ))}
        </ul>
        {data.news.length === 0 && <p>Nothing announced yet.</p>}
      </div>
      <Editor key={id} item={item} change={change} />
    </div>
  );
}

function Editor({ item, change }) {
  const { me, say, change: refreshHome } = usePortal();
  const [n, setN] = useState(item);
  const [later, setLater] = useState(Boolean(item.id) && !isPast(item.publish_at));
  const [sure, setSure] = useState(false);
  const live = Boolean(item.id) && isPast(item.publish_at);
  const set = (k) => (e) => setN({ ...n, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const done = (text, fn) => { change((d) => ({ ...d, news: fn(d.news) })); refreshHome(); say(text); };

  const save = useAction(async () => {
    if (later && isPast(n.publish_at)) throw new Error('That time has already passed. Pick a later one or post now.');
    const at = later ? n.publish_at : live ? item.publish_at : null; // null = now, on the server's clock
    const id = await rpc('admin_save_news', { p: { ...n, publish_at: at } });
    const now = { ...n, id, publish_at: at ?? new Date(Date.now() - 1000).toISOString(), posted_by: n.posted_by ?? me.email };
    done(later ? `Scheduled for ${when(n.publish_at)}.` : live ? 'Updated.' : 'Posted.', (news) => [now, ...news.filter((x) => x.id !== id)].sort((x, y) => new Date(y.publish_at) - new Date(x.publish_at)));
    location.hash = `#/admin/news/${id}`;
  });
  const remove = useAction(async () => {
    await rpc('admin_delete_news', { p_id: item.id });
    await go('#/admin/news/new');
    done('Deleted.', (news) => news.filter((x) => x.id !== item.id));
  });

  return (
    <form className="reviewer" onSubmit={(e) => { e.preventDefault(); save.run(); }}>
      <Field label="Title"><input required maxLength="120" value={n.title} onChange={set('title')} /></Field>
      <Field label="Message" hint="Leave an empty line between paragraphs. Start lines with - for a list. Links work on their own.">
        <textarea rows="11" maxLength="5000" value={n.body} onChange={set('body')} />
      </Field>
      {!live && (
        <fieldset className="choices">
          <legend>When?</legend>
          <label><input type="radio" name="when" checked={!later} onChange={() => setLater(false)} /> Now</label>
          <label><input type="radio" name="when" checked={later} onChange={() => setLater(true)} /> Later</label>
          {later && <input type="datetime-local" required aria-label="Post at" value={localTime(n.publish_at)} onChange={(e) => setN({ ...n, publish_at: e.target.value ? new Date(e.target.value).toISOString() : null })} />}
        </fieldset>
      )}
      <label className="check"><input type="checkbox" checked={n.is_pinned} onChange={set('is_pinned')} /> Pin it to the top of the task page.</label>
      <label className="check"><input type="checkbox" checked={n.is_public} onChange={set('is_public')} /> Also show it on the sign-in page, to anyone.</label>
      <Problem>{save.error || remove.error}</Problem>
      <div className="row">
        <Button type="submit" busy={save.busy}>{live ? 'Update' : later ? 'Schedule' : 'Post now'}</Button>
        {item.id && (sure
          ? <><Button quiet busy={remove.busy} onClick={() => remove.run()}>Yes, delete it</Button><button type="button" className="plain" onClick={() => setSure(false)}>Keep it</button></>
          : <button type="button" className="plain" onClick={() => setSure(true)}>Delete</button>)}
      </div>
      {(n.title || n.body) && <div className="preview wide"><small>Preview</small><NewsItem item={{ ...n, by: (n.posted_by ?? me.email).split('@')[0], title: n.title || 'Untitled', publish_at: (later || live) && n.publish_at ? n.publish_at : new Date() }} /></div>}
    </form>
  );
}
