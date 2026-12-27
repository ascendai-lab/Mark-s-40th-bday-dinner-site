import { useState } from 'react';
import { EVENT, localDate } from '../../shared/event.ts';
import { countReplies, type Rsvp, type Task } from '../../shared/schema.ts';
import type { Plan } from './api.ts';
import { guestRows, says } from './guestList.ts';
import { Budget } from './Shopping.tsx';
import { byDue, TaskRow, TaskSheet } from './Todo.tsx';
import { plural } from './ui.tsx';

const daysUntil = (day: string, today: string) => Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);

export function Overview({ plan }: { plan: Plan }) {
  const { rsvps, tasks, settings } = plan.state;
  const [editing, setEditing] = useState<Task | null>(null);
  const toGo = daysUntil(EVENT.startsAt.slice(0, 10), localDate(new Date()));
  const { coming, maybe, notComing, toReview } = countReplies(rsvps);
  const rows = guestRows(plan.state);
  const waiting = rows.filter((r) => r.status === 'waiting').length;
  const unsent = rows.filter((r) => r.status === 'not-invited').length;
  const counts = [
    maybe > 0 && `${plural(maybe, 'person', 'people')} said maybe`,
    waiting > 0 && `${plural(waiting, 'person has', 'people have')} not replied`,
    unsent > 0 && `${plural(unsent, 'person is', 'people are')} still to be invited`,
    notComing > 0 && `${plural(notComing, 'person', 'people')} can’t come`,
  ].filter(Boolean);
  const next = tasks.filter((t) => !t.done).sort(byDue).slice(0, 5);
  const latest = rsvps
    .filter((r) => r.status === 'confirmed')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5);

  return (
    <>
      <header className="hero">
        <h1>{toGo > 0 ? `${plural(toGo, 'day')} to go` : toGo === 0 ? 'Today is the day' : 'What a night'}</h1>
        <p>{EVENT.dateLong} at <span className="together">{EVENT.time}</span></p>
        <a className="hero-count" href="#guests"><strong>{coming}</strong> coming <span>The hall holds {settings.capacity}</span></a>
      </header>

      {toReview > 0 && (
        <p className="callout">
          {plural(toReview, 'reply needs', 'replies need')} your OK. <a href="#guests">Review now</a>
        </p>
      )}
      <Room coming={coming} open={maybe + waiting + unsent} capacity={settings.capacity} />

      <div className="split">
        <section>
          <h2>Replies</h2>
          {rows.length === 0
            ? <p>Nobody is on the guest list yet. <a href="#guests">Add your guests</a></p>
            : (
              <p>
                {counts.length ? counts.join(', ') : 'Everyone has replied'}. <a href="#guests">Open the guest list</a>
              </p>
            )}
          {latest.length > 0 && <ul className="latest">{latest.map((r) => <Latest key={r.id} reply={r} />)}</ul>}
        </section>

        <section>
          <h2>Next up</h2>
          <ul>{next.map((t) => <TaskRow key={t.id} task={t} plan={plan} onOpen={() => setEditing(t)} />)}</ul>
          {next.length === 0 && <p>Everything on the list is done.</p>}
          <p><a href="#todo">See the whole list</a></p>
        </section>

        <section>
          <h2>Budget</h2>
          <Budget plan={plan} />
        </section>
      </div>
      {editing && <TaskSheet task={editing} plan={plan} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Says so early when the replies still out could fill more than the room. */
function Room({ coming, open, capacity }: { coming: number; open: number; capacity: number }) {
  if (coming > capacity) {
    return <p className="callout bad">{coming} people are coming and the hall holds {capacity}. That is {coming - capacity} too many.</p>;
  }
  const most = coming + open * 2;
  if (most <= capacity) return null;
  return (
    <p className="callout">
      Keep an eye on the count. If everyone who is unsure or has not replied says yes and brings a guest, that makes {most} people.
      The hall holds {capacity}.
    </p>
  );
}

function Latest({ reply: r }: { reply: Rsvp }) {
  return (
    <li>
      <span><strong>{r.name}</strong> is {says(r)}</span>
      <span className="soft">{new Date(r.updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
    </li>
  );
}
