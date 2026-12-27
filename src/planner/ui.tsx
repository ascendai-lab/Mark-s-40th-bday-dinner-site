import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { newId } from './api.ts';

export const dollars = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n % 1 ? 2 : 0 });

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "2027-01-03" to "Sun, Jan 3". */
export const shortDay = (day: string) =>
  new Date(day).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });

export const textIn = (data: FormData, name: string) => String(data.get(name) ?? '').trim();
export const numberIn = (data: FormData, name: string, min: number, max: number) =>
  Math.min(max, Math.max(min, Number(data.get(name)) || 0));

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

/** Who is doing something, with the names used so far offered as you type. */
export function OwnerField({ value, known }: { value?: string; known: string[] }) {
  const list = useId();
  return (
    <Field label="Who is doing it">
      {(id) => (
        <>
          <input id={id} name="owner" list={list} maxLength={40} defaultValue={value} />
          <datalist id={list}>{[...new Set(known)].filter(Boolean).map((n) => <option key={n} value={n} />)}</datalist>
        </>
      )}
    </Field>
  );
}

interface SheetProps {
  title: string;
  /** Start on the first field. Otherwise nothing is focused, so no keyboard covers what is there. */
  typing: boolean;
  onClose: () => void;
  children: (close: () => void) => ReactNode;
}

/** Slides up from the bottom on phones and sits in the middle on larger screens. */
export function Sheet({ title, typing, onClose, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const touched = useRef(false);
  const titleId = useId();
  useEffect(() => {
    ref.current!.showModal();
    ref.current!.querySelector<HTMLElement>(typing ? 'input, textarea' : 'h2')!.focus();
  }, []);
  const close = () => ref.current?.close();
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onInput={() => (touched.current = true)}
      // A stray tap outside should not throw away what was typed.
      onClick={(e) => e.target === ref.current && !touched.current && close()}
    >
      <div className="sheet">
        <header>
          <h2 id={titleId} tabIndex={-1}>{title}</h2>
          <button type="button" className="quiet" onClick={close}>Close</button>
        </header>
        {children(close)}
      </div>
    </dialog>
  );
}

/** Fails by throwing or by handing back what went wrong. */
type Work = void | Promise<Error | null | void>;

interface EditSheetProps {
  title: string;
  /** Unless told otherwise, only something new starts on its first field. */
  typing?: boolean;
  /**
   * The sheet stays open with the reason if this fails, so nothing typed is lost.
   * `id` is for something new, and stays the same if saving is tried again.
   */
  onSave: (data: FormData, id: string) => Work;
  /** Leave out when adding something new. */
  onRemove?: () => Work;
  onClose: () => void;
  children: ReactNode;
}

export function EditSheet({ title, typing, onSave, onRemove, onClose, children }: EditSheetProps) {
  const [id] = useState(newId);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(work: () => Work, close: () => void) {
    setBusy(true);
    setError('');
    try {
      const failed = await work();
      if (failed) throw failed;
      close();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  return (
    <Sheet title={title} typing={typing ?? !onRemove} onClose={onClose}>
      {(close) => (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            void run(() => onSave(data, id), close);
          }}
        >
          {children}
          <div className="sheet-foot">
            {error && <p className="error" role="alert">{error}</p>}
            <button className="button" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
            {onRemove && <RemoveButton onRemove={() => void run(onRemove, close)} />}
          </div>
        </form>
      )}
    </Sheet>
  );
}

/**
 * Asks once more in place, so a slip of the thumb does not delete anything.
 * Say `what` it removes where the screen around it does not.
 */
export function RemoveButton({ what, onRemove }: { what?: string; onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const t = setTimeout(() => setSure(false), 4000);
    return () => clearTimeout(t);
  }, [sure]);
  const label = sure ? 'Tap again to remove' : 'Remove';
  return (
    <button
      type="button"
      className={sure ? 'quiet danger' : 'quiet'}
      aria-label={what && `${label} ${what}`}
      onClick={() => (sure ? onRemove() : setSure(true))}
    >
      {label}
    </button>
  );
}

/** The title stays at the top while the page scrolls, so adding something is always in reach. */
export function PageHead({ title, note, add, onAdd }: { title: string; note?: ReactNode; add?: string; onAdd?: () => void }) {
  return (
    <>
      <header className="page-head">
        <h1>{title}</h1>
        {add && <button type="button" className="button add" onClick={onAdd}>{add}</button>}
      </header>
      {note && <p className="page-note">{note}</p>}
    </>
  );
}

interface RowProps {
  title: string;
  note?: ReactNode;
  /** Shown at the right, such as a price. */
  end?: ReactNode;
  /** Shown before the words, such as a time. */
  lead?: ReactNode;
  tick?: { label: string; on: boolean; onChange: () => void };
  /** A second thing to press, beside the row. */
  action?: ReactNode;
  onOpen: () => void;
}

/** One line in a list. The box ticks it off, and pressing anywhere else opens it. */
export function Row({ title, note, end, lead, tick, action, onOpen }: RowProps) {
  return (
    <li className={tick?.on ? 'row is-done' : 'row'}>
      {tick && (
        <label className="tick">
          <input type="checkbox" aria-label={`${tick.label}: ${title}`} checked={tick.on} onChange={tick.onChange} />
        </label>
      )}
      <button type="button" className="row-main" onClick={onOpen}>
        {lead && <span className="row-lead">{lead}</span>}
        <span className="row-words">
          <span className="row-title">{title}</span>
          {note && <span className="row-note">{note}</span>}
        </span>
        {end && <span className="row-end">{end}</span>}
      </button>
      {action}
    </li>
  );
}

export function Tabs<K extends string>({ label, tabs, open, onPick }: {
  label: string; tabs: Record<K, string>; open: K; onPick: (key: K) => void;
}) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {(Object.keys(tabs) as K[]).map((key) => (
        <button key={key} type="button" aria-pressed={open === key} onClick={() => onPick(key)}>{tabs[key]}</button>
      ))}
    </div>
  );
}
