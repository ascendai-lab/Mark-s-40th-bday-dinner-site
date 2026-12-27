import { useState } from 'react';
import { COURSES, type MenuItem } from '../../shared/schema.ts';
import type { Plan } from './api.ts';
import { Headcount } from './Details.tsx';
import { amountNeeded } from './money.ts';
import { EditSheet, Field, numberIn, PageHead, plural, Row, textIn } from './ui.tsx';

export function Menu({ plan }: { plan: Plan }) {
  const { menu, settings, rsvps } = plan.state;
  const [editing, setEditing] = useState<MenuItem | 'new' | null>(null);
  const needs = rsvps.filter((r) => r.status === 'confirmed' && r.attending && r.dietary);
  const decided = menu.filter((m) => m.decided).length;

  return (
    <>
      <PageHead
        title="Menu" add="Add a dish" onAdd={() => setEditing('new')}
        note={`${decided} of ${plural(menu.length, 'dish', 'dishes')} decided. Tick a dish once you are sure of it.`}
      />
      <div className="panes">
      <aside>
      <section className="callout">
        <h2>Allergies and food needs</h2>
        {needs.length === 0
          ? <p>None yet. They show up here as guests reply.</p>
          : <ul>{needs.map((r) => <li key={r.id}><strong>{r.name}{r.guestName && ` and ${r.guestName}`}:</strong> {r.dietary}</li>)}</ul>}
      </section>
      <Headcount plan={plan} />
      </aside>
      <div>
      {COURSES.map((course) => {
        const items = menu.filter((m) => m.course === course);
        return items.length > 0 && (
          <section key={course} className="group">
            <h2>{course}</h2>
            <ul>
              {items.map((m) => (
                <Row
                  key={m.id}
                  title={m.name}
                  note={[
                    `${amountNeeded({ perGuest: m.perGuest, quantity: 0 }, settings.headcount)} servings`,
                    m.source && `made by ${m.source}`,
                  ].filter(Boolean).join(', ')}
                  tick={{ label: 'Decided', on: m.decided, onChange: () => void plan.save('menu', [{ ...m, decided: !m.decided }]) }}
                  onOpen={() => setEditing(m)}
                />
              ))}
            </ul>
          </section>
        );
      })}
      </div>
      </div>
      {editing && <DishSheet dish={editing === 'new' ? null : editing} plan={plan} onClose={() => setEditing(null)} />}
    </>
  );
}

function DishSheet({ dish: m, plan, onClose }: { dish: MenuItem | null; plan: Plan; onClose: () => void }) {
  return (
    <EditSheet
      title={m ? 'Edit dish' : 'Add a dish'}
      onClose={onClose}
      onSave={(d, id) => plan.edit('menu', m, {
        id: m?.id ?? id, decided: m?.decided ?? false,
        name: textIn(d, 'name'), course: textIn(d, 'course') as MenuItem['course'],
        perGuest: numberIn(d, 'perGuest', 0, 20), source: textIn(d, 'source'), notes: textIn(d, 'notes'),
      })}
      onRemove={m ? () => plan.remove('menu', [m.id]) : undefined}
    >
      <Field label="Dish">{(id) => <input id={id} name="name" required maxLength={120} defaultValue={m?.name} />}</Field>
      <div className="pair">
        <Field label="Course">
          {(id) => <select id={id} name="course" defaultValue={m?.course ?? 'Mains'}>{COURSES.map((c) => <option key={c}>{c}</option>)}</select>}
        </Field>
        <Field label="Servings per person">
          {(id) => <input id={id} name="perGuest" type="number" inputMode="decimal" min={0} max={20} step="any" defaultValue={m?.perGuest ?? 1} />}
        </Field>
      </div>
      <Field label="Who makes it">{(id) => <input id={id} name="source" maxLength={80} defaultValue={m?.source} />}</Field>
      <Field label="Notes">{(id) => <textarea id={id} name="notes" rows={2} maxLength={300} defaultValue={m?.notes} />}</Field>
    </EditSheet>
  );
}
