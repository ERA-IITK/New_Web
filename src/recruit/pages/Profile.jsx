import React, { useState } from 'react';
import { rpc } from '../backend';
import { kaggleUser, useAction, usePortal } from '../lib';
import { Button, Field, Problem } from '../ui';
import { PasswordForm } from '../Password';

export default function Profile({ first }) {
  const { me, change, say } = usePortal();
  const [f, setF] = useState({ name: me.full_name, roll: me.roll_no, kaggle: me.kaggle_username ?? '' });
  const [changing, setChanging] = useState(false);
  const edit = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = useAction(async () => {
    await rpc('save_profile', { p_full_name: f.name, p_roll_no: f.roll, p_kaggle_username: kaggleUser(f.kaggle) });
    change((h) => ({ ...h, me: { ...h.me, full_name: f.name.trim(), roll_no: f.roll.trim(), kaggle_username: kaggleUser(f.kaggle) || null } }));
    say('Saved.');
  });
  return (
    <main className="page narrow">
      <h1>{first ? 'Tell us who you are' : 'Profile'}</h1>
      <p>Signed in as {me.email}. Your name appears on the leaderboard. Your roll number is only shown to the team.</p>
      <form onSubmit={(e) => { e.preventDefault(); save.run(); }}>
        <Field label="Full name"><input required value={f.name} onChange={edit('name')} autoComplete="name" /></Field>
        <Field label="Roll number"><input required value={f.roll} onChange={edit('roll')} inputMode="numeric" /></Field>
        <Field label="Kaggle username (optional)" hint="Needed only for tasks that run on Kaggle. You can add it later.">
          <input value={f.kaggle} onChange={edit('kaggle')} autoCapitalize="none" spellCheck="false" />
        </Field>
        <Problem>{save.error}</Problem>
        <Button type="submit" busy={save.busy}>{first ? 'Go to the tasks' : 'Save'}</Button>
      </form>
      {!first && <details className="change" onToggle={(e) => setChanging(e.currentTarget.open)}><summary>Change your password</summary>{changing && <PasswordForm label="Save password" onDone={() => change()} />}</details>}
    </main>
  );
}
