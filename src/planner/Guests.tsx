import { useState, type FormEvent } from 'react';
import { countReplies } from '../../shared/layout.ts';
import { formatPhone } from '../../shared/phone.ts';
import type { Guest, Rsvp } from '../../shared/schema.ts';
import { call, newId, type Plan } from './api.ts';
import { guestRows, inviteText, parseGuests, smsLink, toCsv, type Row } from './guestList.ts';
import { Dialog, Field, PageHead, plural, RemoveButton } from './ui.tsx';

const FILTERS = {
  all: 'Everyone', coming: 'Coming', waiting: 'No reply', 'not-invited': 'Not invited', 'not-coming': 'Can’t come',
} as const;
type Filter = keyof typeof FILTERS;

export function Guests({ plan }: { plan: Plan }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [pasting, setPasting] = useState(false);
  const { rsvps, settings, me } = plan.state;
  const rows = guestRows(plan.state);
  const { coming } = countReplies(rsvps);
  const count = (f: Filter) => (f === 'all' ? rows.length : rows.filter((r) => r.status === f).length);
  const shown = rows.filter(
    (r) =>
      (filter === 'all' || r.status === filter) &&
      `${r.name} ${r.rsvp?.guestName ?? ''} ${r.phone} ${r.guest?.group ?? ''}`.toLowerCase().includes(search.toLowerCase()),
  );
  const review = rsvps.filter((r) => r.status === 'pending' || r.proposed);
  const link = `${location.origin}/`;
  const decide = (id: string, decision: string) =>
    void plan.act(() => call('plan/rsvps', 'POST', { id, decision }));

  function download() {
    const url = URL.createObjectURL(new Blob(['\ufeff', toCsv(rows)], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: 'guest-list.csv' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <PageHead title="Guests">
        {plural(coming, 'person is', 'people are')} coming, counting the guests they bring.
      </PageHead>

      {review.length > 0 && (
        <section className="review">
          <h2>Needs your OK</h2>
          <ul>
            {review.map((r) => <Review key={r.id} reply={r} decide={decide} />)}
          </ul>
        </section>
      )}

      <div className="toolbar">
        <button className="button" onClick={() => setEditing('new')}>Add a guest</button>
        <button className="button plain" onClick={() => setPasting(true)}>Paste a list</button>
        {rows.length > 0 && <button className="button plain" onClick={download}>Download as a spreadsheet</button>}
      </div>

      {rows.length === 0 ? (
        <div className="empty">
          <h2>Start with your guest list</h2>
          <p>
            Add each person with their cell phone number. When they reply with that number they are
            counted right away. A reply from any other number waits here for your OK.
          </p>
        </div>
      ) : (
        <>
          <div className="filters">
            <div className="tabs" role="group" aria-label="Show">
              {(Object.keys(FILTERS) as Filter[]).map((f) => (
                <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>{FILTERS[f]} {count(f)}</button>
              ))}
            </div>
            <input type="search" aria-label="Search guests" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <ul className="rows">
            {shown.map((r) => (
              <li key={r.id} className="guest">
                <div className="guest-who">
                  <strong>{r.name}</strong>
                  <span className="soft">{[formatPhone(r.phone) || 'No phone number', r.guest?.group].filter(Boolean).join(', ')}</span>
                </div>
                <div className="guest-status">
                  <Status row={r} />
                  {r.rsvp?.dietary && <span className="soft">Food: {r.rsvp.dietary}</span>}
                  {r.rsvp?.message && <q>{r.rsvp.message}</q>}
                </div>
                <div className="guest-actions">
                  {r.guest && r.phone && !r.rsvp && (
                    <a
                      className="button small"
                      href={smsLink(r.phone, inviteText(r, me.role === 'owner', settings.rsvpBy, link))}
                      onClick={() => {
                        if (!r.guest!.invitedAt) void plan.save('guests', [{ ...r.guest!, invitedAt: new Date().toISOString() }]);
                      }}
                    >
                      {r.status === 'waiting' ? 'Text a reminder' : 'Text the invite'}
                    </a>
                  )}
                  <button className="quiet" aria-label={`Edit ${r.name}`} onClick={() => setEditing(r)}>Edit</button>
                </div>
              </li>
            ))}
            {shown.length === 0 && <li className="soft">Nobody matches.</li>}
          </ul>
        </>
      )}

      {editing && <GuestForm key={editing === 'new' ? 'new' : editing.id} plan={plan} row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {pasting && <PasteForm plan={plan} onClose={() => setPasting(false)} />}
    </>
  );
}

function Status({ row }: { row: Row }) {
  switch (row.status) {
    case 'coming':
      return <span className="good">Coming{row.rsvp?.guestName ? ` with ${row.rsvp.guestName}` : ''}</span>;
    case 'not-coming':
      return <span>Can’t come</span>;
    case 'waiting':
      return <span className="soft">Invited, no reply yet</span>;
    case 'not-invited':
      return <span className="soft">Not invited yet</span>;
  }
}

const says = (a: { attending: boolean; guestName: string }) =>
  a.attending ? `coming${a.guestName ? ` with ${a.guestName}` : ' alone'}` : 'can’t come';

function Review({ reply: r, decide }: { reply: Rsvp; decide: (id: string, d: string) => void }) {
  if (r.status === 'pending') {
    return (
      <li>
        <p>
          <strong>{r.name}</strong> says they are {says(r)}. {formatPhone(r.phone)} is not on your guest list.
          {r.message && <q>{r.message}</q>}
          {r.proposed && <span className="soft"> A second reply from this number came from another device: {r.proposed.name}, {says(r.proposed)}.</span>}
        </p>
        <div className="toolbar">
          <button className="button small" onClick={() => decide(r.id, 'confirm')}>Approve</button>
          <button className="button small plain" onClick={() => decide(r.id, 'decline')}>Decline</button>
        </div>
      </li>
    );
  }
  return (
    <li>
      <p>
        <strong>{r.name}</strong> is down as {says(r)}. A new reply for {formatPhone(r.phone)} came from a different
        device: <strong>{r.proposed!.name}</strong>, {says(r.proposed!)}.
        {r.proposed!.message && <q>{r.proposed!.message}</q>}
      </p>
      <div className="toolbar">
        <button className="button small" onClick={() => decide(r.id, 'accept-change')}>Use the new reply</button>
        <button className="button small plain" onClick={() => decide(r.id, 'dismiss-change')}>Keep the first one</button>
      </div>
    </li>
  );
}

function GuestForm({ plan, row, onClose }: { plan: Plan; row: Row | null; onClose: () => void }) {
  const reply = row?.rsvp;
  const [answer, setAnswer] = useState(reply ? (reply.attending ? 'yes' : 'no') : 'none');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const get = (k: string) => String(new FormData(form).get(k) ?? '').trim();
    const form = e.currentTarget;
    const guest: Guest = {
      id: row?.guest?.id ?? newId(),
      name: get('name'), phone: get('phone'), group: get('group'),
      notes: row?.guest?.notes ?? '', invitedAt: row?.guest?.invitedAt ?? '',
    };
    setBusy(true);
    try {
      if (!row || row.guest) await call('plan/guests', 'POST', { save: [guest] });
      if (answer !== 'none') {
        await call('plan/rsvps', 'PUT', {
          id: reply?.id ?? guest.id, name: guest.name, phone: guest.phone,
          attending: answer === 'yes',
          guestName: answer === 'yes' ? get('guestName') : '',
          dietary: answer === 'yes' ? get('dietary') : '',
          message: reply?.message ?? '',
        });
      } else if (reply) {
        await call('plan/rsvps', 'POST', { id: reply.id, decision: 'delete' });
      }
      await plan.act(async () => {});
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function remove() {
    const ok = await plan.act(async () => {
      if (reply) await call('plan/rsvps', 'POST', { id: reply.id, decision: 'delete' });
      if (row?.guest) await call('plan/guests', 'POST', { remove: [row.guest.id] });
    });
    if (ok) onClose();
  }

  return (
    <Dialog title={row ? row.name : 'Add a guest'} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Name">{(id) => <input id={id} name="name" defaultValue={row?.name} maxLength={80} required />}</Field>
        <Field label="Cell phone" hint="This is how their reply is matched to them.">
          {(id) => <input id={id} name="phone" type="tel" defaultValue={formatPhone(row?.phone ?? '')} />}
        </Field>
        {(!row || row.guest) && (
          <Field label="Group" hint="Family, church, work. Anything that helps you find them.">
            {(id) => <input id={id} name="group" defaultValue={row?.guest?.group} maxLength={40} />}
          </Field>
        )}
        <Field label="Their reply" hint="Fill this in yourself if they told you in person or by phone.">
          {(id) => (
            <select id={id} value={answer} onChange={(e) => setAnswer(e.target.value)}>
              <option value="none">No reply yet</option>
              <option value="yes">Coming</option>
              <option value="no">Can’t come</option>
            </select>
          )}
        </Field>
        {answer === 'yes' && (
          <>
            <Field label="Bringing">{(id) => <input id={id} name="guestName" defaultValue={reply?.guestName} maxLength={80} placeholder="One guest, first and last name" />}</Field>
            <Field label="Food allergies or needs">{(id) => <input id={id} name="dietary" defaultValue={reply?.dietary} maxLength={300} />}</Field>
          </>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="toolbar">
          <button className="button" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          {row && <RemoveButton what={row.name} onRemove={() => void remove()} />}
        </div>
      </form>
    </Dialog>
  );
}

function PasteForm({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const known = new Set(plan.state.guests.map((g) => g.phone).filter(Boolean));
  const found = parseGuests(text).filter((g, i, all) =>
    !g.phone || (!known.has(g.phone) && all.findIndex((o) => o.phone === g.phone) === i));
  const missing = found.filter((g) => !g.phone).length;

  async function add() {
    try {
      const guests = found.map((g): Guest => ({ ...g, id: newId(), group: '', notes: '', invitedAt: '' }));
      for (let i = 0; i < guests.length; i += 100) {
        await call('plan/guests', 'POST', { save: guests.slice(i, i + 100) });
      }
      await plan.act(async () => {});
      onClose();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <Dialog title="Paste a list" onClose={onClose}>
      <Field label="One person per line, with their phone number">
        {(id) => (
          <textarea id={id} rows={9} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Jordan Rivera, 856-555-0143\nSam Taylor 609 555 0178'} />
        )}
      </Field>
      {found.length > 0 && (
        <p className="soft">
          Found {plural(found.length, 'new guest')}
          {missing > 0 && `, ${missing} without a phone number I could read`}.
        </p>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button" disabled={!found.length} onClick={() => void add()}>
        {found.length ? `Add ${plural(found.length, 'guest')}` : 'Add guests'}
      </button>
    </Dialog>
  );
}
