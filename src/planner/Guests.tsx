import { useState } from 'react';
import { answerOf } from '../../shared/answer.ts';
import { formatPhone } from '../../shared/phone.ts';
import { countReplies, type Guest, type Rsvp } from '../../shared/schema.ts';
import { call, merge, newId, type Plan } from './api.ts';
import { dialNumber, guestRows, inviteText, parseGuests, says, smsLink, toCsv, type Row as GuestRow } from './guestList.ts';
import { EditSheet, Field, PageHead, plural, Row, Sheet, textIn } from './ui.tsx';

const FILTERS = {
  coming: 'Coming', maybe: 'Maybe', waiting: 'No reply', 'not-invited': 'Not invited', 'not-coming': 'Can’t come',
} as const;
type Filter = keyof typeof FILTERS;

export function Guests({ plan }: { plan: Plan }) {
  const [filter, setFilter] = useState<Filter | null>(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<GuestRow | 'new' | null>(null);
  const [pasting, setPasting] = useState(false);
  const { rsvps, settings, me } = plan.state;
  const rows = guestRows(plan.state);
  const { coming } = countReplies(rsvps);
  const shown = rows.filter(
    (r) =>
      (!filter || r.status === filter) &&
      `${r.name} ${r.rsvp?.guestName ?? ''} ${r.phone} ${r.guest?.group ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const review = rsvps.filter((r) => r.status === 'pending' || r.proposed);
  async function decide(id: string, decision: string) {
    const failed = await plan.act(() => call('plan/rsvps', 'POST', { id, decision }));
    if (!failed && decision === 'decline') plan.tell('Declined.', () => void decide(id, 'wait'));
  }

  function download() {
    const url = URL.createObjectURL(new Blob(['\ufeff', toCsv(rows)], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: 'guest-list.csv' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <PageHead
        title="Guests" add="Add a guest" onAdd={() => setEditing('new')}
        note={`${plural(coming, 'person is', 'people are')} coming, counting the guests they bring.`}
      />

      <div className="panes">
      {review.length > 0 && (
        <aside>
          <section className="callout">
            <h2>Needs your OK</h2>
            <ul>{review.map((r) => <Review key={r.id} reply={r} decide={decide} />)}</ul>
          </section>
        </aside>
      )}
      <div>

      {rows.length === 0 ? (
        <div className="nothing">
          <h2>Start with your guest list</h2>
          <p>
            Add each person with their cell phone number. When they reply with that number they are
            counted right away. A reply from any other number waits here for your OK.
          </p>
        </div>
      ) : (
        <>
          <div className="tiles" role="group" aria-label="Show only">
            {(Object.keys(FILTERS) as Filter[]).map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(filter === f ? null : f)}>
                <strong>{f === 'coming' ? coming : rows.filter((r) => r.status === f).length}</strong> {FILTERS[f]}
              </button>
            ))}
          </div>
          <input type="search" aria-label="Search guests" placeholder="Search by name or group" value={search} onChange={(e) => setSearch(e.target.value)} />
          <ul className="group">
            {shown.map((r) => (
              <Row
                key={r.id}
                title={r.name}
                note={<Status row={r} />}
                onOpen={() => setEditing(r)}
                action={r.guest && r.phone && (!r.rsvp || r.status === 'maybe') && (
                  <a
                    className={r.status === 'not-invited' ? 'button small' : 'button small plain'}
                    href={smsLink(r.phone, inviteText(r, me.role === 'owner', settings.rsvpBy, `${location.origin}/`))}
                    aria-label={`${r.status === 'not-invited' ? 'Invite' : 'Remind'} ${r.name} by text`}
                    onClick={() => {
                      if (r.status !== 'not-invited') return;
                      // Saving turns this link into the reminder, so let the phone open the invitation first.
                      setTimeout(() => void plan.save('guests', [{ ...r.guest!, invitedAt: new Date().toISOString() }]));
                    }}
                  >
                    {r.status === 'not-invited' ? 'Invite' : 'Remind'}
                  </a>
                )}
              />
            ))}
          </ul>
          {shown.length === 0 && <p className="nothing">Nobody matches.</p>}
        </>
      )}
      <div className="toolbar">
        <button type="button" className="button plain" onClick={() => setPasting(true)}>Paste a list</button>
        {rows.length > 0 && <button type="button" className="button plain" onClick={download}>Download a spreadsheet</button>}
      </div>
      </div>
      </div>

      {editing && <GuestSheet plan={plan} row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {pasting && <PasteSheet plan={plan} onClose={() => setPasting(false)} />}
    </>
  );
}

function Status({ row: { status, rsvp, phone } }: { row: GuestRow }) {
  if (!rsvp) {
    return (
      <>
        {status === 'waiting' ? 'Invited, no reply yet' : 'Not invited yet'}
        {!phone && <span className="late">, no phone number</span>}
      </>
    );
  }
  return (
    <>
      <span className={rsvp.attending ? 'good' : ''}>{ANSWERS[answerOf(rsvp)]}</span>
      {rsvp.guestName && ` with ${rsvp.guestName}`}
      {rsvp.dietary && `. Food: ${rsvp.dietary}`}
      {rsvp.message && <q>{rsvp.message}</q>}
    </>
  );
}

function Review({ reply: r, decide }: { reply: Rsvp; decide: (id: string, d: string) => unknown }) {
  if (r.status === 'pending') {
    return (
      <li>
        <p>
          <strong>{r.name}</strong> is {says(r)}. {formatPhone(r.phone)} is not on your guest list.
          {r.proposed && ` A second reply from this number came from another device: ${r.proposed.name}, ${says(r.proposed)}.`}
        </p>
        {r.message && <q>{r.message}</q>}
        <div className="toolbar">
          <button type="button" className="button small" onClick={() => decide(r.id, 'confirm')}>Approve</button>
          <button type="button" className="button small plain" onClick={() => decide(r.id, 'decline')}>Decline</button>
        </div>
      </li>
    );
  }
  return (
    <li>
      <p>
        <strong>{r.name}</strong> is down as {says(r)}. A new reply for {formatPhone(r.phone)} came from a different
        device: <strong>{r.proposed!.name}</strong>, {says(r.proposed!)}.
      </p>
      {r.proposed!.message && <q>{r.proposed!.message}</q>}
      <div className="toolbar">
        <button type="button" className="button small" onClick={() => decide(r.id, 'accept-change')}>Use the new reply</button>
        <button type="button" className="button small plain" onClick={() => decide(r.id, 'dismiss-change')}>Keep the first one</button>
      </div>
    </li>
  );
}

const ANSWERS = { none: 'No reply', yes: 'Coming', maybe: 'Maybe', no: 'Can’t come' } as const;

function GuestSheet({ plan, row, onClose }: { plan: Plan; row: GuestRow | null; onClose: () => void }) {
  const { guest: old, rsvp: reply } = row ?? {};
  const [answer, setAnswer] = useState<keyof typeof ANSWERS>(reply ? answerOf(reply) : 'none');
  // Someone who replied without being on the list has no guest record to hold these.
  const listed = !row || !!old;

  async function save(d: FormData, id: string) {
    const guest: Guest = {
      id: old?.id ?? id,
      name: textIn(d, 'name'), phone: textIn(d, 'phone'), group: textIn(d, 'group'),
      notes: old?.notes ?? '',
      invitedAt: answer !== 'none' ? old?.invitedAt ?? '' : d.has('invited') ? old?.invitedAt || new Date().toISOString() : '',
    };
    if (listed) await call('plan/guests', 'POST', { save: [merge(old, guest, plan.state.guests.find((g) => g.id === guest.id))] });
    if (answer !== 'none') {
      const coming = answer === 'yes';
      const next = {
        name: guest.name, phone: guest.phone, attending: coming, maybe: answer === 'maybe',
        guestName: coming ? textIn(d, 'guestName') : '',
        dietary: coming ? textIn(d, 'dietary') : '',
      };
      const opened = reply && {
        name: row!.name, phone: formatPhone(row!.phone), attending: reply.attending, maybe: answerOf(reply) === 'maybe', guestName: reply.guestName, dietary: reply.dietary,
      };
      // The guest may have sent a new reply while this was open. It stays unless the reply was edited here.
      if (!opened || (Object.keys(next) as (keyof typeof next)[]).some((k) => next[k] !== opened[k])) {
        const now = plan.state.rsvps.find((r) => r.id === reply?.id);
        const merged = merge<typeof next>(opened, next, now && { ...now, maybe: answerOf(now) === 'maybe' });
        // Two fields hold the answer, so an answer changed here is saved whole.
        if (reply && answer !== answerOf(reply)) Object.assign(merged, { attending: next.attending, maybe: next.maybe });
        await call('plan/rsvps', 'PUT', { id: guest.id, message: '', ...merged, ...(reply && { id: reply.id }) });
      }
    } else if (reply) {
      await call('plan/rsvps', 'POST', { id: reply.id, decision: 'delete' });
    }
    await plan.act(async () => {});
  }

  async function remove() {
    if (reply) await call('plan/rsvps', 'POST', { id: reply.id, decision: 'delete' });
    if (old) await call('plan/guests', 'POST', { remove: [old.id] });
    await plan.act(async () => {});
  }

  return (
    <EditSheet title={row ? row.name : 'Add a guest'} onClose={onClose} onSave={save} onRemove={row ? remove : undefined}>
      {row?.phone && (
        <div className="toolbar">
          <a className="button small plain" href={`tel:${dialNumber(row.phone)}`}>Call</a>
          <a className="button small plain" href={`sms:${dialNumber(row.phone)}`}>Text</a>
        </div>
      )}
      {reply?.message && <q>{reply.message}</q>}
      <Field label="Name">{(id) => <input id={id} name="name" autoComplete="off" defaultValue={row?.name} maxLength={80} required />}</Field>
      <Field label="Cell phone" hint="This is how their reply is matched to them.">
        {(id) => <input id={id} name="phone" type="tel" autoComplete="off" maxLength={40} defaultValue={formatPhone(row?.phone ?? '')} />}
      </Field>
      <fieldset className="field">
        <legend>Their reply</legend>
        <div className="choices">
          {(Object.keys(ANSWERS) as (keyof typeof ANSWERS)[]).filter((a) => listed || a !== 'none').map((a) => (
            <label key={a}>
              <input type="radio" name="answer" checked={answer === a} onChange={() => setAnswer(a)} />
              <span>{ANSWERS[a]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {answer === 'yes' && (
        <>
          <Field label="Bringing">{(id) => <input id={id} name="guestName" autoComplete="off" defaultValue={reply?.guestName} maxLength={80} placeholder="One guest, first and last name" />}</Field>
          <Field label="Food allergies or needs">{(id) => <input id={id} name="dietary" autoComplete="off" defaultValue={reply?.dietary} maxLength={300} />}</Field>
        </>
      )}
      {answer === 'none' && listed && (
        <label className="check">
          <input type="checkbox" name="invited" defaultChecked={!!old?.invitedAt} />
          <span>The invitation was sent</span>
        </label>
      )}
      {listed && (
        <Field label="Group" hint="Family, church, work. Anything that helps you find them.">
          {(id) => <input id={id} name="group" autoComplete="off" defaultValue={old?.group} maxLength={40} />}
        </Field>
      )}
    </EditSheet>
  );
}

function PasteSheet({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const known = new Set(plan.state.guests.map((g) => g.phone).filter(Boolean));
  const found = parseGuests(text).filter((g, i, all) =>
    !g.phone || (!known.has(g.phone) && all.findIndex((o) => o.phone === g.phone) === i));
  const missing = found.filter((g) => !g.phone).length;

  async function add(close: () => void) {
    setBusy(true);
    try {
      const guests = found.map((g): Guest => ({ ...g, id: newId(), group: '', notes: '', invitedAt: '' }));
      for (let i = 0; i < guests.length; i += 100) {
        await call('plan/guests', 'POST', { save: guests.slice(i, i + 100) });
      }
      await plan.act(async () => {});
      close();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Sheet title="Paste a list" typing onClose={onClose}>
      {(close) => (
        <>
          <Field label="One person per line, with their phone number">
            {(id) => (
              <textarea id={id} rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Jordan Rivera, 856-555-0143\nSam Taylor 609 555 0178'} />
            )}
          </Field>
          {found.length > 0 && (
            <p className="soft">
              Found {plural(found.length, 'new guest')}
              {missing > 0 && `, ${missing} without a phone number I could read`}.
            </p>
          )}
          <div className="sheet-foot">
            {error && <p className="error" role="alert">{error}</p>}
            <button type="button" className="button" disabled={!found.length || busy} onClick={() => void add(close)}>
              {busy ? 'Adding…' : found.length ? `Add ${plural(found.length, 'guest')}` : 'Add guests'}
            </button>
          </div>
        </>
      )}
    </Sheet>
  );
}
