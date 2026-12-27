import type { Person, Piece, Seat } from './schema.ts';

export const isTable = (p: Piece) => p.kind === 'round' || p.kind === 'banquet' || p.kind === 'head';

export const tableName = (p: Piece) => p.label || (p.kind === 'head' ? 'Head table' : 'Table');

const byName = (a: Piece, b: Piece) => tableName(a).localeCompare(tableName(b), 'en', { numeric: true });

/** Every table, in the order people count them. */
export const tablesIn = (pieces: Piece[]) => pieces.filter(isTable).sort(byName);

/** Seats that still point at a real table, chair and person. The first claim on a chair wins. */
export function validSeats(seats: Seat[], pieces: Piece[], people: Person[]): Seat[] {
  const tables = new Map(pieces.filter(isTable).map((p) => [p.id, p]));
  const names = new Set(people.map((p) => p.id));
  const taken = new Set<string>();
  return seats.filter((s) => {
    const table = tables.get(s.pieceId);
    const chair = `${s.pieceId}:${s.seat}`;
    if (!table || s.seat >= table.seats || !names.has(s.id) || taken.has(chair)) return false;
    taken.add(chair);
    return true;
  });
}

/** The chairs nobody has at a table, lowest number first. Expects valid seats. */
export function openChairs(table: Piece, seats: Seat[]): number[] {
  const taken = new Set(seats.filter((s) => s.pieceId === table.id).map((s) => s.seat));
  return Array.from({ length: table.seats }, (_, i) => i).filter((i) => !taken.has(i));
}

/**
 * Give everyone without a seat a chair, keeping each couple at one table.
 * The head table is left for the hosts to fill.
 */
export function seatEveryone(seats: Seat[], pieces: Piece[], people: Person[]): Seat[] {
  const current = validSeats(seats, pieces, people);
  const seated = new Set(current.map((s) => s.id));
  const free = new Map(
    tablesIn(pieces).filter((p) => p.kind !== 'head').map((p) => [p.id, openChairs(p, current)]),
  );
  const parties = new Map<string, Person[]>();
  for (const p of people) {
    if (!seated.has(p.id)) parties.set(p.rsvpId, [...(parties.get(p.rsvpId) ?? []), p]);
  }

  const added: Seat[] = [];
  for (const party of [...parties.values()].sort((a, b) => b.length - a.length)) {
    const partner = current.find((s) => s.id.startsWith(`${party[0]!.rsvpId}-`));
    const fits = [...free].filter(([, open]) => open.length >= party.length);
    const table = fits.find(([id]) => id === partner?.pieceId) ?? fits[0];
    for (const person of party) {
      const open = table?.[1] ?? [...free.values()].find((o) => o.length > 0);
      const pieceId = table?.[0] ?? [...free].find(([, o]) => o === open)?.[0];
      if (!open || !pieceId) break;
      added.push({ id: person.id, pieceId, seat: open.shift()! });
    }
  }
  return added;
}
