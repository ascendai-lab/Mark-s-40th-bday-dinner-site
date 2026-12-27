import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EVENT, GOOGLE_CALENDAR_URL, repliesOpen, timeLeft } from '../shared/event.ts';
import { COLLECTIONS, currentSettings, DEFAULT_SETTINGS, type Person, type Piece } from '../shared/schema.ts';
import { openChairs, seatEveryone, validSeats } from '../shared/seating.ts';
import { STARTER } from '../shared/starter.ts';
import { merge } from '../src/planner/api.ts';
import { guestRows, parseGuests, smsLink, toCsv } from '../src/planner/guestList.ts';
import { amountNeeded, spending } from '../src/planner/money.ts';

const table = (id: string, seats = 8, kind: Piece['kind'] = 'round'): Piece =>
  ({ id, kind, label: id, x: 0, z: 0, turn: 0, seats });
const party = (id: string, size: number): Person[] =>
  Array.from({ length: size }, (_, i) => ({ id: `${id}-${i}`, name: `${id} ${i}`, rsvpId: id, dietary: '' }));

describe('the event', () => {
  it('takes replies until midnight in New Jersey', () => {
    expect(repliesOpen('2027-01-27', new Date('2027-01-28T04:59:00Z'))).toBe(true);
    expect(repliesOpen('2027-01-27', new Date('2027-01-28T05:01:00Z'))).toBe(false);
  });
  it('is the same in the calendar file and the Google Calendar link', () => {
    const file = readFileSync('public/dinner.ics', 'utf8');
    const [start, end] = new URL(GOOGLE_CALENDAR_URL).searchParams.get('dates')!.split('/');
    expect(start).toBe('20270227T220000Z');
    expect(file).toContain(`DTSTART:${start}`);
    expect(file).toContain(`DTEND:${end}`);
  });
  it('counts down to the second it starts', () => {
    const start = Date.parse(EVENT.startsAt);
    expect(timeLeft(start - ((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000)).toEqual({ days: 2, hours: 3, minutes: 4, seconds: 5 });
    expect(timeLeft(start - 1)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 1 });
    expect(timeLeft(start)).toBeNull();
  });
  it('falls on a Saturday', () => expect(new Date(EVENT.startsAt).getUTCDay()).toBe(6));
});

describe('the starting plan', () => {
  it('starts at the $1,000 budget, split the way the host asked', () => {
    const budget = COLLECTIONS.settings.parse({ id: 'main' }).budget;
    const of = (...kinds: string[]) => spending(STARTER.shopping.filter((i) => kinds.includes(i.kind))).expected;
    expect(budget).toBe(1000);
    expect(spending(STARTER.shopping).expected).toBe(budget);
    expect(of('Rentals')).toBe(200);
    expect(of('Food', 'Drinks')).toBe(300);
  });
  it('passes its own rules', () => {
    for (const [name, items] of Object.entries(STARTER)) {
      for (const item of items) COLLECTIONS[name as keyof typeof STARTER].parse(item);
      expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    }
  });
});

describe('the hall limit', () => {
  it('is 99, also in plans saved when it was only a guess', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ capacity: 99, capacityConfirmed: true });
    const old = { ...DEFAULT_SETTINGS, capacity: 150, capacityConfirmed: false, headcount: 55, budget: 900 };
    expect(currentSettings(old)).toMatchObject({ capacity: 99, headcount: 55, budget: 900 });
  });
  it('can still be changed by the hosts', () =>
    expect(currentSettings({ ...DEFAULT_SETTINGS, capacity: 90 }).capacity).toBe(90));
});

describe('seating', () => {
  const pieces = [table('Table 10', 3), table('Table 2', 3), table('Head', 8, 'head')];
  const people = [...party('solo', 1), ...party('ann', 2), ...party('bob', 2)];

  it('seats everyone once, keeps couples together and leaves the head table alone', () => {
    const seats = seatEveryone([], pieces, people);
    expect(seats).toHaveLength(5);
    expect(validSeats(seats, pieces, people)).toHaveLength(5);
    for (const id of ['ann', 'bob']) {
      expect(new Set(seats.filter((s) => s.id.startsWith(id)).map((s) => s.pieceId)).size).toBe(1);
    }
    expect(seats.some((s) => s.pieceId === 'Head')).toBe(false);
  });
  it('puts someone next to a partner who is already seated', () => {
    const seats = seatEveryone([{ id: 'ann-0', pieceId: 'Table 10', seat: 0 }], pieces, party('ann', 2));
    expect(seats).toEqual([{ id: 'ann-1', pieceId: 'Table 10', seat: 1 }]);
  });
  it('knows which chairs are open', () =>
    expect(openChairs(table('Table 2', 3), [{ id: 'ann-0', pieceId: 'Table 2', seat: 1 }, { id: 'bob-0', pieceId: 'Table 10', seat: 0 }])).toEqual([0, 2]));
  it('stops when the chairs run out', () => expect(seatEveryone([], pieces, party('crowd', 20))).toHaveLength(6));
  it('ignores seats for people who cancelled, missing chairs and double bookings', () =>
    expect(validSeats([
      { id: 'ann-0', pieceId: 'Table 2', seat: 0 }, { id: 'ann-1', pieceId: 'Table 2', seat: 0 },
      { id: 'gone-0', pieceId: 'Table 2', seat: 1 }, { id: 'bob-0', pieceId: 'Table 2', seat: 7 },
    ], pieces, people)).toHaveLength(1));
});

describe('guest list', () => {
  it('reads pasted lists in any common shape', () =>
    expect(parseGuests('Jordan Rivera, 856-555-0143\n\nSam Taylor (609) 555 0178\n+1 856 555 0111\tPastor Lee\nCousin 1 (609) 555-0110\nDee, 1 856 555 0112\nNo Number')).toEqual([
      { name: 'Jordan Rivera', phone: '8565550143' }, { name: 'Sam Taylor', phone: '6095550178' },
      { name: 'Pastor Lee', phone: '8565550111' }, { name: 'Cousin 1', phone: '6095550110' }, { name: 'Dee', phone: '8565550112' }, { name: 'No Number', phone: '' },
    ]));
  it('does not count a waiting reply as coming', () => {
    const guest = { id: 'g1', name: 'Ann', phone: '8565550101', group: '', notes: '', invitedAt: 'x' };
    const rsvp = { id: 'r1', phone: '8565550101', name: 'Ann', attending: true, guestName: '', dietary: '', message: '', status: 'pending' as const, createdAt: '', updatedAt: '' };
    expect(guestRows({ guests: [guest], rsvps: [rsvp] })).toMatchObject([{ status: 'waiting' }]);
    expect(guestRows({ guests: [guest], rsvps: [{ ...rsvp, status: 'confirmed' }] })).toMatchObject([{ status: 'coming' }]);
  });
  it('keeps formulas out of the spreadsheet', () =>
    expect(toCsv([{ id: '1', name: '=HYPERLINK("x")', phone: '', status: 'waiting' }])).toContain(`"'=HYPERLINK(""x"")"`));
  it('opens a text message', () => expect(smsLink('8565550101', 'Hi & bye')).toBe('sms:+18565550101?&body=Hi%20%26%20bye'));
});

describe('saving a form', () => {
  it('keeps what someone else changed while it was open', () =>
    expect(merge({ title: 'Cake', owner: '', done: false }, { title: 'Big cake', owner: '', done: false }, { title: 'Cake', owner: 'Dana', done: true }))
      .toEqual({ title: 'Big cake', owner: 'Dana', done: true }));
});

describe('amounts', () => {
  it('follows the headcount without rounding slips', () => {
    expect(amountNeeded({ perGuest: 0.6, quantity: 0 }, 60)).toBe(36);
    expect(amountNeeded({ perGuest: 1.1, quantity: 0 }, 61)).toBe(68);
    expect(amountNeeded({ perGuest: 0, quantity: 12 }, 60)).toBe(12);
  });
  it('uses the real price once there is one', () => {
    const item = { ...STARTER.shopping[0]!, estimate: 100 };
    expect(spending([item, { ...item, actual: 80, bought: true }])).toEqual({ spent: 80, expected: 180 });
  });
});
