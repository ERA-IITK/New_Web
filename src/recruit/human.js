import { useCallback, useEffect, useRef, useState } from 'react';

// Cloudflare Turnstile: checks that a person is signing in, so a script cannot use up our emails or guess passwords.
// Most people see nothing. Now and then someone has to tick a box. Supabase does the real check with the secret key.
// Without VITE_TURNSTILE_KEY nothing is loaded. Order matters when turning it on: see "Signing in" in RECRUITMENT.md.
const KEY = import.meta.env.VITE_TURNSTILE_KEY;
const PATIENCE = 30000; // long enough to tick the box

let script;
const load = () => (script ??= new Promise((done, fail) => {
  const tag = Object.assign(document.createElement('script'), { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit' });
  tag.onload = () => done(window.turnstile);
  tag.onerror = () => { script = undefined; tag.remove(); fail(new Error('blocked')); };
  document.head.append(tag);
}));

/**
 * Put `box` on an empty div. `prove(send)` calls `send` with a proof that works once, or with nothing if there is none.
 * If `send` fails, the next proof is fetched at once, so it is ready when the person tries again.
 * After it worked, call `warm()` shortly before another one may be needed. It takes a few seconds, and lasts five minutes.
 */
export function useHuman() {
  const box = useRef(null);
  const now = useRef({});
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!KEY) return undefined;
    const mine = { proof: null, used: false, waiting: [] };
    now.current = mine;
    let left = false;
    const settle = (proof) => { mine.waiting.splice(0).forEach((tell) => tell(proof)); };
    load().then((turnstile) => {
      if (left) return;
      const id = turnstile.render(box.current, {
        sitekey: KEY,
        appearance: 'interaction-only',
        size: 'flexible',
        theme: 'light',
        callback: (proof) => { mine.used = false; mine.proof = proof; settle(proof); },
        'expired-callback': () => { mine.proof = null; }, // it fetches a new one by itself
        'error-callback': () => { mine.proof = null; mine.used = true; settle(); return true; },
        'before-interactive-callback': () => setAsking(true),
        'after-interactive-callback': () => setAsking(false),
      });
      mine.again = () => turnstile.reset(id);
      mine.remove = () => turnstile.remove(id);
    }).catch(() => { mine.failed = true; settle(); });
    return () => { left = true; settle(); mine.remove?.(); };
  }, []);

  const warm = useCallback(() => {
    const mine = now.current;
    if (mine.used) { mine.used = false; mine.again?.(); }
  }, []);
  const prove = useCallback(async (send) => {
    const mine = now.current;
    if (!KEY || mine.failed) return send(); // without a proof Supabase says no, and we show why
    if (!mine.proof) {
      warm();
      await new Promise((tell) => { mine.waiting.push(tell); setTimeout(tell, PATIENCE); });
    }
    const { proof } = mine;
    mine.proof = null;
    mine.used = true;
    try { return await send(proof ?? undefined); } catch (e) { warm(); throw e; }
  }, [warm]);
  return { box, asking, prove, warm };
}
