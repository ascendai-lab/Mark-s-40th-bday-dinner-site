import type { Person, Piece, PieceKind, Rsvp, Seat } from './schema.ts';

/** How far a pulled-in chair and its sitter stick out past the table edge, in feet. */
const CHAIR = 1.6;
/** Room people need to walk between two occupied tables, in feet. */
export const AISLE = 2;

export const PIECE_INFO: Record<PieceKind, { name: string; seats: number; w: number; d: number }> = {
  round: { name: 'Round table (5 ft)', seats: 8, w: 5, d: 5 },
  banquet: { name: 'Long table (8 ft)', seats: 8, w: 8, d: 2.5 },
  head: { name: 'Head table', seats: 6, w: 12, d: 2.5 },
  buffet: { name: 'Buffet', seats: 0, w: 16, d: 2.5 },
  cake: { name: 'Cake table', seats: 0, w: 3, d: 3 },
  gifts: { name: 'Gift table', seats: 0, w: 6, d: 2.5 },
  podium: { name: 'Podium', seats: 0, w: 2, d: 1.6 },
  backdrop: { name: 'Photo backdrop', seats: 0, w: 12, d: 1 },
  plant: { name: 'Tall plant', seats: 0, w: 2, d: 2 },
  door: { name: 'Doors', seats: 0, w: 6, d: 0.4 },
  kitchen: { name: 'Kitchen window', seats: 0, w: 8, d: 0.4 },
};

export const isTable = (p: Piece) => p.kind === 'round' || p.kind === 'banquet' || p.kind === 'head';
const isRound = (p: Piece) => p.kind === 'round' || p.kind === 'cake' || p.kind === 'plant';

/** Table top size. Tables grow when they are given more seats than they normally hold. */
export function topSize(p: Piece): { w: number; d: number } {
  const { w, d } = PIECE_INFO[p.kind];
  if (p.kind === 'round') {
    const across = p.seats > 10 ? 6 + (p.seats - 10) * 0.6 : p.seats > 8 ? 6 : w;
    return { w: across, d: across };
  }
  if (p.kind === 'head') return { w: Math.max(6, p.seats * 2), d };
  if (p.kind === 'banquet') return { w: Math.max(6, Math.ceil(p.seats / 2) * 2), d };
  return { w, d };
}

export interface SeatSpot {
  x: number;
  z: number;
  /** Radians. The way the person faces, around the vertical axis. */
  turn: number;
}

/** Where each chair stands, in feet from the middle of its own table. */
export function seatSpots(p: Piece): SeatSpot[] {
  const { w, d } = topSize(p);
  if (p.kind === 'round') {
    const r = w / 2 + 0.55;
    return Array.from({ length: p.seats }, (_, i) => {
      const a = (i / p.seats) * Math.PI * 2;
      return { x: Math.sin(a) * r, z: Math.cos(a) * r, turn: a + Math.PI };
    });
  }
  const spread = (count: number, i: number) => ((i + 0.5) / count - 0.5) * w;
  const out = d / 2 + 0.55;
  if (p.kind === 'head') {
    return Array.from({ length: p.seats }, (_, i) => ({ x: spread(p.seats, i), z: -out, turn: 0 }));
  }
  const near = Math.ceil(p.seats / 2);
  return Array.from({ length: p.seats }, (_, i) =>
    i < near
      ? { x: spread(near, i), z: out, turn: Math.PI }
      : { x: spread(p.seats - near, i - near), z: -out, turn: 0 },
  );
}

type Point = [number, number];
interface Shape {
  points: Point[];
  round?: { x: number; z: number; r: number };
}

function footprint(p: Piece): Shape {
  const { w, d } = topSize(p);
  const front = isTable(p) && p.kind !== 'head' ? CHAIR : 0;
  const back = isTable(p) ? CHAIR : 0;
  if (isRound(p)) return { points: [], round: { x: p.x, z: p.z, r: w / 2 + front } };
  const a = (p.turn * Math.PI) / 180;
  const corner = (x: number, z: number): Point => [
    p.x + x * Math.cos(a) + z * Math.sin(a),
    p.z - x * Math.sin(a) + z * Math.cos(a),
  ];
  return {
    points: [
      corner(-w / 2, -d / 2 - back), corner(w / 2, -d / 2 - back),
      corner(w / 2, d / 2 + front), corner(-w / 2, d / 2 + front),
    ],
  };
}

function toSegment([px, pz]: Point, [ax, az]: Point, [bx, bz]: Point): number {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}

const edges = (s: Shape) => s.points.map((p, i): [Point, Point] => [p, s.points[(i + 1) % 4]!]);

function contains(s: Shape, [x, z]: Point): boolean {
  const sides = edges(s).map(([a, b]) => (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]));
  return sides.every((v) => v >= 0) || sides.every((v) => v <= 0);
}

function crosses([a, b]: [Point, Point], [c, d]: [Point, Point]): boolean {
  const side = (p: Point, q: Point, r: Point) =>
    Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/** Clear floor between two pieces including their chairs. Zero when they overlap. */
export function gapBetween(a: Piece, b: Piece): number {
  const s = footprint(a);
  const t = footprint(b);
  if (s.round && t.round) {
    return Math.max(0, Math.hypot(s.round.x - t.round.x, s.round.z - t.round.z) - s.round.r - t.round.r);
  }
  if (s.round || t.round) {
    const round = (s.round ?? t.round)!;
    const box = s.round ? t : s;
    const center: Point = [round.x, round.z];
    if (contains(box, center)) return 0;
    return Math.max(0, Math.min(...edges(box).map(([p, q]) => toSegment(center, p, q))) - round.r);
  }
  if (
    contains(s, t.points[0]!) || contains(t, s.points[0]!) ||
    edges(s).some((e) => edges(t).some((f) => crosses(e, f)))
  ) return 0;
  return Math.min(
    ...s.points.flatMap((p) => edges(t).map(([q, r]) => toSegment(p, q, r))),
    ...t.points.flatMap((p) => edges(s).map(([q, r]) => toSegment(p, q, r))),
  );
}

export interface Crowding {
  a: Piece;
  b: Piece;
  gap: number;
}

/** Pairs that touch, or tables too close together for people to get past. */
export function crowded(pieces: Piece[]): Crowding[] {
  return pieces.flatMap((a, i) =>
    pieces.slice(i + 1).flatMap((b) => {
      const gap = gapBetween(a, b);
      const tight = isTable(a) && isTable(b) ? gap < AISLE : gap <= 0;
      return tight ? [{ a, b, gap }] : [];
    }),
  );
}

export const pieceName = (p: Piece) => p.label || PIECE_INFO[p.kind].name;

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

/**
 * Give everyone without a seat a chair, keeping each couple at one table.
 * The head table is left for the hosts to fill.
 */
export function seatEveryone(seats: Seat[], pieces: Piece[], people: Person[]): Seat[] {
  const current = validSeats(seats, pieces, people);
  const seated = new Set(current.map((s) => s.id));
  const free = new Map(
    pieces
      .filter((p) => isTable(p) && p.kind !== 'head')
      .sort((a, b) => pieceName(a).localeCompare(pieceName(b), 'en', { numeric: true }))
      .map((p) => [
        p.id,
        Array.from({ length: p.seats }, (_, i) => i).filter(
          (i) => !current.some((s) => s.pieceId === p.id && s.seat === i),
        ),
      ]),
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

export interface Headcount {
  coming: number;
  notComing: number;
  toReview: number;
}

export function countReplies(rsvps: Rsvp[]): Headcount {
  const confirmed = rsvps.filter((r) => r.status === 'confirmed');
  return {
    coming: confirmed.filter((r) => r.attending).reduce((n, r) => n + (r.guestName ? 2 : 1), 0),
    notComing: confirmed.filter((r) => !r.attending).length,
    toReview: rsvps.filter((r) => r.status === 'pending' || r.proposed).length,
  };
}
