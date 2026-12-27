import '../tokens.css';
import './planner.css';
import { lazy, Suspense, useEffect, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { countReplies } from '../../shared/layout.ts';
import { call, usePlan, type Plan } from './api.ts';
import { Guests } from './Guests.tsx';
import { Overview } from './Overview.tsx';
import { Settings } from './Settings.tsx';
import { SignIn } from './SignIn.tsx';
import { Day, Menu, Shopping, Todo } from './Lists.tsx';

const Hall = lazy(() => import('./Hall.tsx'));

const PAGES: Record<string, { name: string; view: ComponentType<{ plan: Plan }> }> = {
  overview: { name: 'Overview', view: Overview },
  guests: { name: 'Guests', view: Guests },
  hall: { name: 'Hall', view: Hall },
  menu: { name: 'Menu', view: Menu },
  shopping: { name: 'Shopping', view: Shopping },
  todo: { name: 'To do', view: Todo },
  day: { name: 'The day', view: Day },
  settings: { name: 'Settings', view: Settings },
};

const currentPage = () => {
  const key = location.hash.slice(1);
  return key in PAGES ? key : 'overview';
};

function App() {
  const { plan, status, error, saving, refresh, clearError } = usePlan();
  const [page, setPage] = useState(currentPage);

  useEffect(() => {
    const change = () => {
      setPage(currentPage());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);

  // On phones the tabs scroll sideways, so bring the open one into sight.
  useEffect(() => {
    document.querySelector('nav [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [page, status]);

  if (status === 'signed-out') return <SignIn onDone={() => void refresh()} />;
  if (status === 'broken') {
    return (
      <main className="sign-in">
        <div>
          <h1>The planner did not load</h1>
          <p>Check your connection, then try again.</p>
          <button className="button" onClick={() => void refresh()}>Try again</button>
        </div>
      </main>
    );
  }
  if (!plan) return <p className="loading" role="status">Opening the planner…</p>;

  const toReview = countReplies(plan.state.rsvps).toReview;
  const View = PAGES[page]!.view;
  return (
    <div className="app">
      <nav aria-label="Planner">
        <a className="brand" href="/" target="_blank" rel="noreferrer" title="Open the invitation">Mark at forty</a>
        <ul>
          {Object.entries(PAGES).map(([key, { name }]) => (
            <li key={key}>
              <a href={`#${key}`} aria-current={key === page ? 'page' : undefined}>
                {name}
                {key === 'guests' && toReview > 0 && (
                  <span className="count" aria-label={`${toReview} to review`}>{toReview}</span>
                )}
              </a>
            </li>
          ))}
        </ul>
        <div className="nav-foot">
          <span role="status">{saving ? 'Saving…' : `Signed in as ${plan.state.me.name}`}</span>
          <button
            className="quiet"
            onClick={() => void call('account/sign-out', 'POST', {}).finally(() => void refresh())}
          >
            Sign out
          </button>
        </div>
      </nav>
      <main>
        {error && (
          <p className="error banner" role="alert">
            {error} <button className="quiet" onClick={clearError}>Dismiss</button>
          </p>
        )}
        <Suspense fallback={<p className="loading" role="status">Opening the hall…</p>}>
          <View plan={plan} />
        </Suspense>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
