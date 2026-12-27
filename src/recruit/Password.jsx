import React, { useState } from 'react';
import { backend } from './backend';
import { useAction, usePortal } from './lib';
import { Button, Field, Problem } from './ui';

const MIN = 10; // the same number is set in Supabase, under Authentication > Providers > Email

/** One box with a way to look at it, instead of typing it twice. */
export function PasswordForm({ label, onDone, children }) {
  const { me, say } = usePortal();
  const [text, setText] = useState('');
  const [seen, setSeen] = useState(false);
  const save = useAction(async () => {
    await (await backend()).setPassword(text);
    setText('');
    await onDone();
    say('Password saved.');
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); save.run(); }}>
      <input type="email" autoComplete="username" value={me.email} readOnly hidden />{/* tells password managers whose it is */}
      <Field label="New password" hint={`At least ${MIN} characters. A few random words work well. Do not reuse your IITK password.`}>
        <input type={seen ? 'text' : 'password'} required minLength={MIN} maxLength="72" autoComplete="new-password" autoCapitalize="none" spellCheck="false"
          value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <label className="check"><input type="checkbox" checked={seen} onChange={(e) => setSeen(e.target.checked)} /> Show it</label>
      <Problem>{save.error}</Problem>
      <div className="row">
        <Button type="submit" busy={save.busy} disabled={text.length < MIN}>{save.busy ? 'Saving' : label}</Button>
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
