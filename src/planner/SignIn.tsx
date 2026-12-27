import { useState, type FormEvent } from 'react';
import { call } from './api.ts';
import { Field } from './ui.tsx';

type Mode = 'sign-in' | 'setup' | 'join';

const COPY: Record<Mode, { title: string; note: string; button: string }> = {
  'sign-in': { title: 'Dinner planner', note: 'Sign in to see replies, seating and lists.', button: 'Sign in' },
  setup: {
    title: 'Set up the planner',
    note: 'Enter the setup code from Netlify and choose your sign-in. You can come back here if you ever forget your password.',
    button: 'Create my sign-in',
  },
  join: {
    title: 'Welcome',
    note: 'Choose the email and password you will use to open the planner.',
    button: 'Save and open the planner',
  },
};

export function SignIn({ onDone }: { onDone: () => void }) {
  const [link] = useState(() => new URLSearchParams(location.hash.slice(1)));
  const token = link.get('join') ?? '';
  const mode: Mode = token ? 'join' : link.has('setup') ? 'setup' : 'sign-in';
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const copy = COPY[mode];

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError('');
    try {
      await call(`account/${mode}`, 'POST', { ...data, ...(token ? { token } : {}) });
      history.replaceState(null, '', location.pathname);
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="sign-in">
      <form onSubmit={submit}>
        <h1>{copy.title}</h1>
        <p>{copy.note}</p>
        {mode === 'setup' && (
          <>
            <Field label="Setup code">{(id) => <input id={id} name="code" type="password" autoComplete="off" required />}</Field>
            <Field label="Your first name">{(id) => <input id={id} name="name" autoComplete="given-name" maxLength={60} required />}</Field>
          </>
        )}
        <Field label="Email">{(id) => <input id={id} name="email" type="email" autoComplete="username" required />}</Field>
        <Field label="Password" hint={mode === 'sign-in' ? undefined : 'At least 10 characters.'}>
          {(id) => (
            <input
              id={id} name="password" type="password" required
              minLength={mode === 'sign-in' ? undefined : 10}
              autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
            />
          )}
        </Field>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button" disabled={busy}>{busy ? 'One moment…' : copy.button}</button>
      </form>
    </main>
  );
}
