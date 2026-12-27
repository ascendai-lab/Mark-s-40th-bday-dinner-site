import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';

export const dollars = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n % 1 ? 2 : 0 });

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

type CellProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  label: string;
  value: string | number;
  onSave: (value: string) => void;
  /** Let long text wrap onto more lines. Enter still saves. */
  wrap?: boolean;
};

/** An input that saves when you leave it or press Enter, and backs out on Escape. */
export function Cell({ label, value, onSave, wrap, className = '', ...rest }: CellProps) {
  const shown = rest.type === 'number' && value === 0 ? '' : String(value);
  const [draft, setDraft] = useState(shown);
  const focused = useRef(false);
  const cancelled = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(shown);
  }, [shown]);

  const Tag = (wrap ? 'textarea' : 'input') as 'input';
  return (
    <Tag
      {...rest}
      {...(wrap ? { rows: 1 } : {})}
      aria-label={label}
      className={`cell ${className}`}
      value={draft}
      onFocus={() => (focused.current = true)}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          cancelled.current = true;
          e.currentTarget.blur();
        }
      }}
      onBlur={() => {
        focused.current = false;
        const keep = !cancelled.current && draft !== shown && !(rest.required && !draft.trim());
        cancelled.current = false;
        if (keep) onSave(draft);
        else setDraft(shown);
      }}
    />
  );
}

export const toNumber = (v: string) => Math.max(0, Number(v) || 0);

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

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
    >
      <div className="dialog-body">
        <header>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="quiet" onClick={() => ref.current?.close()}>Close</button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** Asks once more in place, so a slip of the thumb does not delete anything. */
export function RemoveButton({ what, onRemove }: { what: string; onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const t = setTimeout(() => setSure(false), 4000);
    return () => clearTimeout(t);
  }, [sure]);
  return (
    <button
      type="button"
      className={sure ? 'quiet danger' : 'quiet'}
      aria-label={sure ? `Yes, remove ${what}` : `Remove ${what}`}
      onClick={() => (sure ? onRemove() : setSure(true))}
    >
      {sure ? 'Remove?' : 'Remove'}
    </button>
  );
}

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="page-head">
      <h1>{title}</h1>
      {children && <div className="page-note">{children}</div>}
    </header>
  );
}

/** One-line form for adding to a list. Keeps focus so several can be typed in a row. */
export function QuickAdd({ label, placeholder, onAdd }: { label: string; placeholder: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState('');
  return (
    <form
      className="quick-add"
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onAdd(text.trim());
        setText('');
      }}
    >
      <input aria-label={label} placeholder={placeholder} value={text} maxLength={120} onChange={(e) => setText(e.target.value)} />
      <button className="button">{label}</button>
    </form>
  );
}
