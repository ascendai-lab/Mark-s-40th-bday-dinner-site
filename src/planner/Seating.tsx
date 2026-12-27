import { useState } from 'react';
import { peopleComing, type Person, type Piece } from '../../shared/schema.ts';
import { openChairs, seatEveryone, tableName, tablesIn, validSeats } from '../../shared/seating.ts';
import type { Plan } from './api.ts';
import { EditSheet, Field, numberIn, PageHead, plural, textIn } from './ui.tsx';

export function Seating({ plan }: { plan: Plan }) {
  const { pieces, rsvps, settings } = plan.state;
  const [editing, setEditing] = useState<Piece | 'new' | null>(null);
  const people = peopleComing(rsvps);
  const seats = validSeats(plan.state.seats, pieces, people);
  const tables = tablesIn(pieces);
  const at = new Map(seats.map((s) => [s.id, s.pieceId]));
  const unseated = people.filter((p) => !at.has(p.id));
  const chairs = tables.reduce((n, t) => n + t.seats, 0);

  function fill() {
    const added = seatEveryone(seats, pieces, people);
    const left = unseated.length - added.length;
    if (added.length) void plan.save('seats', added);
    plan.tell(
      left > 0 ? `${plural(left, 'person', 'people')} did not fit. Add a table.` : 'Everyone has a seat.',
      added.length ? () => void plan.remove('seats', added.map((s) => s.id)) : undefined,
    );
  }

  return (
    <>
      <PageHead
        title="Seating" add="Add a table" onAdd={() => setEditing('new')}
        note={`${plural(chairs, 'seat')} at ${plural(tables.length, 'table')}. ${plural(people.length, 'person is', 'people are')} coming.`}
      />
      <div className="panes">
      <aside className="no-print">
      {chairs > settings.capacity && (
        <p className="callout">That is more seats than the {settings.capacity} the hall allows.</p>
      )}
      {chairs < people.length && (
        <p className="callout">You need {plural(people.length - chairs, 'more seat')}. Add a table, or add seats to one.</p>
      )}
      {people.length === 0 && <p className="nothing">Once guests reply that they are coming, you can seat them here.</p>}
      {unseated.length > 0 && (
        <section className="callout no-print">
          <h2>{plural(unseated.length, 'person', 'people')} without a seat</h2>
          <p>
            {unseated.slice(0, 8).map((p) => p.name).join(', ')}
            {unseated.length > 8 && ` and ${unseated.length - 8} more`}
          </p>
          <button type="button" className="button small" onClick={fill}>Seat everyone for me</button>
          <p className="hint">Couples stay together, and the head table is left for you to fill.</p>
        </section>
      )}
      </aside>
      <div>
      <ul className="tables">
        {tables.map((t) => {
          const here = people.filter((p) => at.get(p.id) === t.id);
          return (
            <li key={t.id}>
              <button type="button" onClick={() => setEditing(t)}>
                <strong>{tableName(t)}</strong>
                <span className="soft">{here.length} of {plural(t.seats, 'seat')} taken</span>
                {here.map((p) => <span key={p.id}>{p.name}</span>)}
              </button>
            </li>
          );
        })}
      </ul>
      {seats.length > 0 && (
        <button type="button" className="button plain no-print" onClick={() => window.print()}>Print the seating chart</button>
      )}
      </div>
      </div>
      {editing && (
        <TableSheet
          table={editing === 'new' ? null : editing} plan={plan}
          people={people} at={at} tables={tables} onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

interface TableSheetProps {
  table: Piece | null;
  plan: Plan;
  people: Person[];
  /** Person to table. */
  at: Map<string, string>;
  tables: Piece[];
  onClose: () => void;
}

function TableSheet({ table, plan, people, at, tables, onClose }: TableSheetProps) {
  const numbers = tables.map((t) => Number(t.label.match(/^Table (\d+)$/)?.[1] ?? 0));
  const host = new Map(people.filter((p) => p.id.endsWith('-0')).map((p) => [p.rsvpId, p.name]));
  // As it was when the sheet opened, so names do not move while someone is picking.
  const [groups] = useState((): [string, Person[]][] => [
    ['At this table', people.filter((p) => table && at.get(p.id) === table.id)],
    ['Without a seat', people.filter((p) => !at.has(p.id))],
    ['At other tables', people.filter((p) => at.has(p.id) && at.get(p.id) !== table?.id)],
  ]);

  async function save(d: FormData, id: string) {
    const chosen = d.getAll('person').map(String);
    const next: Piece = {
      ...(table ?? { id, kind: 'round', x: 0, z: 0, turn: 0 }),
      label: textIn(d, 'label'),
      seats: Math.round(numberIn(d, 'seats', 1, 24)),
    };
    if (chosen.length > next.seats) {
      throw new Error(`You picked ${chosen.length} people for ${plural(next.seats, 'seat')}. Add seats or untick someone.`);
    }
    // People who stay keep their chair where they can. Everyone else takes what is open.
    const staying = plan.state.seats.filter((s) => s.pieceId === next.id && chosen.includes(s.id) && s.seat < next.seats);
    const kept = staying.filter((s, i) => staying.findIndex((o) => o.seat === s.seat) === i);
    const open = openChairs(next, kept);
    const added = chosen
      .filter((id) => !kept.some((s) => s.id === id))
      .map((id) => ({ id, pieceId: next.id, seat: open.shift()! }));
    const freed = plan.state.seats.filter((s) => s.pieceId === next.id && !chosen.includes(s.id)).map((s) => s.id);
    const failed = await plan.save('pieces', [next]);
    return failed ?? (added.length || freed.length ? plan.save('seats', added, freed) : null);
  }

  async function remove(t: Piece) {
    const freed = plan.state.seats.filter((s) => s.pieceId === t.id).map((s) => s.id);
    const failed = await plan.remove('pieces', [t.id]);
    return failed ?? (freed.length ? plan.remove('seats', freed) : null);
  }

  return (
    <EditSheet
      title={table ? tableName(table) : 'Add a table'} typing={false} onClose={onClose} onSave={save}
      onRemove={table ? () => remove(table) : undefined}
    >
      <div className="pair">
        <Field label="Name">
          {(id) => <input id={id} name="label" required maxLength={40} defaultValue={table ? tableName(table) : `Table ${Math.max(0, ...numbers) + 1}`} />}
        </Field>
        <Field label="Seats">
          {(id) => <input id={id} name="seats" type="number" inputMode="numeric" min={1} max={24} required defaultValue={table?.seats ?? 8} />}
        </Field>
      </div>
      {groups.map(([name, list]) => list.length > 0 && (
        <fieldset key={name} className="pick">
          <legend>{name}</legend>
          {list.map((p) => {
            const cameWith = p.id.endsWith('-0') ? undefined : host.get(p.rsvpId);
            const elsewhere = tables.find((t) => t.id === at.get(p.id) && t.id !== table?.id);
            return (
              <label key={p.id} className="check">
                <input type="checkbox" name="person" value={p.id} defaultChecked={!!table && at.get(p.id) === table.id} />
                <span>
                  {p.name}
                  <span className="soft">{[cameWith && `with ${cameWith}`, elsewhere && `at ${tableName(elsewhere)}`].filter(Boolean).join(', ')}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
      ))}
    </EditSheet>
  );
}
