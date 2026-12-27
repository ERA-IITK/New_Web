import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { checkForUpdate } from './updated';

export const Portal = createContext(null);
export const usePortal = () => useContext(Portal);

/** Hash routes work on any static host without server rewrites. */
export function useRoute() {
  const read = () => location.hash.replace(/^#\/?/, '').split('/');
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => { setRoute(read()); scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
}

/** Opens a page of the portal, and waits until the screen knows about it. */
export const go = (hash) => (location.hash === hash ? Promise.resolve() : new Promise((done) => {
  addEventListener('hashchange', () => setTimeout(done), { once: true });
  location.hash = hash;
}));

/** Seconds until something is allowed again: [left, start]. */
export function useCountdown() {
  const [left, start] = useState(0);
  useEffect(() => {
    if (!left) return undefined;
    const id = setTimeout(() => start(left - 1), 1000);
    return () => clearTimeout(id);
  }, [left]);
  return [left, start];
}
export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/**
 * Wraps an async action with busy and error state for the button that started it.
 * Where several buttons share one action, `is('accepted')` tells which of them was pressed, by what it passed to `run`.
 */
export function useAction(fn) {
  const [state, set] = useState({ busy: false, error: '' });
  const going = useRef(false); // a second press before the button is redrawn does nothing
  const run = async (...args) => {
    if (going.current) return false;
    going.current = true;
    set({ busy: true, error: '', args });
    try {
      const out = await fn(...args);
      set({ busy: false, error: '' });
      return out ?? true;
    } catch (e) {
      set({ busy: false, error: e.message });
      checkForUpdate(true); // perhaps this page is just too old
      return false;
    } finally {
      going.current = false;
    }
  };
  const is = (...args) => state.busy && args.length === state.args.length && args.every((a, i) => a === state.args[i]);
  return { ...state, is, run, clear: () => set({ busy: false, error: '' }) };
}

const store = (kind) => ({
  get(k) { try { return JSON.parse(kind.getItem(k)); } catch { return null; } },
  set(k, v) { try { v == null ? kind.removeItem(k) : kind.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
});
export const cache = store(localStorage);

/** Shows the last known answer at once, then replaces it with a fresh one. */
export function useCached(key, load) {
  const [state, set] = useState(() => ({ key, data: cache.get(key), error: '' }));
  const refresh = useCallback(async () => {
    try {
      const data = await load();
      cache.set(key, data);
      set({ key, data, error: '' });
    } catch (e) {
      set((s) => ({ key, data: s.key === key ? s.data : null, error: e.message }));
    }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    set({ key, data: cache.get(key), error: '' });
    refresh();
    const on = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [key, refresh]);
  /** Shows what the server has just confirmed, and fetches the rest in the background. */
  const change = useCallback((fn) => {
    set((s) => (s.key === key && s.data ? { ...s, data: fn(s.data) } : s));
    refresh();
  }, [key, refresh]);
  return { data: state.key === key ? state.data : cache.get(key), error: state.error, refresh, change };
}

export const clearCache = () => Object.keys(localStorage).filter((k) => k.startsWith('era:')).forEach((k) => localStorage.removeItem(k));

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const when = (d) => dateFmt.format(new Date(d));
/** An ISO time as the local value a datetime-local input wants. */
export const localTime = (iso) => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export const isPast = (d) => Boolean(d) && new Date(d) < new Date();
export const kaggleUrl = (slug) => `https://www.kaggle.com/competitions/${slug}`;
/** Both accept a pasted or typed link as well as the bare name. */
export const kaggleUser = (text) => (text.match(/kaggle\.com\/([^/?#]+)/i)?.[1] ?? text.trim()).toLowerCase();
export const kaggleSlug = (text) => (text.match(/kaggle\.com\/(?:competitions|c|t)\/([a-z0-9-]+)/i)?.[1] ?? text.trim()).toLowerCase();

const NEWS = 'era:news-read'; // publish time of the newest announcement this browser has shown
const newest = (news) => Math.max(0, ...news.map((n) => +new Date(n.publish_at)));
export const unreadNews = (news) => news.filter((n) => +new Date(n.publish_at) > (cache.get(NEWS) ?? 0));
export const markNewsRead = (news) => cache.set(NEWS, newest(news));

const ANSWERS = 'era:answers-read'; // the same for answers to this person's own questions
export const unreadAnswers = (questions) => questions.filter((q) => q.answered_at && +new Date(q.answered_at) > (cache.get(ANSWERS) ?? 0));
export const markAnswersRead = (questions) => cache.set(ANSWERS, Math.max(0, ...questions.map((q) => (q.answered_at ? +new Date(q.answered_at) : 0))));

/** What to tell a recruit about a task, in one place. */
export function statusOf(t) {
  const last = t.attempts?.[0];
  if (t.kind === 'kaggle') return t.done ? 'On the Kaggle board' : isPast(t.deadline) ? 'Closed' : 'Not on the board yet';
  if (last?.status === 'reviewed') return `Scored ${last.score} of ${t.max_points}`;
  if (last?.status === 'returned') return 'Sent back, needs changes';
  if (last) return 'Submitted, waiting for review';
  return isPast(t.deadline) ? 'Closed' : 'Not started';
}
