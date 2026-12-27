import { useState } from 'react';
import { formatDay, localDate } from '../../shared/event.ts';
import { countReplies } from '../../shared/layout.ts';
import { COURSES, SHOPPING_KINDS, type MenuItem, type ShoppingItem, type Task } from '../../shared/schema.ts';
import { newId, type Plan } from './api.ts';
import { amountNeeded, spending } from './money.ts';
import { Cell, dollars, PageHead, plural, QuickAdd, RemoveButton, toNumber } from './ui.tsx';

function Headcount({ plan }: { plan: Plan }) {
  const { settings, rsvps } = plan.state;
  const { coming } = countReplies(rsvps);
  return (
    <div className="headcount">
      <label>
        Amounts are for{' '}
        <Cell
          label="Number of people to plan for" type="number" min={1} max={500}
          value={settings.headcount}
          onSave={(v) => void plan.saveSettings({ headcount: Math.max(1, Math.round(toNumber(v))) })}
        />{' '}
        people.
      </label>
      {coming > 0 && coming !== settings.headcount && (
        <button className="quiet" onClick={() => void plan.saveSettings({ headcount: coming })}>
          Use the {coming} confirmed so far
        </button>
      )}
    </div>
  );
}

export function Todo({ plan }: { plan: Plan }) {
  const [showDone, setShowDone] = useState(false);
  const today = localDate(new Date());
  const tasks = [...plan.state.tasks].sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  const save = (t: Task, change: Partial<Task>) => void plan.save('tasks', [{ ...t, ...change }]);
  const open = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);

  const row = (t: Task) => (
    <li key={t.id} className={`task ${t.done ? 'is-done' : ''}`}>
      <input type="checkbox" aria-label={`Done: ${t.title}`} checked={t.done} onChange={() => save(t, { done: !t.done })} />
      <div className="task-words">
        <Cell label="Task" wrap required maxLength={160} value={t.title} onSave={(title) => save(t, { title })} />
        <Cell label={`Notes for ${t.title}`} className="soft" wrap maxLength={500} placeholder="Add a note" value={t.notes} onSave={(notes) => save(t, { notes })} />
      </div>
      <Cell label={`Who is doing: ${t.title}`} className="who" maxLength={40} placeholder="Who?" value={t.owner} onSave={(owner) => save(t, { owner })} />
      <Cell label={`Due date for ${t.title}`} className={!t.done && t.due && t.due < today ? 'late' : ''} type="date" value={t.due} onSave={(due) => save(t, { due })} />
      <RemoveButton what={t.title} onRemove={() => void plan.remove('tasks', [t.id])} />
    </li>
  );

  return (
    <>
      <PageHead title="To do">{open.length} left, {done.length} done.</PageHead>
      <QuickAdd
        label="Add a task" placeholder="Something that needs doing"
        onAdd={(title) => void plan.save('tasks', [{ id: newId(), title, due: '', owner: '', notes: '', done: false }])}
      />
      <ul className="rows">{open.map(row)}</ul>
      {done.length > 0 && (
        <>
          <button className="quiet" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            {showDone ? 'Hide' : 'Show'} {plural(done.length, 'finished task')}
          </button>
          {showDone && <ul className="rows">{done.map(row)}</ul>}
        </>
      )}
    </>
  );
}

export function Shopping({ plan }: { plan: Plan }) {
  const { shopping, settings } = plan.state;
  const money = spending(shopping);
  const save = (i: ShoppingItem, change: Partial<ShoppingItem>) => void plan.save('shopping', [{ ...i, ...change }]);
  const used = settings.budget > 0 ? Math.min(100, (money.expected / settings.budget) * 100) : 0;

  return (
    <>
      <PageHead title="Shopping">
        <p>
          {dollars(money.expected)} expected, {dollars(money.spent)} spent, out of{' '}
          <Cell label="Budget in dollars" type="number" min={0} value={settings.budget} onSave={(v) => void plan.saveSettings({ budget: toNumber(v) })} />
        </p>
        <div className={`meter ${money.expected > settings.budget ? 'over' : ''}`} aria-hidden="true"><i style={{ width: `${used}%` }} /></div>
      </PageHead>
      <Headcount plan={plan} />
      <QuickAdd
        label="Add an item" placeholder="Something to buy or rent"
        onAdd={(name) => void plan.save('shopping', [{
          id: newId(), name, kind: 'Other', perGuest: 0, quantity: 1, unit: '', estimate: 0, actual: 0, bought: false, notes: '',
        }])}
      />
      {SHOPPING_KINDS.map((kind) => {
        const items = shopping.filter((i) => i.kind === kind);
        if (!items.length) return null;
        return (
          <section key={kind} className="group">
            <h2>{kind}</h2>
            <div className="table-wrap">
              <table className="shopping">
                <thead>
                  <tr><th>Got it</th><th>Item</th><th>Need</th><th>Per person</th><th>Estimate</th><th>Paid</th><th>Group</th><th><span className="visually-hidden">Remove</span></th></tr>
                </thead>
                <tbody>
                  {items.map((i) => (
                    <tr key={i.id} className={i.bought ? 'is-done' : ''}>
                      <td><input type="checkbox" aria-label={`Got it: ${i.name}`} checked={i.bought} onChange={() => save(i, { bought: !i.bought })} /></td>
                      <td className="wide"><Cell label="Item" required maxLength={120} value={i.name} onSave={(name) => save(i, { name })} /></td>
                      <td><div className="need">
                        {i.perGuest > 0
                          ? <b>{amountNeeded(i, settings.headcount)}</b>
                          : <Cell label={`Quantity of ${i.name}`} type="number" min={0} value={i.quantity} onSave={(v) => save(i, { quantity: toNumber(v) })} />}
                        <Cell label={`Unit for ${i.name}`} maxLength={30} placeholder="unit" value={i.unit} onSave={(unit) => save(i, { unit })} />
                      </div></td>
                      <td><Cell label={`Amount of ${i.name} per person`} type="number" min={0} max={100} step="any" placeholder="fixed" value={i.perGuest} onSave={(v) => save(i, { perGuest: Math.min(100, toNumber(v)) })} /></td>
                      <td><Cell label={`Estimated cost of ${i.name}`} type="number" min={0} step="any" placeholder="$" value={i.estimate} onSave={(v) => save(i, { estimate: toNumber(v) })} /></td>
                      <td><Cell label={`Price paid for ${i.name}`} type="number" min={0} step="any" placeholder="$" value={i.actual} onSave={(v) => save(i, { actual: toNumber(v) })} /></td>
                      <td>
                        <select aria-label={`Group for ${i.name}`} value={i.kind} onChange={(e) => save(i, { kind: e.target.value as ShoppingItem['kind'] })}>
                          {SHOPPING_KINDS.map((k) => <option key={k}>{k}</option>)}
                        </select>
                      </td>
                      <td><RemoveButton what={i.name} onRemove={() => void plan.remove('shopping', [i.id])} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </>
  );
}

export function Menu({ plan }: { plan: Plan }) {
  const { menu, settings, rsvps } = plan.state;
  const needs = rsvps.filter((r) => r.status === 'confirmed' && r.attending && r.dietary);
  const save = (m: MenuItem, change: Partial<MenuItem>) => void plan.save('menu', [{ ...m, ...change }]);

  return (
    <>
      <PageHead title="Menu">
        {menu.filter((m) => m.decided).length} of {plural(menu.length, 'dish', 'dishes')} decided. The starting dishes are only ideas.
      </PageHead>
      <Headcount plan={plan} />
      <section className="callout">
        <h2>Allergies and food needs</h2>
        {needs.length === 0
          ? <p>None yet. They show up here as guests reply.</p>
          : <ul>{needs.map((r) => <li key={r.id}><strong>{r.name}{r.guestName && ` and ${r.guestName}`}:</strong> {r.dietary}</li>)}</ul>}
      </section>
      <QuickAdd
        label="Add a dish" placeholder="Name of the dish"
        onAdd={(name) => void plan.save('menu', [{ id: newId(), name, course: 'Mains', perGuest: 1, source: '', decided: false, notes: '' }])}
      />
      {COURSES.map((course) => {
        const items = menu.filter((m) => m.course === course);
        if (!items.length) return null;
        return (
          <section key={course} className="group">
            <h2>{course}</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Decided</th><th>Dish</th><th>Servings</th><th>Per person</th><th>Who makes it</th><th>Course</th><th><span className="visually-hidden">Remove</span></th></tr>
                </thead>
                <tbody>
                  {items.map((m) => (
                    <tr key={m.id}>
                      <td><input type="checkbox" aria-label={`Decided: ${m.name}`} checked={m.decided} onChange={() => save(m, { decided: !m.decided })} /></td>
                      <td className="wide"><Cell label="Dish" required maxLength={120} value={m.name} onSave={(name) => save(m, { name })} /></td>
                      <td><b>{amountNeeded({ perGuest: m.perGuest, quantity: 0 }, settings.headcount)}</b></td>
                      <td><Cell label={`Servings of ${m.name} per person`} type="number" min={0} max={20} step="any" value={m.perGuest} onSave={(v) => save(m, { perGuest: Math.min(20, toNumber(v)) })} /></td>
                      <td><Cell label={`Who makes ${m.name}`} maxLength={80} placeholder="Caterer, family…" value={m.source} onSave={(source) => save(m, { source })} /></td>
                      <td>
                        <select aria-label={`Course for ${m.name}`} value={m.course} onChange={(e) => save(m, { course: e.target.value as MenuItem['course'] })}>
                          {COURSES.map((c) => <option key={c}>{c}</option>)}
                        </select>
                      </td>
                      <td><RemoveButton what={m.name} onRemove={() => void plan.remove('menu', [m.id])} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </>
  );
}

export function Day({ plan }: { plan: Plan }) {
  const items = [...plan.state.timeline].sort((a, b) => a.time.localeCompare(b.time));
  return (
    <>
      <PageHead title="The day">{formatDay('2027-02-27', true)}, hour by hour. The times are a first draft.</PageHead>
      <QuickAdd
        label="Add a moment" placeholder="What happens"
        onAdd={(title) => void plan.save('timeline', [{ id: newId(), title, time: '18:00', owner: '' }])}
      />
      <ol className="rows">
        {items.map((t) => (
          <li key={t.id} className="moment">
            <Cell label={`Time for ${t.title}`} type="time" required value={t.time} onSave={(time) => void plan.save('timeline', [{ ...t, time }])} />
            <Cell label="What happens" wrap className="strong" required maxLength={160} value={t.title} onSave={(title) => void plan.save('timeline', [{ ...t, title }])} />
            <Cell label={`Who handles: ${t.title}`} className="who" maxLength={40} placeholder="Who?" value={t.owner} onSave={(owner) => void plan.save('timeline', [{ ...t, owner }])} />
            <RemoveButton what={t.title} onRemove={() => void plan.remove('timeline', [t.id])} />
          </li>
        ))}
      </ol>
    </>
  );
}
