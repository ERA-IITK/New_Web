import React, { useEffect } from 'react';
import { markNewsRead, usePortal, when } from '../lib';
import { Prose } from '../ui';
import Film from '../Film';

export default function News() {
  const { news } = usePortal();
  useEffect(() => { markNewsRead(news); }, [news]);
  return (
    <>
    <main className="page narrow">
      <h1>News</h1>
      {news.length === 0 && <p>No announcements yet.</p>}
      {news.map((n) => <NewsItem key={n.id} item={n} />)}
    </main>
    <Film name="caps" />
    </>
  );
}

export const NewsItem = ({ item }) => (
  <article className="news">
    <h2>{item.title}</h2>
    <p className="meta">{item.by && `${item.by}, `}{when(item.publish_at)}{item.is_pinned && ', pinned'}</p>
    {item.body && <Prose text={item.body} />}
  </article>
);
