import React, { useEffect, useRef } from 'react';
import { scenes } from './ascii';
import { backend, fileUrl } from './backend';
import { useAction } from './lib';

const still = matchMedia('(prefers-reduced-motion: reduce)');

/** A text picture that scales to its container. */
export function Art({ text, label, className = '' }) {
  const lines = text.replace(/\n$/, '').split('\n');
  const cols = Math.max(...lines.map((l) => l.length));
  return (
    <div className={`art ${className}`} style={{ '--cols': cols }} role="img" aria-label={label}>
      <pre aria-hidden="true">{lines.map((l) => l.padEnd(cols)).join('\n')}</pre>
    </div>
  );
}

/** A live scene. Runs only while on screen; with `hover`, only while its link is hovered or focused. */
export function Scene({ name, cols = 56, rows = 16, fps = 14, hover = false, label = '' }) {
  const box = useRef(), pre = useRef();
  useEffect(() => {
    const draw = scenes[name] ?? scenes.ball;
    let t = 2.2, last = 0, raf = 0, seen = false, over = !hover;
    const el = pre.current; // kept, because the ref is already empty when a last timer fires after leaving the page
    const paint = () => { el.textContent = draw(t, cols, rows); };
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 1000 / fps) return;
      t += Math.min(0.1, (now - last) / 1000);
      last = now;
      paint();
    };
    const update = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (seen && over && !still.matches) raf = requestAnimationFrame(tick);
    };
    paint();
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; update(); });
    io.observe(box.current);
    const host = hover ? box.current.closest('a') ?? box.current : null;
    const on = () => { over = true; update(); }, off = () => { over = false; update(); };
    const pairs = [['pointerenter', on], ['pointerleave', off], ['focus', on], ['blur', off]];
    if (host) pairs.forEach(([e, f]) => host.addEventListener(e, f));
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      if (host) pairs.forEach(([e, f]) => host.removeEventListener(e, f));
    };
  }, [name, cols, rows, fps, hover]);
  return (
    <div ref={box} className="art" style={{ '--cols': cols }} role="img" aria-label={label}>
      <pre ref={pre} aria-hidden="true" />
    </div>
  );
}

/** The team logo with its stripes sliding, from pre-rendered frames. Holds its frame under the cursor. */
export function LogoLoop({ frames }) {
  const pre = useRef(), held = useRef(false);
  const list = useRef(frames.split('\f').map((f) => f.replace(/\n$/, '')));
  useEffect(() => {
    if (still.matches) return undefined;
    const el = pre.current;
    let i = 0;
    const id = setInterval(() => { if (!document.hidden && !held.current) el.textContent = list.current[i = (i + 1) % list.current.length]; }, 90);
    return () => clearInterval(id);
  }, []);
  return <div className="art" onPointerEnter={() => { held.current = true; }} onPointerLeave={() => { held.current = false; }} style={{ '--cols': 56 }} role="img" aria-label="ERA"><pre ref={pre} aria-hidden="true">{list.current[0]}</pre></div>;
}

export function Field({ label, hint, children }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function Button({ busy, children, quiet, ...rest }) {
  return <button type="button" className={quiet ? 'quiet' : 'solid'} aria-busy={busy || undefined} {...rest} disabled={busy || rest.disabled}>{children}</button>;
}

export const Problem = ({ children }) => (children ? <p className="problem" role="alert">{children}</p> : null);

/** Opens a handed-in file. PDFs and pictures get their own tab, ZIPs are downloaded. */
export function FileButton({ path, name, drive = false }) {
  const open = useAction(async (inDrive) => {
    const tab = !inDrive && /\.zip$/i.test(path) ? null : window.open('', '_blank'); // now, because browsers block a tab that opens later
    try {
      const url = inDrive ? await (await backend()).driveUrl(path) : await fileUrl(path);
      if (tab) { tab.opener = null; tab.location = url; }
      else if (inDrive) throw new Error('Your browser blocked the new tab. Allow pop-ups for this site.');
      else Object.assign(document.createElement('a'), { href: url, download: name }).click();
    } catch (e) {
      tab?.close();
      throw e;
    }
  });
  return (
    <>
      {drive ? (
        <div className="file">
          <b>{name}</b>
          <div className="row">
            <button type="button" className="plain" disabled={open.busy} onClick={() => open.run(true)}>Open in Drive</button>
            <button type="button" className="plain" disabled={open.busy} onClick={() => open.run(false)}>Open here</button>
          </div>
          <small>Use Drive if you can: files opened here count towards our monthly limit.</small>
        </div>
      ) : <p><button type="button" className="plain" disabled={open.busy} onClick={() => open.run(false)}>{open.busy ? `Opening ${name}` : name}</button></p>}
      <Problem>{open.error}</Problem>
    </>
  );
}

/** Paragraphs, "- " lists, `code` and links. Everything stays text, never HTML. */
export function Prose({ text }) {
  const inline = (s) => s.split(/(`[^`]+`|https?:\/\/[^\s)]+)/).map((p, i) => {
    if (/^https?:/.test(p)) return <a key={i} href={p} target="_blank" rel="noreferrer">{p}</a>;
    return p.startsWith('`') && p.length > 2 ? <code key={i}>{p.slice(1, -1)}</code> : p;
  });
  return (
    <div className="prose">
      {text.trim().split(/\n\s*\n/).map((block, i) => {
        const lines = block.split('\n');
        return lines.every((l) => l.startsWith('- '))
          ? <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.slice(2))}</li>)}</ul>
          : <p key={i}>{inline(block)}</p>;
      })}
    </div>
  );
}
