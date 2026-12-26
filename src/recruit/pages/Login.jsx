import React, { useEffect, useRef, useState } from 'react';
import { backend, isDemo, rpc } from '../backend';
import { useAction } from '../lib';
import { Button, LogoLoop, Problem, Scene } from '../ui';
import { NewsItem } from './News';
import Film from '../Film';
import { filmOfTheVisit, FILMS } from '../films';
import frames from '../art/logo-loop.txt?raw';

export default function Login({ onDone }) {
  const [typed, setTyped] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(0);
  const [news, setNews] = useState([]);
  const film = filmOfTheVisit();
  const [closed, setClosed] = useState(false);
  const codeBox = useRef();
  // People type either "asha" or "asha@iitk.ac.in". Keep what they type and read it here.
  const [name, domain] = typed.split('@');
  const email = `${name}@iitk.ac.in`;

  // Fetch the sign-in library now, so the first click does not wait for it.
  useEffect(() => {
    rpc('public_news').then((n) => setNews(n ?? []), () => {});
    rpc('portal_open').then((open) => setClosed(open === false), () => {});
  }, []);
  useEffect(() => {
    if (!wait) return undefined;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const send = useAction(async () => {
    if (domain && domain !== 'iitk.ac.in') throw new Error('Only @iitk.ac.in addresses can sign in.');
    if (!/^[a-z0-9._-]+$/.test(name)) throw new Error('That does not look like an IITK email.');
    await (await backend()).sendCode(email);
    setSent(true);
    setCode('');
    setWait(60);
    setTimeout(() => codeBox.current?.focus());
  });
  const verify = useAction(async (value) => {
    await (await backend()).verify(email, value);
    await onDone();
  });

  const typeCode = (e) => {
    const v = e.target.value.replace(/\D/g, '').slice(0, 6);
    setCode(v);
    if (v.length === 6 && !verify.busy) verify.run(v);
  };

  useEffect(() => () => scrollTo(0, 0), []); // someone may have scrolled down to the film before signing in

  return (
    <>
    <main className="login">
      <div className="login-art">
        <Scene name="ball" cols={76} rows={38} fps={20} label="A football turning, drawn in text characters" />
      </div>
      <div className="login-form">
        <a href="/" className="login-logo" aria-label="Back to the ERA website"><LogoLoop frames={frames} /></a>
        <h1>Join the team</h1>
        {!sent ? (
          <form onSubmit={(e) => { e.preventDefault(); send.run(); }}>
            <p>{closed ? 'Recruitment is not open yet. Only ERA admins can sign in for now.' : 'Sign in with your IITK email to see the recruitment tasks. No password needed.'}</p>
            <label className="field" htmlFor="email"><span>IITK email</span>
              <span className="suffixed">
                <input id="email" value={typed} autoFocus autoComplete="username" autoCapitalize="none" spellCheck="false" placeholder="username"
                  onChange={(e) => setTyped(e.target.value.trim().toLowerCase())} />
                {domain === undefined && <span>@iitk.ac.in</span>}
              </span>
            </label>
            <Problem>{send.error}</Problem>
            <Button type="submit" busy={send.busy} disabled={!name}>{send.busy ? 'Sending' : 'Email me a code'}</Button>
            {isDemo && <p className="hint">Demo: any username works. <b>head</b> is an admin, <b>asha</b> has finished everything.</p>}
          </form>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); verify.run(code); }}>
            <p>We sent a six-digit code to <b>{email}</b>. Check spam if it is not there in a minute.</p>
            <label className="field" htmlFor="code"><span>Code</span>
              <input id="code" ref={codeBox} className="code" value={code} onChange={typeCode} inputMode="numeric" autoComplete="one-time-code" />
            </label>
            <Problem>{verify.error || send.error}</Problem>
            <Button type="submit" busy={verify.busy} disabled={code.length < 6}>{verify.busy ? 'Signing in' : 'Sign in'}</Button>
            <div className="row">
              <button type="button" className="plain" disabled={wait > 0 || send.busy} onClick={() => send.run()}>{wait ? `Send again in ${wait}s` : 'Send again'}</button>
              <button type="button" className="plain" onClick={() => setSent(false)}>Use another email</button>
            </div>
            {isDemo && <p className="hint">Demo: type any six digits.</p>}
          </form>
        )}
        {news.length > 0 && <section className="login-news" aria-label="Announcements">{news.map((n) => <details key={n.id}><summary>{n.title}</summary><NewsItem item={n} /></details>)}</section>}
        <button type="button" className="plain" onClick={() => document.getElementById('film').scrollIntoView()}>Watch our {Math.round(FILMS[film].length)}-second film</button>
      </div>
    </main>
    <Film name={film} />
    </>
  );
}
