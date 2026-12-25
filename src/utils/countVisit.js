// Counts this browser once a day (India time) for Admin > Visitors in the portal.
// The browser remembers only the date, and nothing about the visitor is sent.
// A plain request like the contact form, so the website does not have to load the Supabase library.
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_KEY;
const KEY = 'era-visit';

// Not counted: robots, and the real database used from a developer's own computer.
const robot = navigator.webdriver || /[^u]bot|crawl|spider|headless|lighthouse/i.test(navigator.userAgent); // [^u]: Cubot is a phone
const off = robot || (url ? import.meta.env.DEV || location.hostname === 'localhost' : !import.meta.env.DEV);

let memory = null; // for browsers that block storage
const read = () => { try { return localStorage.getItem(KEY); } catch { return memory; } };
const write = (day) => { memory = day; try { localStorage.setItem(KEY, day); } catch { /* blocked */ } };

const send = () => (url
  ? fetch(`${url}/rest/v1/rpc/count_visit`, { method: 'POST', headers: { apikey: key, 'content-type': 'application/json' }, body: '{}', keepalive: true, priority: 'low' })
  : fetch('/__demo/rpc', { method: 'POST', body: JSON.stringify({ name: 'count_visit' }) })); // `npm run dev` without keys

function count() {
  const today = new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
  if (document.hidden || read() === today) return;
  write(today);
  send().then((res) => res.ok, () => false).then((ok) => { if (!ok) write(''); }); // not counted, so try again on the next page load
}

export function countVisits() {
  if (off) return;
  addEventListener('load', count, { once: true }); // after the page's own files, so it does not hold them up
  document.addEventListener('visibilitychange', count); // a tab opened in the background, or left open since another day
}
