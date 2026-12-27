// Notices that a newer portal is online while this page is still open, because an old page and a new server can misunderstand
// each other. Every release changes the names of the portal's files, so the names on the live page are compared with ours.
import { useSyncExternalStore } from 'react';

export const filesIn = (html) => [...new Set(html.match(/\/assets\/recruit-[\w-]+\.(?:js|css)/g))].sort().join();

export function watchFor(mine, { load, now = Date.now }) {
  let newer = false, asked = -Infinity;
  const tell = new Set();
  return {
    newer: () => newer,
    listen: (f) => { tell.add(f); return () => tell.delete(f); },
    /** `soon`: something just went wrong, so do not wait for the next minute. */
    check: async (soon = false) => {
      if (!mine || newer || now() - asked < (soon ? 3000 : 60000)) return; // the dev server has no such names
      asked = now();
      const theirs = filesIn(await load().catch(() => ''));
      if (!theirs || theirs === mine || newer) return; // no connection, or an error page
      newer = true;
      tell.forEach((f) => f());
    },
  };
}

const here = typeof document === 'undefined' ? '' : [...document.querySelectorAll('script[src], link[href]')].map((e) => e.getAttribute('src') ?? e.getAttribute('href')).join(' ');
const portal = watchFor(filesIn(here), {
  load: async () => {
    const res = await fetch('/recruit/', { cache: 'no-cache', signal: AbortSignal.timeout(10000) });
    return res.ok ? res.text() : '';
  },
});
export const checkForUpdate = portal.check;
export const useUpdated = () => useSyncExternalStore(portal.listen, portal.newer);
