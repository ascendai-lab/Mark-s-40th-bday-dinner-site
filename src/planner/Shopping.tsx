import { useState } from 'react';
import { SHOPPING_KINDS, type ShoppingItem } from '../../shared/schema.ts';
import type { Plan } from './api.ts';
import { DetailsSheet, Headcount } from './Details.tsx';
import { amountNeeded, spending } from './money.ts';
import { dollars, EditSheet, Field, numberIn, PageHead, Row, Tabs, textIn } from './ui.tsx';

export function Shopping({ plan }: { plan: Plan }) {
  const { shopping, settings } = plan.state;
  const [view, setView] = useState<'buy' | 'got'>('buy');
  const [editing, setEditing] = useState<ShoppingItem | 'new' | null>(null);
  const got = shopping.filter((i) => i.bought);
  const shown = view === 'got' ? got : shopping.filter((i) => !i.bought);

  function tick(i: ShoppingItem) {
    void plan.save('shopping', [{ ...i, bought: !i.bought }]);
    plan.tell(i.bought ? 'Back on the list.' : 'Marked as bought.', () => void plan.save('shopping', [i]));
  }

  return (
    <>
      <PageHead title="Shopping" add="Add an item" onAdd={() => setEditing('new')} />
      <div className="panes">
      <aside>
        <Budget plan={plan} />
        <Headcount plan={plan} />
      </aside>
      <div>
      <Tabs label="Show" tabs={{ buy: `To buy ${shopping.length - got.length}`, got: `Got it ${got.length}` }} open={view} onPick={setView} />
      {SHOPPING_KINDS.map((kind) => {
        const items = shown.filter((i) => i.kind === kind);
        return items.length > 0 && (
          <section key={kind} className="group">
            <h2>{kind}</h2>
            <ul>
              {items.map((i) => {
                const amount = amountNeeded(i, settings.headcount);
                const price = i.actual || i.estimate;
                return (
                  <Row
                    key={i.id}
                    title={i.name}
                    note={[amount > 0 && `${amount.toLocaleString('en-US')} ${i.unit}`.trim(), i.notes].filter(Boolean).join(', ')}
                    end={price > 0 && <>{dollars(price)}{i.actual > 0 && <small>paid</small>}</>}
                    tick={{ label: 'Got it', on: i.bought, onChange: () => tick(i) }}
                    onOpen={() => setEditing(i)}
                  />
                );
              })}
            </ul>
          </section>
        );
      })}
      {shown.length === 0 && <p className="nothing">{view === 'buy' ? 'You have everything on the list.' : 'Nothing is bought yet.'}</p>}
      </div>
      </div>
      {editing && <ItemSheet item={editing === 'new' ? null : editing} plan={plan} onClose={() => setEditing(null)} />}
    </>
  );
}

export function Budget({ plan }: { plan: Plan }) {
  const { shopping, settings } = plan.state;
  const [changing, setChanging] = useState(false);
  const { expected, spent } = spending(shopping);
  const left = settings.budget - expected;
  return (
    <div className="budget">
      <dl className="figures">
        <div><dt>Budget</dt><dd>{dollars(settings.budget)}</dd></div>
        <div><dt>Planned</dt><dd>{dollars(expected)}</dd></div>
        <div><dt>Spent</dt><dd>{dollars(spent)}</dd></div>
      </dl>
      <div className={left < 0 ? 'meter over' : 'meter'} aria-hidden="true">
        <i style={{ width: `${Math.min(100, (expected / (settings.budget || 1)) * 100)}%` }} />
      </div>
      <p>
        {left < 0
          ? <span className="late">The plan is {dollars(-left)} over the budget.</span>
          : left === 0 ? 'The whole budget is planned.' : `${dollars(left)} is not planned yet.`}{' '}
        <button type="button" className="link" onClick={() => setChanging(true)}>Change the budget</button>
      </p>
      {changing && <DetailsSheet plan={plan} onClose={() => setChanging(false)} />}
    </div>
  );
}

function ItemSheet({ item: i, plan, onClose }: { item: ShoppingItem | null; plan: Plan; onClose: () => void }) {
  function save(d: FormData, id: string) {
    const each = textIn(d, 'per') === 'each';
    return plan.edit('shopping', i, {
      id: i?.id ?? id, bought: i?.bought ?? false,
      name: textIn(d, 'name'),
      kind: textIn(d, 'kind') as ShoppingItem['kind'],
      perGuest: each ? numberIn(d, 'amount', 0, 100) : 0,
      quantity: each ? i?.quantity ?? 0 : numberIn(d, 'amount', 0, 100_000),
      unit: textIn(d, 'unit'),
      estimate: numberIn(d, 'estimate', 0, 1_000_000),
      actual: numberIn(d, 'actual', 0, 1_000_000),
      notes: textIn(d, 'notes'),
    });
  }
  return (
    <EditSheet
      title={i ? 'Edit item' : 'Add an item'} onClose={onClose} onSave={save}
      onRemove={i ? () => plan.remove('shopping', [i.id]) : undefined}
    >
      <Field label="Item">{(id) => <input id={id} name="name" required maxLength={120} defaultValue={i?.name} />}</Field>
      <div className="pair">
        <Field label="How many">
          {(id) => <input id={id} name="amount" type="number" inputMode="decimal" min={0} step="any" defaultValue={i ? i.perGuest || i.quantity || '' : ''} />}
        </Field>
        <Field label="Counted">
          {(id) => (
            <select id={id} name="per" defaultValue={i && i.perGuest > 0 ? 'each' : 'total'}>
              <option value="total">In total</option>
              <option value="each">For each person</option>
            </select>
          )}
        </Field>
      </div>
      <div className="pair">
        <Field label="Unit">{(id) => <input id={id} name="unit" maxLength={30} placeholder="bottles, packs" defaultValue={i?.unit} />}</Field>
        <Field label="Group">
          {(id) => <select id={id} name="kind" defaultValue={i?.kind ?? 'Food'}>{SHOPPING_KINDS.map((k) => <option key={k}>{k}</option>)}</select>}
        </Field>
      </div>
      <div className="pair">
        <Field label="Estimate, in dollars">
          {(id) => <input id={id} name="estimate" type="number" inputMode="decimal" min={0} step="any" defaultValue={i?.estimate || ''} />}
        </Field>
        <Field label="Price paid">
          {(id) => <input id={id} name="actual" type="number" inputMode="decimal" min={0} step="any" defaultValue={i?.actual || ''} />}
        </Field>
      </div>
      <Field label="Notes">{(id) => <textarea id={id} name="notes" rows={2} maxLength={300} defaultValue={i?.notes} />}</Field>
    </EditSheet>
  );
}
