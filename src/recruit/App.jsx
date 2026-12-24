import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { backend, isConfigured, isDemo, rpc } from './backend';
import { cache, clearCache, Portal, unreadNews, useRoute } from './lib';
import { Button } from './ui';
import NewsCards from './NewsCards';
import Login from './pages/Login';
import Tasks from './pages/Tasks';
import Task from './pages/Task';
import Leaderboard from './pages/Leaderboard';
import Profile from './pages/Profile';
import News from './pages/News';
import Bugs from './pages/Bugs';

const Admin = lazy(() => import('./pages/Admin')); // recruits never download this

const HOME = 'era:home';

export default function App() {
  const [home, setHome] = useState(() => cache.get(HOME)); // last visit, shown while we refetch
  const [phase, setPhase] = useState(home ? 'in' : 'checking'); // checking | out | in
  const [problem, setProblem] = useState('');
  const [toast, setToast] = useState('');
  const timer = useRef();

  const refresh = useCallback(async () => {
    const data = await rpc('portal_home');
    cache.set(HOME, data);
    setHome(data);
    setPhase('in');
    return data;
  }, []);

  const leave = useCallback(() => {
    clearCache();
    setHome(null);
    setPhase('out');
  }, []);

  const load = useCallback(async () => {
    setProblem('');
    try {
      if (await (await backend()).signedIn()) await refresh();
      else leave();
    } catch (e) {
      if (/not signed in|jwt/i.test(e.message) || e.code === '42501') { await (await backend()).signOut(); leave(); }
      else setProblem(e.message);
    }
  }, [refresh, leave]);

  useEffect(() => {
    if (!isConfigured) return undefined;
    load();
    const on = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', on);
    const timer = setInterval(on, 120000); // for scores, and for announcements if the live connection is down
    return () => { document.removeEventListener('visibilitychange', on); clearInterval(timer); };
  }, [load]);

  // Announcements arrive live. Everyone hears the signal at once, so spread the requests out a little.
  const inside = phase === 'in';
  useEffect(() => {
    if (!inside) return undefined;
    let stop, wait, left = false;
    const heard = () => { clearTimeout(wait); wait = setTimeout(load, Math.random() * 1500); };
    backend().then((b) => { if (!left) stop = b.onNews(heard); });
    return () => { left = true; clearTimeout(wait); stop?.(); };
  }, [inside, load]);

  const nextNews = home?.next_news_at;
  useEffect(() => {
    const due = nextNews ? new Date(nextNews) - Date.now() : Infinity;
    if (due > 864e5) return undefined; // the regular refresh will bring us here again
    const id = setTimeout(load, Math.max(0, due) + 500 + Math.random() * 1500);
    return () => clearTimeout(id);
  }, [nextNews, load]);

  const say = useCallback((text) => {
    clearTimeout(timer.current);
    setToast(text);
    timer.current = setTimeout(() => setToast(''), 3500);
  }, []);

  const [cards, setCards] = useState([]);
  const known = useRef(null); // announcements already on screen
  const news = home?.news;
  useEffect(() => {
    const fresh = known.current ? (news ?? []).filter((n) => !known.current.has(n.id)).map((n) => n.id) : [];
    if (fresh.length && !location.hash.startsWith('#/admin')) setCards((c) => [...c, ...fresh.reverse()].slice(-3));
    known.current = news ? new Set(news.map((n) => n.id)) : null;
  }, [news]);
  const closeCard = useCallback((id) => setCards((c) => c.filter((x) => x !== id)), []);
  const shown = cards.map((id) => news?.find((n) => n.id === id)).filter(Boolean); // edits show, deleted ones go

  const signOut = useCallback(async () => {
    await (await backend()).signOut();
    leave();
    location.hash = '';
  }, [leave]);

  const value = useMemo(() => ({ news: [], ...home, refresh, say, signOut }), [home, refresh, say, signOut]);

  if (!isConfigured) {
    return <main className="page narrow"><h1>Recruitment opens soon</h1><p>The portal is not connected to its database yet.</p></main>;
  }
  if (phase === 'checking') {
    return problem
      ? <main className="page narrow"><h1>Could not load the portal</h1><p>{problem}</p><Button onClick={load}>Try again</Button></main>
      : <div className="blank" aria-busy="true" />;
  }
  if (phase === 'out') return <Login onDone={load} />;

  return (
    <Portal.Provider value={value}>
      <Frame home={home} signOut={signOut} problem={problem} onRetry={load} />
      <NewsCards items={shown} onClose={closeCard} />
      <div className="toast" role="status" data-on={toast ? '' : undefined}>{toast}</div>
    </Portal.Provider>
  );
}

function Frame({ home, signOut, problem, onRetry }) {
  const [page = '', arg, arg2] = useRoute();
  const { me, news = [], bounty } = home; // both missing in a copy saved by an older version
  const unread = page === 'news' ? 0 : unreadNews(news).length;
  const newcomer = !me.full_name && !me.is_admin;

  const links = [
    ...(newcomer ? [] : [['', 'Tasks'], ['leaderboard', 'Leaderboard'], ['news', `News${unread ? ` (${unread})` : ''}`], ...(bounty ? [['bugs', 'Bug bounty']] : []), ['profile', 'Profile']]),
    ...(me.is_admin ? [['admin', 'Admin']] : []),
  ];
  const current = page === 'task' ? '' : page;

  let view;
  if (newcomer || page === 'profile') view = <Profile first={newcomer} />;
  else if (page === 'task') view = <Task key={arg} id={Number(arg)} />;
  else if (page === 'leaderboard') view = <Leaderboard task={arg ? Number(arg) : null} />;
  else if (page === 'news') view = <News />;
  else if (page === 'bugs') view = <Bugs />;
  else if (page === 'admin' && me.is_admin) view = <Suspense fallback={<div className="blank" />}><Admin tab={arg || 'review'} id={arg2} /></Suspense>;
  else view = <Tasks />;

  return (
    <>
      <header className="top">
        <a href="#/" className="brand"><span className="brand-loop" role="img" aria-label="ERA recruitment, home" /></a>
        <nav aria-label="Portal">
          {links.map(([to, name]) => <a key={to} href={`#/${to}`} aria-current={current === to ? 'page' : undefined}>{name}</a>)}
          <button type="button" className="plain" onClick={signOut}>Sign out</button>
        </nav>
      </header>
      {isDemo && <p className="note-bar">Demo data on this computer. Nothing here is sent anywhere.</p>}
      {home.is_open === false && <p className="note-bar">Closed: only admins can sign in. {page === 'admin' ? '' : <a href="#/admin/people">Open it in Admin &gt; Recruits</a>}</p>}
      {problem && <p className="note-bar" role="alert">Showing your last visit. {problem} <button type="button" className="plain" onClick={onRetry}>Try again</button></p>}
      {view}
    </>
  );
}
