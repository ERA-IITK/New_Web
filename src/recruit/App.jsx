import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { backend, forget, fresh, isConfigured, isDemo } from './backend';
import { cache, clearCache, Portal, unreadAnswers, unreadNews, useRoute } from './lib';
import { Button } from './ui';
import NewsCards from './NewsCards';
import ChoosePassword from './Password';
import Login from './pages/Login';
import Tasks from './pages/Tasks';
import Task from './pages/Task';
import Leaderboard from './pages/Leaderboard';
import Profile from './pages/Profile';
import News from './pages/News';
import Bugs from './pages/Bugs';
import Questions from './pages/Questions';

const Admin = lazy(() => import('./pages/Admin')); // recruits never download this

const HOME = 'era:home';
/** Everything that may slide in as a card, newest first. */
const postsOf = ({ news = [], questions = [] }) => [...news, ...questions.filter((q) => q.answer).map((q) => (
  { id: `answer-${q.id}`, by: q.by, publish_at: q.answered_at, title: 'Your question was answered', body: q.answer, href: '#/questions' }))]
  .sort((a, b) => new Date(b.publish_at) - new Date(a.publish_at));

export default function App() {
  const [home, setHome] = useState(() => cache.get(HOME)); // last visit, shown while we refetch
  const [phase, setPhase] = useState(home ? 'in' : 'checking'); // checking | out | in
  const [problem, setProblem] = useState('');
  const [codeUsed, setCodeUsed] = useState(false); // just signed in with a code, so a password comes next
  const [toast, setToast] = useState('');
  const timer = useRef();

  const refresh = useCallback(async () => {
    const data = await fresh('portal_home');
    cache.set(HOME, data);
    setHome(data);
    setPhase('in');
    return data;
  }, []);

  const leave = useCallback(() => {
    clearCache();
    forget();
    setHome(null);
    setCodeUsed(false);
    setPhase('out');
  }, []);

  const load = useCallback(async () => {
    setProblem('');
    try {
      if (await (await backend()).signedIn()) return await refresh();
      leave();
    } catch (e) {
      if (/not signed in|jwt/i.test(e.message) || e.code === '42501') { await (await backend()).signOut(); leave(); }
      else setProblem(e.message);
    }
    return undefined;
  }, [refresh, leave]);

  /**
   * After something was saved: shows what the server has just confirmed, and fetches the rest in the background.
   * Nobody has to wait for that. If it fails, the bar at the top says so. Gives the new data, or nothing.
   */
  const change = useCallback((fn) => {
    if (fn) setHome((h) => h && fn(h));
    return load();
  }, [load]);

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
  const known = useRef(null); // announcements and answers already on screen
  const posts = useMemo(() => home && postsOf(home), [home]);
  useEffect(() => {
    const fresh = known.current ? (posts ?? []).filter((n) => !known.current.has(n.id)).map((n) => n.id) : [];
    if (fresh.length && !location.hash.startsWith('#/admin')) setCards((c) => [...c, ...fresh.reverse()].slice(-3));
    known.current = posts ? new Set(posts.map((n) => n.id)) : null;
  }, [posts]);
  const closeCard = useCallback((id) => setCards((c) => c.filter((x) => x !== id)), []);
  const shown = cards.map((id) => posts?.find((n) => n.id === id)).filter(Boolean); // edits show, deleted ones go

  const signOut = useCallback(async () => {
    await (await backend()).signOut();
    leave();
    location.hash = '';
  }, [leave]);

  const value = useMemo(() => ({ news: [], questions: [], ...home, refresh, change, say, signOut }), [home, refresh, change, say, signOut]);

  if (!isConfigured) {
    return <main className="page narrow"><h1>Recruitment opens soon</h1><p>The portal is not connected to its database yet.</p></main>;
  }
  if (phase === 'checking') {
    return problem
      ? <main className="page narrow"><h1>Could not load the portal</h1><p>{problem}</p><Button onClick={load}>Try again</Button></main>
      : <div className="blank" aria-busy="true" />;
  }
  if (phase === 'out') return <Login onDone={(withCode) => { setCodeUsed(withCode); return load(); }} />;

  return (
    <Portal.Provider value={value}>
      <Frame home={home} signOut={signOut} problem={problem} onRetry={load}
        choose={(codeUsed || home.me.has_password === false) && <ChoosePassword onDone={(saved) => { setCodeUsed(false); if (saved) change((h) => ({ ...h, me: { ...h.me, has_password: true } })); }} />} />
      <NewsCards items={shown} onClose={closeCard} />
      <div className="toast" role="status" data-on={toast ? '' : undefined}>{toast}</div>
    </Portal.Provider>
  );
}

function Frame({ home, signOut, problem, onRetry, choose }) {
  const [page = '', arg, arg2] = useRoute();
  const { me, news = [], questions = [], bounty } = home; // missing in a copy saved by an older version
  const unread = page === 'news' ? 0 : unreadNews(news).length;
  const answers = page === 'questions' ? 0 : unreadAnswers(questions).length;
  const newcomer = !me.full_name && !me.is_admin;

  const links = choose ? [] : [
    ...(newcomer ? [] : [['', 'Tasks'], ['leaderboard', 'Leaderboard'], ['news', `News${unread ? ` (${unread})` : ''}`], ['questions', `Q&A${answers ? ` (${answers})` : ''}`], ...(bounty ? [['bugs', 'Bug bounty']] : []), ['profile', 'Profile']]),
    ...(me.is_admin ? [['admin', 'Admin']] : []),
  ];
  const current = page === 'task' ? '' : page;

  let view;
  if (choose) view = choose;
  else if (newcomer || page === 'profile') view = <Profile first={newcomer} />;
  else if (page === 'task') view = <Task key={arg} id={Number(arg)} />;
  else if (page === 'leaderboard') view = <Leaderboard task={arg ? Number(arg) : null} />;
  else if (page === 'news') view = <News />;
  else if (page === 'bugs') view = <Bugs />;
  else if (page === 'questions') view = <Questions key={arg} task={Number(arg)} />;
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
