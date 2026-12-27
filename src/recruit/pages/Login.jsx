import React, { useEffect, useRef, useState } from 'react';
import { backend, isDemo, rpc } from '../backend';
import { useAction } from '../lib';
import { useHuman } from '../human';
import { Button, LogoLoop, Problem, Scene } from '../ui';
import { NewsItem } from './News';
import Film from '../Film';
import { filmOfTheVisit, FILMS } from '../films';
import frames from '../art/logo-loop.txt?raw';

const GAP = 300; // seconds between two codes for one person. The same number is set in Supabase, under Authentication > Emails > SMTP
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Password first. Codes by email are for signing up and for a forgotten password. */
export default function Login({ onDone }) {
  const [typed, setTyped] = useState('');
  const [step, setStep] = useState('password'); // password | code (ask for one) | sent
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(0);
  const [news, setNews] = useState([]);
  const film = filmOfTheVisit();
  const [closed, setClosed] = useState(false);
  const codeBox = useRef();
  const human = useHuman();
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

  const checkEmail = () => {
    if (domain && domain !== 'iitk.ac.in') throw new Error('Only @iitk.ac.in addresses can sign in.');
    if (!/^[a-z0-9._-]+$/.test(name)) throw new Error('That does not look like an IITK email.');
  };
  const enter = useAction(async () => {
    checkEmail();
    const { signIn } = await backend();
    await human.prove((proof) => signIn(email, password, proof));
    await onDone(false);
  });
  const send = useAction(async () => {
    checkEmail();
    const typeIt = (seconds) => { setStep('sent'); setCode(''); setWait(seconds); setTimeout(() => codeBox.current?.focus()); };
    try {
      const { sendCode } = await backend();
      await human.prove((proof) => sendCode(email, proof));
    } catch (e) {
      if (e.wait) typeIt(e.wait); // one is on its way already
      throw e;
    }
    typeIt(GAP);
  });
  const verify = useAction(async (value) => {
    await (await backend()).verify(email, value);
    await onDone(true);
  });
  const go = (to) => () => { enter.clear(); send.clear(); verify.clear(); setStep(to); };
  const emailField = (
    <label className="field" htmlFor="email"><span>IITK email</span>
      <span className="suffixed">
        <input id="email" value={typed} autoFocus autoComplete="username" autoCapitalize="none" spellCheck="false" placeholder="username"
          onChange={(e) => setTyped(e.target.value.trim().toLowerCase())} />
        {domain === undefined && <span>@iitk.ac.in</span>}
      </span>
    </label>
  );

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
        {step === 'password' ? (
          <form key="password" onSubmit={(e) => { e.preventDefault(); enter.run(); }}>
            <p>{closed ? 'Recruitment is not open yet. Only ERA admins can sign in for now.' : 'Sign in with your IITK email to see the recruitment tasks.'}</p>
            {emailField}
            <label className="field" htmlFor="password"><span>Password</span>
              <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <Problem>{enter.error}</Problem>
            <div className="row">
              <Button type="submit" busy={enter.busy} disabled={!name || !password}>{enter.busy ? 'Signing in' : 'Sign in'}</Button>
              <Button quiet onClick={go('code')}>First time here? Sign up</Button>
            </div>
            <button type="button" className="plain" onClick={go('code')}>Forgot your password?</button>
            {isDemo && <p className="hint">Demo: any username and password work. <b>head</b> is an admin, <b>asha</b> has finished everything.</p>}
          </form>
        ) : step === 'code' ? (
          <form key="ask" onSubmit={(e) => { e.preventDefault(); send.run(); }}>
            <p>We email you a code to check that the address is yours. Then you choose a password.</p>
            {emailField}
            <Problem>{send.error}</Problem>
            <div className="row">
              <Button type="submit" busy={send.busy} disabled={!name}>{send.busy ? 'Sending' : 'Email me a code'}</Button>
              <button type="button" className="plain" onClick={go('password')}>Back to sign in</button>
            </div>
          </form>
        ) : (
          <form key="sent" onSubmit={(e) => { e.preventDefault(); verify.run(code); }}>
            <p>We sent a six-digit code to <b>{email}</b>. Check spam if it is not there in a minute.</p>
            <label className="field" htmlFor="code"><span>Code</span>
              <input id="code" ref={codeBox} className="code" value={code} onChange={typeCode} inputMode="numeric" autoComplete="one-time-code" />
            </label>
            <Problem>{verify.error || send.error}</Problem>
            <Button type="submit" busy={verify.busy} disabled={code.length < 6}>{verify.busy ? 'Signing in' : 'Sign in'}</Button>
            <div className="row">
              <button type="button" className="plain" disabled={wait > 0 || send.busy} onClick={() => send.run()}>{wait ? `Send again in ${clock(wait)}` : 'Send again'}</button>
              <button type="button" className="plain" onClick={go('code')}>Use another email</button>
            </div>
            {isDemo && <p className="hint">Demo: type any six digits.</p>}
          </form>
        )}
        <div ref={human.box} className="human" data-asking={human.asking || undefined} />
        {news.length > 0 && <section className="login-news" aria-label="Announcements">{news.map((n) => <details key={n.id}><summary>{n.title}</summary><NewsItem item={n} /></details>)}</section>}
        <button type="button" className="plain" onClick={() => document.getElementById('film').scrollIntoView()}>Watch our {Math.round(FILMS[film].length)}-second film</button>
      </div>
    </main>
    <Film name={film} />
    </>
  );
}
