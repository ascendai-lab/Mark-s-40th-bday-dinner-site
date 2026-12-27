import './planner.css';
import { useEffect, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { countReplies } from '../../shared/schema.ts';
import { call, usePlan, type Notice, type Plan } from './api.ts';
import { Day } from './Day.tsx';
import { Guests } from './Guests.tsx';
import { Menu } from './Menu.tsx';
import { Overview } from './Overview.tsx';
import { Seating } from './Seating.tsx';
import { Settings } from './Settings.tsx';
import { Shopping } from './Shopping.tsx';
import { SignIn } from './SignIn.tsx';
import { Todo } from './Todo.tsx';
import { PageHead } from './ui.tsx';

interface Page {
  name: string;
  view: ComponentType<{ plan: Plan }>;
  /** Drawing for the bar at the bottom of a phone. */
  icon?: string;
  /** Pages without a drawing are listed under More, with a few words about each. */
  about?: string;
}

const PAGES: Record<string, Page> = {
  overview: { name: 'Home', view: Overview, icon: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z' },
  guests: { name: 'Guests', view: Guests, icon: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c0-4 2.7-6 6.5-6s6.5 2 6.5 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.5c2.3.7 3.5 2.6 3.5 5.5' },
  todo: { name: 'To do', view: Todo, icon: 'm3 7 2 2 3.5-4M3 17l2 2 3.5-4M12 7h9M12 17h9' },
  shopping: { name: 'Shopping', view: Shopping, icon: 'M2 4h3l2.5 11h11L21 7.5H6M9 19.5h.01M17 19.5h.01' },
  menu: { name: 'Menu', view: Menu, about: 'Dishes, and what guests can’t eat' },
  seating: { name: 'Seating', view: Seating, about: 'Who sits at which table' },
  day: { name: 'The day', view: Day, about: 'What happens hour by hour' },
  settings: { name: 'Settings', view: Settings, about: 'Dates, limits, photo and who can sign in' },
};
const MORE = 'M5 12h.01M12 12h.01M19 12h.01';

const currentPage = () => {
  const key = location.hash.slice(1);
  return key in PAGES || key === 'more' ? key : 'overview';
};

const Icon = ({ path }: { path: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>;

function App() {
  const { plan, status, notice, saving, refresh, dismiss } = usePlan();
  const [page, setPage] = useState(currentPage);

  useEffect(() => {
    const change = () => {
      setPage(currentPage());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);

  if (status === 'signed-out') return <SignIn onDone={() => void refresh()} />;
  if (status === 'broken') {
    return (
      <main className="sign-in">
        <div>
          <h1>The planner did not load</h1>
          <p>Check your connection, then try again.</p>
          <button type="button" className="button" onClick={() => void refresh()}>Try again</button>
        </div>
      </main>
    );
  }
  if (!plan) return <p className="loading" role="status">Opening the planner…</p>;

  const toReview = countReplies(plan.state.rsvps).toReview;
  const View = PAGES[page]?.view;
  const signOut = (
    <div className="signed-in">
      <span>Signed in as {plan.state.me.name}</span>
      <button
        type="button"
        className="quiet"
        onClick={() => void call('account/sign-out', 'POST', {}).finally(() => void refresh())}
      >
        Sign out
      </button>
    </div>
  );
  return (
    <div className="app">
      <nav aria-label="Planner">
        <ul>
          {Object.entries(PAGES).map(([key, { name, icon }]) => (
            <li key={key} className={icon ? '' : 'wide-only'}>
              <a href={`#${key}`} aria-current={key === page ? 'page' : undefined}>
                {icon && <Icon path={icon} />}
                {name}
                {key === 'guests' && toReview > 0 && (
                  <span className="count" aria-label={`${toReview} to review`}>{toReview}</span>
                )}
              </a>
            </li>
          ))}
          <li className="phone-only">
            <a href="#more" aria-current={PAGES[page]?.icon ? undefined : 'page'}><Icon path={MORE} />More</a>
          </li>
        </ul>
        <div className="wide-only">
          <a href="/" target="_blank" rel="noreferrer">See the invitation</a>
          {signOut}
        </div>
      </nav>
      <main>
        {View ? <View plan={plan} /> : (
          <>
            <PageHead title="More" />
            <ul className="links">
              {Object.entries(PAGES).filter(([, p]) => !p.icon).map(([key, { name, about }]) => (
                <li key={key}><a href={`#${key}`}>{name}<span className="soft">{about}</span></a></li>
              ))}
              <li><a href="/" target="_blank" rel="noreferrer">See the invitation<span className="soft">Opens what your guests see</span></a></li>
            </ul>
            {signOut}
          </>
        )}
      </main>
      <div className="toasts" role="status">
        {saving && !notice && <p className="toast saving">Saving…</p>}
        {notice && <Toast key={notice.text} notice={notice} onClose={dismiss} />}
      </div>
    </div>
  );
}

function Toast({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  useEffect(() => {
    if (notice.bad) return;
    const t = setTimeout(onClose, 6000);
    return () => clearTimeout(t);
  }, [notice]);
  return (
    <p className={notice.bad ? 'toast bad' : 'toast'}>
      <span>{notice.text}</span>
      <button type="button" onClick={() => { notice.undo?.(); onClose(); }}>{notice.undo ? 'Undo' : 'Close'}</button>
    </p>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
