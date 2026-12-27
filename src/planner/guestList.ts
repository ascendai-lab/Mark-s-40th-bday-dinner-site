import { answerOf } from '../../shared/answer.ts';
import { EVENT, formatDay } from '../../shared/event.ts';
import { formatPhone, normalizePhone } from '../../shared/phone.ts';
import type { Guest, PlanState, Rsvp } from '../../shared/schema.ts';

export interface Row {
  id: string;
  name: string;
  phone: string;
  guest?: Guest;
  rsvp?: Rsvp;
  status: 'coming' | 'maybe' | 'not-coming' | 'waiting' | 'not-invited';
}

const REPLIED = { yes: 'coming', maybe: 'maybe', no: 'not-coming' } as const;

/** The guest list joined with replies, plus approved replies from people not on the list. */
export function guestRows({ guests, rsvps }: Pick<PlanState, 'guests' | 'rsvps'>): Row[] {
  const confirmed = rsvps.filter((r) => r.status === 'confirmed');
  const byPhone = new Map(confirmed.filter((r) => r.phone).map((r) => [r.phone, r]));
  const used = new Set<string>();
  const rows = guests.map((guest): Row => {
    const rsvp = confirmed.find((r) => r.id === guest.id) ?? (guest.phone ? byPhone.get(guest.phone) : undefined);
    if (rsvp) used.add(rsvp.id);
    return {
      id: guest.id, name: guest.name, phone: guest.phone, guest, rsvp,
      status: rsvp ? REPLIED[answerOf(rsvp)] : guest.invitedAt ? 'waiting' : 'not-invited',
    };
  });
  const extra = confirmed
    .filter((r) => !used.has(r.id))
    .map((r): Row => ({
      id: r.id, name: r.name, phone: r.phone, rsvp: r,
      status: REPLIED[answerOf(r)],
    }));
  return [...rows, ...extra].sort((a, b) => a.name.localeCompare(b.name));
}

/** A bare 1 is only a country code after a comma or before a dash, so "Cousin 1" keeps its number. */
const US_PHONE = /(?<!\d)(?:\+1[\s.-]*|(?<!\w)1[.-]\s*|(?<=[,;\t]\s*)1\s+)?\(?[2-9]\d{2}\)?[\s.-]*\d{3}[\s.-]*\d{4}(?!\d)/;
const OTHER_PHONE = /\+\d[\d\s().-]{6,}\d/;

/** Reads a pasted list, one person per line, with the phone number anywhere on the line. */
export function parseGuests(text: string): { name: string; phone: string }[] {
  return text
    .split('\n')
    .map((line) => {
      const found = line.match(US_PHONE) ?? line.match(OTHER_PHONE);
      const phone = found ? normalizePhone(found[0]) : null;
      const name = (phone ? line.replace(found![0], ' ') : line)
        .replace(/[\t,;|]+/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/^[\s-]+|[\s:-]+$/g, '')
        .slice(0, 80);
      return { name, phone: phone ?? '' };
    })
    .filter((g) => g.name);
}

export function inviteText(row: Row, fromHost: boolean, rsvpBy: string, link: string): string {
  const first = row.name.split(' ')[0];
  if (row.status === 'waiting') {
    return `Hi ${first}, just checking that you saw the invitation to ${fromHost ? 'my' : `${EVENT.host}’s`} birthday dinner. Please reply by ${formatDay(rsvpBy)} so we can save your seat: ${link}`;
  }
  if (row.status === 'maybe') {
    return `Hi ${first}, you said maybe to ${fromHost ? 'my' : `${EVENT.host}’s`} birthday dinner. Can you let us know for sure by ${formatDay(rsvpBy)} so we can save your seat? ${link}`;
  }
  return fromHost
    ? `Hi ${first}, I’m turning 40 and I’d love for you to join me for a birthday dinner on Saturday, February 27 at 5 PM. The details and RSVP are here: ${link}`
    : `Hi ${first}, ${EVENT.host} is turning 40 and we’d love for you to join us for a birthday dinner on Saturday, February 27 at 5 PM. The details and RSVP are here: ${link}`;
}

export const dialNumber = (phone: string) => (phone.startsWith('+') ? phone : `+1${phone}`);

// "?&body=" is the form both iPhone and Android accept.
export const smsLink = (phone: string, text: string) =>
  `sms:${dialNumber(phone)}?&body=${encodeURIComponent(text)}`;

/** Reads after a name and "is", such as "Ann is coming with Bo". */
export const says = (a: { attending: boolean; maybe?: boolean; guestName: string }) =>
  ({ yes: `coming${a.guestName ? ` with ${a.guestName}` : ' alone'}`, maybe: 'a maybe', no: 'not coming' })[answerOf(a)];

const STATUS_WORDS: Record<Row['status'], string> = {
  coming: 'Coming', maybe: 'Maybe', 'not-coming': 'Not coming', waiting: 'No reply yet', 'not-invited': 'Not invited yet',
};

export function toCsv(rows: Row[]): string {
  // A leading quote stops spreadsheets from running a guest's text as a formula.
  const cell = (v: string) => `"${(/^[=+\-@\t]/.test(v) ? `'${v}` : v).replaceAll('"', '""')}"`;
  const lines = rows.map((r) =>
    [r.name, formatPhone(r.phone), STATUS_WORDS[r.status], r.rsvp?.guestName ?? '', r.rsvp?.dietary ?? '', r.guest?.group ?? '', r.rsvp?.message ?? '']
      .map(cell).join(','),
  );
  return ['Name,Phone,Status,Bringing,Food needs,Group,Note', ...lines].join('\r\n');
}
