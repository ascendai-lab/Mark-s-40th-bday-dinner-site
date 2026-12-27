import { EVENT, formatDay, localDate } from '../../shared/event.ts';
import { countReplies, isTable } from '../../shared/layout.ts';
import type { Plan } from './api.ts';
import { spending } from './money.ts';
import { dollars, PageHead, plural } from './ui.tsx';

const daysUntil = (day: string, today: string) =>
  Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);

export function Overview({ plan }: { plan: Plan }) {
  const { rsvps, guests, tasks, pieces, shopping, settings } = plan.state;
  const today = localDate(new Date());
  const replies = countReplies(rsvps);
  const replied = new Set(rsvps.map((r) => r.phone).filter(Boolean));
  const waiting = guests.filter((g) => !g.phone || !replied.has(g.phone)).length;
  const chairs = pieces.filter(isTable).reduce((n, p) => n + p.seats, 0);
  const money = spending(shopping);
  const next = tasks
    .filter((t) => !t.done)
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))
    .slice(0, 6);
  const toGo = daysUntil('2027-02-27', today);

  return (
    <>
      <PageHead title={toGo > 0 ? `${plural(toGo, 'day')} to go` : toGo === 0 ? 'Today is the day' : 'What a night'}>
        {EVENT.dateLong} at {EVENT.time}
      </PageHead>

      <p className="headline">
        <strong>{plural(replies.coming, 'person is', 'people are')} coming.</strong>{' '}
        {guests.length === 0
          ? 'Add your guest list to start inviting people.'
          : `${plural(waiting, 'guest')} on the list ${waiting === 1 ? 'has' : 'have'} not replied${replies.notComing ? `, and ${replies.notComing} can’t make it` : ''}.`}
      </p>
      {replies.toReview > 0 && (
        <p className="callout">
          {plural(replies.toReview, 'reply needs', 'replies need')} your OK. <a href="#guests">Review now</a>
        </p>
      )}

      <div className="split">
        <section>
          <h2>Next up</h2>
          <ul className="rows">
            {next.map((t) => {
              const late = t.due !== '' && t.due < today;
              return (
                <li key={t.id} className="check-row">
                  <label>
                    <input type="checkbox" checked={false} onChange={() => void plan.save('tasks', [{ ...t, done: true }])} />
                    <span>{t.title}</span>
                  </label>
                  {t.due && <span className={late ? 'late' : 'soft'}>{late ? `Was due ${formatDay(t.due)}` : formatDay(t.due)}</span>}
                </li>
              );
            })}
            {next.length === 0 && <li className="soft">Everything on the list is done.</li>}
          </ul>
          <a href="#todo">See the whole list</a>
        </section>

        <section>
          <h2>Where things stand</h2>
          <dl className="facts">
            <div><dt>Reply by</dt><dd>{formatDay(settings.rsvpBy)}</dd></div>
            <div><dt>Planning for</dt><dd>{plural(settings.headcount, 'person', 'people')}</dd></div>
            <div><dt>Chairs in the layout</dt><dd>{chairs}{chairs < replies.coming ? ', not enough yet' : ''}</dd></div>
            <div>
              <dt>Hall limit</dt>
              <dd>{settings.capacity}{settings.capacityConfirmed ? '' : ', not confirmed'}</dd>
            </div>
            <div>
              <dt>Budget</dt>
              <dd>
                {dollars(money.expected)} of {dollars(settings.budget)}
                {money.expected > settings.budget && <span className="late"> over by {dollars(money.expected - settings.budget)}</span>}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </>
  );
}
