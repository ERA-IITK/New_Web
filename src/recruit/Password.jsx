import React, { useEffect, useState } from 'react';
import { backend } from './backend';
import { useHuman } from './human';
import { clock, useAction, useCountdown, usePortal } from './lib';
import { Button, Field, Problem } from './ui';
import { missingIn, RULE } from './strong';

export const GAP = 300; // seconds between two codes for one person. The same number is set in Supabase, under Authentication > Emails > SMTP

/** Emails a code and takes it. Its own part, so that the check for bots loads only for people who need a code. */
function CodeStep({ email, asked, onAsked, code, setCode }) {
  const human = useHuman();
  const { warm } = human;
  const [wait, setWait] = useCountdown();
  useEffect(() => { if (wait === 10) warm(); }, [wait, warm]);
  const send = useAction(async () => {
    try {
      const { sendCode } = await backend();
      await human.prove((proof) => sendCode(email, proof));
    } catch (e) {
      if (e.wait) { onAsked(); setWait(e.wait); } // one was sent a moment ago, and still works
      throw e.code === 'over_email_send_rate_limit' ? new Error('We cannot send more codes this hour. Try again later.', { cause: e }) : e;
    }
    setCode('');
    onAsked();
    setWait(GAP);
  });
  return (
    <>
      {asked ? (
        <>
          <Field label="Code" hint={`We sent a six-digit code to ${email}. Check spam if it is not there in a minute.`}>
            <input className="code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" autoFocus />
          </Field>
          <button type="button" className="plain" disabled={wait > 0 || send.busy} aria-busy={send.busy || undefined} onClick={() => send.run()}>{send.busy ? 'Sending' : wait ? `Send again in ${clock(wait)}` : 'Send again'}</button>
        </>
      ) : (
        <>
          <p>To make sure it is you, we first email a code to <b>{email}</b>.</p>
          <div className="row"><Button busy={send.busy} onClick={() => send.run()}>{send.busy ? 'Sending' : 'Email me a code'}</Button></div>
        </>
      )}
      <Problem>{send.error}</Problem>
      <div ref={human.box} className="human" data-asking={human.asking || undefined} />
    </>
  );
}

/**
 * Changing a password always takes a code from the person's email. The database refuses it otherwise.
 * `justProved`: they typed one a moment ago, to sign in. One box with a way to look at it, instead of typing it twice.
 */
export function PasswordForm({ label, onDone, justProved = false, children }) {
  const { me, say } = usePortal();
  const [text, setText] = useState('');
  const [seen, setSeen] = useState(false);
  const [proved, setProved] = useState(justProved);
  const [asked, setAsked] = useState(false);
  const [code, setCode] = useState('');
  const save = useAction(async () => {
    const missing = missingIn(text);
    if (missing) throw new Error(missing);
    const { verify, setPassword } = await backend();
    if (!proved) {
      await verify(me.email, code);
      setProved(true); // a code works once, so do not ask for it again if Supabase dislikes the password
    }
    try {
      await setPassword(text);
    } catch (e) {
      if (e.code === 'code_needed') { setProved(false); setAsked(false); setCode(''); }
      throw e;
    }
    setText('');
    setCode('');
    setAsked(false);
    setProved(justProved);
    onDone(true);
    say('Password saved.');
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.run(); }}>
      <input type="email" autoComplete="username" value={me.email} readOnly hidden />{/* tells password managers whose it is */}
      {!proved && <CodeStep email={me.email} asked={asked} onAsked={() => { save.clear(); setAsked(true); }} code={code} setCode={setCode} />}
      {(proved || asked) && (
        <>
          <Field label="New password" hint={`${RULE} Do not reuse your IITK password.`}>
            <input type={seen ? 'text' : 'password'} required maxLength="72" autoComplete="new-password" autoCapitalize="none" spellCheck="false"
              value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <label className="check"><input type="checkbox" checked={seen} onChange={(e) => setSeen(e.target.checked)} /> Show it</label>
        </>
      )}
      <Problem>{save.error}</Problem>
      <div className="row">
        {(proved || asked) && <Button type="submit" busy={save.busy} disabled={!text || (!proved && code.length < 6)}>{save.busy ? 'Saving' : label}</Button>}
        {children}
      </div>
    </form>
  );
}

/** After a code: for a new account, or for someone who forgot theirs. */
export default function ChoosePassword({ onDone }) {
  const { me } = usePortal();
  return (
    <main className="page narrow">
      <h1>Choose a password</h1>
      <p>Signed in as {me.email}. Next time you sign in with this password, without a code.</p>
      <PasswordForm label="Save and continue" onDone={onDone} justProved>
        {me.has_password && <button type="button" className="plain" onClick={() => onDone(false)}>Keep my old password</button>}
      </PasswordForm>
    </main>
  );
}
