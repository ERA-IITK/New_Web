import React from 'react';
import { useBounty } from '../bounty';
import { statusOf, unreadNews, usePortal, when } from '../lib';
import { Scene } from '../ui';
import Film from '../Film';

export default function Tasks() {
  const { me, tasks, unlocked, news, bounty } = usePortal();
  const state = useBounty(bounty);
  const fresh = unreadNews(news);
  const headlines = news.filter((n) => n.is_pinned || fresh.includes(n)).slice(0, 3);
  const must = tasks.filter((t) => t.is_mandatory);
  const left = must.filter((t) => !t.done);

  return (
    <main className="page">
      <div className="lead">
        <h1>{me.full_name ? `Hello, ${me.full_name.split(' ')[0]}` : 'Tasks'}</h1>
        {must.length > 0 && (
          <p>
            {left.length
              ? <>{must.length - left.length} of {must.length} mandatory tasks done. The leaderboard opens after {left.length === 1 ? 'one more' : `${left.length} more`}.</>
              : <>All mandatory tasks done.</>}
            {' '}{unlocked && <a href="#/leaderboard">See the leaderboard</a>}
          </p>
        )}
      </div>
      {(headlines.length > 0 || state) && (
        <ul className="headlines">
          {headlines.map((n) => <li key={n.id}><a href="#/news">{n.title}</a> <span>{when(n.publish_at)}{fresh.includes(n) && ', new'}</span></li>)}
          {state && <li><a href="#/bugs">Bug bounty</a> <span>{state.text}</span></li>}
        </ul>
      )}
      {tasks.length === 0 && <p>No tasks are open yet. Check back soon.</p>}
      <ul className="plates">
        {tasks.map((t) => (
          <li key={t.id}>
            <a href={`#/task/${t.id}`} className="plate" data-done={t.done || undefined}>
              <Scene name={t.art} hover />
              <div>
                <h2>{t.domain}</h2>
                <p>{t.title}</p>
              </div>
              <dl>
                <div><dt>Status</dt><dd>{statusOf(t)}</dd></div>
                <div><dt>{t.is_mandatory ? 'Mandatory' : 'Optional'}</dt><dd>{t.deadline ? `Due ${when(t.deadline)}` : 'No deadline'}</dd></div>
              </dl>
            </a>
          </li>
        ))}
      </ul>
      <Film name="block" />
    </main>
  );
}
