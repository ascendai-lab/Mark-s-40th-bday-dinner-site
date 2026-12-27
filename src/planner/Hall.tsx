import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  countReplies, crowded, isTable, PIECE_INFO, pieceName, seatEveryone, validSeats,
} from '../../shared/layout.ts';
import { peopleComing, PIECE_KINDS, type Person, type Piece, type PieceKind, type Seat, type Settings } from '../../shared/schema.ts';
import { HallScene, type View } from '../hall/scene.ts';
import { newId, type Plan } from './api.ts';
import { Cell, Field, PageHead, plural, RemoveButton, toNumber } from './ui.tsx';

const VIEWS: Record<View, string> = { angle: 'Angle', above: 'From above', door: 'Walking in' };
const byName = (a: Piece, b: Piece) => pieceName(a).localeCompare(pieceName(b), 'en', { numeric: true });

export default function Hall({ plan }: { plan: Plan }) {
  const { pieces, settings, rsvps } = plan.state;
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<HallScene | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<View>('angle');
  const [evening, setEvening] = useState(false);
  const [broken, setBroken] = useState(false);
  const [adding, setAdding] = useState<PieceKind>('round');

  const people = useMemo(() => peopleComing(rsvps), [rsvps]);
  const seats = useMemo(() => validSeats(plan.state.seats, pieces, people), [plan.state.seats, pieces, people]);
  const names = useMemo(() => seatNames(pieces, seats, people), [pieces, seats, people]);
  const piece = pieces.find((p) => p.id === selected) ?? null;
  const tables = pieces.filter(isTable).sort(byName);
  const chairs = tables.reduce((n, t) => n + t.seats, 0);
  const tight = crowded(pieces);
  const outside = pieces.filter(
    (p) => Math.abs(p.x) > settings.hallWidth / 2 || Math.abs(p.z) > settings.hallLength / 2,
  );
  const unseated = people.filter((p) => !seats.some((s) => s.id === p.id));

  const change = (p: Piece, next: Partial<Piece>) => void plan.save('pieces', [{ ...p, ...next }]);
  const move = useRef<(id: string, x: number, z: number) => void>(() => {});
  move.current = (id, x, z) => {
    const p = pieces.find((q) => q.id === id);
    if (p) change(p, { x, z });
  };

  useEffect(() => {
    let live: HallScene;
    try {
      live = new HallScene(canvas.current!, {
        onSelect: setSelected,
        onMove: (id, x, z) => move.current(id, x, z),
      });
    } catch {
      setBroken(true);
      return;
    }
    scene.current = live;
    return () => {
      scene.current = null;
      live.destroy();
    };
  }, []);

  useEffect(() => scene.current?.update({ pieces, settings, names }), [pieces, settings, names]);
  useEffect(() => scene.current?.select(selected), [selected]);
  useEffect(() => scene.current?.setView(view), [view]);
  useEffect(() => scene.current?.setEvening(evening), [evening]);

  function add() {
    const info = PIECE_INFO[adding];
    const table = adding === 'round' || adding === 'banquet';
    const numbers = tables.map((t) => Number(t.label.match(/^Table (\d+)$/)?.[1] ?? 0));
    const p: Piece = {
      id: newId(), kind: adding, x: 0, z: 0, turn: 0, seats: info.seats,
      label: table ? `Table ${Math.max(0, ...numbers) + 1}` : info.name,
    };
    void plan.save('pieces', [p]);
    setSelected(p.id);
  }

  function removePiece(p: Piece) {
    const freed = plan.state.seats.filter((s) => s.pieceId === p.id).map((s) => s.id);
    setSelected(null);
    void plan.remove('pieces', [p.id]);
    if (freed.length) void plan.remove('seats', freed);
  }

  function nudge(e: KeyboardEvent) {
    const step = e.shiftKey ? 2 : 0.5;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (e.key === 'Escape') setSelected(null);
    if (!by || !piece) return;
    e.preventDefault();
    const limit = (v: number, size: number) => Math.max(-size / 2, Math.min(size / 2, v));
    change(piece, {
      x: limit(piece.x + by[0]!, settings.hallWidth),
      z: limit(piece.z + by[1]!, settings.hallLength),
    });
  }

  function reseat(person: Person | null, table: Piece, seat: number) {
    const sitting = seats.find((s) => s.pieceId === table.id && s.seat === seat);
    void plan.save(
      'seats',
      person ? [{ id: person.id, pieceId: table.id, seat }] : [],
      sitting ? [sitting.id] : [],
    );
  }

  return (
    <div className="hall">
      <PageHead title="Hall">
        {plural(chairs, 'chair')} at {plural(tables.length, 'table')}, {people.length} coming
        {people.length > 0 && `, ${unseated.length} without a seat`}.
        {!settings.hallMeasured && ' The room size is a guess until you measure it.'}
      </PageHead>

      <div className="stage">
        <div className="stage-tools">
          <div className="tabs" role="group" aria-label="Camera">
            {(Object.keys(VIEWS) as View[]).map((v) => (
              <button
                key={v} aria-pressed={view === v}
                onClick={() => (view === v ? scene.current?.setView(v) : setView(v))}
              >
                {VIEWS[v]}
              </button>
            ))}
          </div>
          <button className="button small plain" aria-pressed={evening} onClick={() => setEvening(!evening)}>
            {evening ? 'Turn the lights up' : 'Dim for dinner'}
          </button>
        </div>
        <div className="canvas-box">
          {broken
            ? <p>This browser can’t show the 3D room. Try Chrome or Safari. Seating below still works.</p>
            : <canvas
                ref={canvas} tabIndex={0} onKeyDown={nudge}
                aria-label="3D view of the hall. Drag a table to move it. With a table selected, use the arrow keys."
              />}
        </div>
        <p className="soft">Drag a table to move it. Drag the floor to turn the room. Pinch or scroll to zoom. Each floor tile is one foot.</p>
      </div>

      <div className="hall-side">
        {(chairs < people.length || chairs > settings.capacity || tight.length > 0 || outside.length > 0) && (
          <section className="callout" aria-label="Things to fix">
            <ul>
              {chairs < people.length && <li>You need {plural(people.length - chairs, 'more chair')}.</li>}
              {chairs > settings.capacity && <li>That is more chairs than the hall’s limit of {settings.capacity}.</li>}
              {outside.map((p) => <li key={p.id}>{pieceName(p)} is outside the room.</li>)}
              {tight.slice(0, 5).map(({ a, b, gap }) => (
                <li key={a.id + b.id}>
                  {pieceName(a)} and {pieceName(b)} {gap === 0 ? 'overlap once people sit down' : `are only ${gap.toFixed(1)} feet apart with chairs out`}.
                </li>
              ))}
              {tight.length > 5 && <li>And {tight.length - 5} more tight spots.</li>}
            </ul>
          </section>
        )}

        <section>
          <Field label="Selected">
            {(id) => (
              <select id={id} value={selected ?? ''} onChange={(e) => setSelected(e.target.value || null)}>
                <option value="">Nothing. Tap something in the room.</option>
                {[...pieces].sort(byName).map((p) => <option key={p.id} value={p.id}>{pieceName(p)}</option>)}
              </select>
            )}
          </Field>
          {piece ? (
            <PieceEditor
              key={piece.id} piece={piece} seats={seats} people={people} tables={tables}
              onChange={(next) => change(piece, next)}
              onRemove={() => removePiece(piece)}
              onSeat={(person, seat) => reseat(person, piece, seat)}
            />
          ) : (
            <div className="add-piece">
              <Field label="Add to the room">
                {(id) => (
                  <select id={id} value={adding} onChange={(e) => setAdding(e.target.value as PieceKind)}>
                    {PIECE_KINDS.map((k) => <option key={k} value={k}>{PIECE_INFO[k].name}</option>)}
                  </select>
                )}
              </Field>
              <button className="button" onClick={add}>Add</button>
            </div>
          )}
        </section>

        <Decor plan={plan} settings={settings} />
        <RoomSize plan={plan} settings={settings} />
      </div>

      <SeatingChart
        tables={tables} names={names} unseated={unseated} coming={countReplies(rsvps).coming}
        onSeatEveryone={() => {
          const added = seatEveryone(seats, pieces, people);
          for (let i = 0; i < added.length; i += 100) void plan.save('seats', added.slice(i, i + 100));
        }}
        onPick={(id) => {
          setSelected(id);
          canvas.current?.scrollIntoView({ block: 'center' });
        }}
      />
    </div>
  );
}

function seatNames(pieces: Piece[], seats: Seat[], people: Person[]): Map<string, (string | undefined)[]> {
  const who = new Map(people.map((p) => [p.id, p.name]));
  return new Map(
    pieces.filter(isTable).map((p) => [
      p.id,
      Array.from({ length: p.seats }, (_, i) =>
        who.get(seats.find((s) => s.pieceId === p.id && s.seat === i)?.id ?? '')),
    ]),
  );
}

interface EditorProps {
  piece: Piece;
  seats: Seat[];
  people: Person[];
  tables: Piece[];
  onChange: (next: Partial<Piece>) => void;
  onRemove: () => void;
  onSeat: (person: Person | null, seat: number) => void;
}

function PieceEditor({ piece, seats, people, tables, onChange, onRemove, onSeat }: EditorProps) {
  const turn = (by: number) => onChange({ turn: (((piece.turn + by) % 360) + 360) % 360 });
  const where = (id: string) => {
    const s = seats.find((x) => x.id === id);
    return s && tables.find((t) => t.id === s.pieceId);
  };
  const sorted = [...people].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="piece-editor">
      <div className="pair">
        <label>Name<Cell label="Name" maxLength={40} value={piece.label} onSave={(label) => onChange({ label })} /></label>
        {isTable(piece) && (
          <label>Chairs
            <Cell
              label="Chairs" type="number" min={1} max={24} value={piece.seats}
              onSave={(v) => onChange({ seats: Math.min(24, Math.max(1, Math.round(toNumber(v)))) })}
            />
          </label>
        )}
      </div>
      <div className="toolbar">
        {piece.kind !== 'round' && (
          <>
            <button className="button small plain" onClick={() => turn(15)}>Turn left</button>
            <button className="button small plain" onClick={() => turn(-15)}>Turn right</button>
          </>
        )}
        <RemoveButton what={pieceName(piece)} onRemove={onRemove} />
      </div>
      {isTable(piece) && (
        people.length === 0
          ? <p className="soft">Once guests reply you can seat them here.</p>
          : <ol className="seat-list">
              {Array.from({ length: piece.seats }, (_, i) => {
                const sitting = seats.find((s) => s.pieceId === piece.id && s.seat === i);
                return (
                  <li key={i}>
                    <select
                      aria-label={`Seat ${i + 1}`} value={sitting?.id ?? ''}
                      onChange={(e) => onSeat(people.find((p) => p.id === e.target.value) ?? null, i)}
                    >
                      <option value="">Open</option>
                      {sorted.map((p) => {
                        const at = where(p.id);
                        return <option key={p.id} value={p.id}>{p.name}{at && at.id !== piece.id ? ` (at ${pieceName(at)})` : ''}</option>;
                      })}
                    </select>
                  </li>
                );
              })}
            </ol>
      )}
    </div>
  );
}

function Decor({ plan, settings }: { plan: Plan; settings: Settings }) {
  const save = (s: Partial<Settings>) => void plan.saveSettings(s);
  return (
    <details open>
      <summary>Decorations</summary>
      <div className="swatches">
        <Color label="Tablecloths" value={settings.linen} onSave={(linen) => save({ linen })} />
        <Color label="Napkins and accents" value={settings.accent} onSave={(accent) => save({ accent })} />
        <Color label="Walls" value={settings.walls} onSave={(walls) => save({ walls })} />
      </div>
      <Field label="Centerpieces">
        {(id) => (
          <select id={id} value={settings.centerpiece} onChange={(e) => save({ centerpiece: e.target.value as Settings['centerpiece'] })}>
            <option value="candles">Candles and greenery</option>
            <option value="flowers">Flowers</option>
            <option value="none">None</option>
          </select>
        )}
      </Field>
      <label className="check"><input type="checkbox" checked={settings.stringLights} onChange={(e) => save({ stringLights: e.target.checked })} /> String lights</label>
      <label className="check"><input type="checkbox" checked={settings.chairCovers} onChange={(e) => save({ chairCovers: e.target.checked })} /> Chair covers</label>
    </details>
  );
}

/** Color pickers fire constantly while dragging, so save once the hand comes to rest. */
function Color({ label, value, onSave }: { label: string; value: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  const save = useRef(onSave);
  save.current = onSave;
  useEffect(() => setDraft(value), [value]);
  useEffect(() => {
    if (draft === value) return;
    const t = setTimeout(() => save.current(draft), 300);
    return () => clearTimeout(t);
  }, [draft, value]);
  return <label>{label}<input type="color" value={draft} onChange={(e) => setDraft(e.target.value)} /></label>;
}

function RoomSize({ plan, settings: s }: { plan: Plan; settings: Settings }) {
  const save = (next: Partial<Settings>) => void plan.saveSettings(next);
  const size = (v: string, min: number, max: number) => Math.min(max, Math.max(min, toNumber(v)));
  return (
    <details open={!s.hallMeasured}>
      <summary>Room size and limit</summary>
      <div className="pair three">
        <label>Width, ft<Cell label="Hall width in feet" type="number" value={s.hallWidth} onSave={(v) => save({ hallWidth: size(v, 15, 200) })} /></label>
        <label>Length, ft<Cell label="Hall length in feet" type="number" value={s.hallLength} onSave={(v) => save({ hallLength: size(v, 15, 250) })} /></label>
        <label>Ceiling, ft<Cell label="Ceiling height in feet" type="number" value={s.hallHeight} onSave={(v) => save({ hallHeight: size(v, 7, 40) })} /></label>
      </div>
      <label className="check"><input type="checkbox" checked={s.hallMeasured} onChange={(e) => save({ hallMeasured: e.target.checked })} /> These are the real measurements</label>
      <div className="pair">
        <label>Most people allowed<Cell label="Hall capacity" type="number" value={s.capacity} onSave={(v) => save({ capacity: Math.round(size(v, 1, 1000)) })} /></label>
      </div>
      <label className="check"><input type="checkbox" checked={s.capacityConfirmed} onChange={(e) => save({ capacityConfirmed: e.target.checked })} /> The hall confirmed this limit</label>
    </details>
  );
}

interface ChartProps {
  tables: Piece[];
  names: Map<string, (string | undefined)[]>;
  unseated: Person[];
  coming: number;
  onSeatEveryone: () => void;
  onPick: (id: string) => void;
}

function SeatingChart({ tables, names, unseated, coming, onSeatEveryone, onPick }: ChartProps) {
  return (
    <section className="chart">
      <h2>Seating chart</h2>
      {coming === 0 ? (
        <p className="soft">Names show up here as guests reply.</p>
      ) : (
        <div className="toolbar no-print">
          {unseated.length > 0 && <button className="button" onClick={onSeatEveryone}>Seat the {plural(unseated.length, 'person', 'people')} left</button>}
          <button className="button plain" onClick={() => window.print()}>Print the chart</button>
        </div>
      )}
      {unseated.length > 0 && <p className="no-print"><strong>No seat yet:</strong> {unseated.map((p) => p.name).join(', ')}</p>}
      <div className="chart-tables">
        {tables.map((t) => {
          const seated = (names.get(t.id) ?? []).filter((n): n is string => Boolean(n));
          return (
            <div key={t.id}>
              <h3><button className="link" onClick={() => onPick(t.id)}>{pieceName(t)}</button> <span className="soft">{seated.length} of {t.seats}</span></h3>
              <ul>{seated.map((n, i) => <li key={i}>{n}</li>)}</ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
