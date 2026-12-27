import React, { useState } from 'react';
import { backend } from './backend';
import { useAction, usePortal } from './lib';
import { Button, Field, Problem } from './ui';
import { missingIn, RULE } from './strong';

/**
 * One box with a way to look at it, instead of typing it twice.
 * If the sign-in is over a day old, Supabase wants proof that it is really them. Then we email a code and ask for it here.
 */
export function PasswordForm({ label, onDone, children }) {
  const { me, say } = usePortal();
  const [text, setText] = useState('');
  const [seen, setSeen] = useState(false);
  const [asked, setAsked] = useState(false); // a code is on its way
  const [code, setCode] = useState('');
  const sendCode = useAction(async () => {
    try {
      await (await backend()).sendPasswordCode();
    } catch (e) {
      if (!e.wait) throw e;
      setAsked(true); // one was sent a moment ago, and still works
      throw new Error(`We sent you a code a moment ago. Use that one, or ask again in ${Math.ceil(e.wait / 60)} min.`, { cause: e });
    }
    setAsked(true);
    setCode('');
  });
  const save = useAction(async () => {
    sendCode.clear();
    const missing = missingIn(text);
    if (missing) throw new Error(missing);
    try {
      await (await backend()).setPassword(text, code);
    } catch (e) {
      if (e.code !== 'reauthentication_needed') throw e;
      await sendCode.run();
      return;
    }
    setText('');
    setCode('');
    setAsked(false);
    sendCode.clear();
    await onDone();
    say('Password saved.');
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.run(); }}>
      <input type="email" autoComplete="username" value={me.email} readOnly hidden />{/* tells password managers whose it is */}
      <Field label="New password" hint={`${RULE} Do not reuse your IITK password.`}>
        <input type={seen ? 'text' : 'password'} required maxLength="72" autoComplete="new-password" autoCapitalize="none" spellCheck="false"
          value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <label className="check"><input type="checkbox" checked={seen} onChange={(e) => setSeen(e.target.checked)} /> Show it</label>
      {asked && (
        <>
          <Field label="Code" hint={`You signed in more than a day ago, so we emailed a six-digit code to ${me.email}. Check spam if it is not there in a minute.`}>
            <input className="code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" autoFocus />
          </Field>
          <button type="button" className="plain" disabled={sendCode.busy} onClick={() => { save.clear(); sendCode.run(); }}>{sendCode.busy ? 'Sending' : 'Send a new code'}</button>
        </>
      )}
      <Problem>{save.error || sendCode.error}</Problem>
      <div className="row">
        <Button type="submit" busy={save.busy} disabled={!text || (asked && code.length < 6)}>{save.busy ? 'Saving' : label}</Button>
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
      <PasswordForm label="Save and continue" onDone={onDone}>
        {me.has_password && <button type="button" className="plain" onClick={onDone}>Keep my old password</button>}
      </PasswordForm>
    </main>
  );
}
