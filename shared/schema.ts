import { z } from 'zod';
import { answerOf } from './answer.ts';
import { EVENT } from './event.ts';
import { normalizePhone } from './phone.ts';

// Zod's faster mode builds functions from strings, which the security headers refuse.
z.config({ jitless: true });

const text = (max: number) => z.string().trim().max(max).default('');
const phone = z
  .string()
  .max(40)
  .transform((v, ctx) => {
    const n = normalizePhone(v);
    if (n) return n;
    ctx.addIssue({ code: 'custom', message: 'That phone number does not look complete.' });
    return z.NEVER;
  });

const phoneOrNone = z.union([z.literal(''), phone], { error: 'That phone number does not look complete.' }).default('');

export const ID = z.string().regex(/^[a-zA-Z0-9_-]{4,40}$/);
const day = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).default('');
const money = z.number().min(0).max(1_000_000).default(0);

/** What a guest sends from the invitation. One guest only, by design: there is a single field. */
export const RsvpInput = z.object({
  phone,
  name: z.string().trim().min(2, 'Please enter your first and last name.').max(80),
  attending: z.boolean(),
  maybe: z.boolean().default(false),
  guestName: text(80),
  dietary: text(300),
  message: text(500),
  /** Proof that this browser sent the earlier reply for this number. */
  editToken: z.string().max(100).default(''),
  /** Hidden from people. Anything here means a bot filled in the form. */
  website: z.string().max(200).default(''),
});
export type RsvpInput = z.infer<typeof RsvpInput>;

export const Answer = z.object({
  name: z.string(),
  attending: z.boolean(),
  maybe: z.boolean().optional(),
  guestName: z.string(),
  dietary: z.string(),
  message: z.string(),
});
export type Answer = z.infer<typeof Answer>;

export interface Rsvp extends Answer {
  id: string;
  phone: string;
  status: 'confirmed' | 'pending' | 'declined';
  /** A later reply for the same number from a different device, held for review. */
  proposed?: Answer & { editHash: string; at: string };
  editHash?: string;
  createdAt: string;
  updatedAt: string;
}

export const Guest = z.object({
  id: ID,
  name: z.string().trim().min(1, 'Add a name.').max(80),
  phone: phoneOrNone,
  group: text(40),
  notes: text(500),
  invitedAt: text(40),
});
export type Guest = z.infer<typeof Guest>;

/** An RSVP entered or edited by the hosts, for people who call instead. */
export const HostRsvp = z.object({
  id: ID,
  phone: phoneOrNone,
  name: z.string().trim().min(1, 'Add a name.').max(80),
  attending: z.boolean(),
  maybe: z.boolean().default(false),
  guestName: text(80),
  dietary: text(300),
  message: text(500),
});

export const Task = z.object({
  id: ID,
  title: z.string().trim().min(1, 'Add a title.').max(160),
  due: day,
  owner: text(40),
  done: z.boolean().default(false),
  notes: text(500),
});
export type Task = z.infer<typeof Task>;

export const SHOPPING_KINDS = ['Food', 'Drinks', 'Decor', 'Tableware', 'Rentals', 'Other'] as const;
export const ShoppingItem = z.object({
  id: ID,
  name: z.string().trim().min(1, 'Add a name.').max(120),
  kind: z.enum(SHOPPING_KINDS).default('Other'),
  /** When set, the quantity follows the headcount. */
  perGuest: z.number().min(0).max(100).default(0),
  quantity: z.number().min(0).max(100_000).default(0),
  unit: text(30),
  estimate: money,
  actual: money,
  bought: z.boolean().default(false),
  notes: text(300),
});
export type ShoppingItem = z.infer<typeof ShoppingItem>;

export const COURSES = ['To start', 'Mains', 'Sides', 'Dessert', 'Drinks'] as const;
export const MenuItem = z.object({
  id: ID,
  name: z.string().trim().min(1, 'Add a dish.').max(120),
  course: z.enum(COURSES).default('Mains'),
  perGuest: z.number().min(0).max(20).default(1),
  source: text(80),
  decided: z.boolean().default(false),
  notes: text(300),
});
export type MenuItem = z.infer<typeof MenuItem>;

export const TimelineItem = z.object({
  id: ID,
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Pick a time.'),
  title: z.string().trim().min(1, 'Add a title.').max(160),
  owner: text(40),
});
export type TimelineItem = z.infer<typeof TimelineItem>;

export const PIECE_KINDS = [
  'round', 'banquet', 'head', 'buffet', 'cake', 'gifts',
  'podium', 'backdrop', 'plant', 'door', 'kitchen',
] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];

const feet = z.number().min(-150).max(150).default(0);
/**
 * A table. The planner once drew the room in 3D, so saved plans also hold other furniture and
 * where everything stood. Nothing shows that any more, but it is kept rather than thrown away.
 */
export const Piece = z.object({
  id: ID,
  kind: z.enum(PIECE_KINDS),
  label: text(40),
  seats: z.number().int().min(0).max(24).default(0),
  x: feet,
  z: feet,
  turn: z.number().min(-360).max(360).default(0),
});
export type Piece = z.infer<typeof Piece>;

/** id is the person: "<rsvp id>-0" for the invited guest, "<rsvp id>-1" for who they bring. */
export const Seat = z.object({ id: ID, pieceId: ID, seat: z.number().int().min(0).max(23) });
export type Seat = z.infer<typeof Seat>;

const color = z.string().regex(/^#[0-9a-f]{6}$/i);
export const Settings = z.object({
  id: z.literal('main'),
  rsvpBy: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default(EVENT.rsvpBy),
  headcount: z.number().int().min(1).max(500).default(70),
  budget: money.default(1000),
  /** The most people the hall allows. */
  capacity: z.number().int().min(1).max(1000).default(99),
  /** False in plans saved before the hall gave its number, when `capacity` was only a guess. */
  capacityConfirmed: z.boolean().default(true),
  // From the 3D room. Not shown any more, but kept so a save does not erase them.
  hallWidth: z.number().min(15).max(200).default(40),
  hallLength: z.number().min(15).max(250).default(60),
  hallHeight: z.number().min(7).max(40).default(11),
  hallMeasured: z.boolean().default(false),
  linen: color.default('#f4f1e8'),
  accent: color.default('#1d4a39'),
  walls: color.default('#dcdcd2'),
  centerpiece: z.enum(['candles', 'flowers', 'none']).default('candles'),
  stringLights: z.boolean().default(true),
  chairCovers: z.boolean().default(false),
});
export type Settings = z.infer<typeof Settings>;
export const DEFAULT_SETTINGS: Settings = Settings.parse({ id: 'main' });

/** Saved settings on top of the defaults, with the hall's real limit in place of an old guess. */
export function currentSettings(saved?: Partial<Settings>): Settings {
  const { capacity, capacityConfirmed } = DEFAULT_SETTINGS;
  const settings = { ...DEFAULT_SETTINGS, ...saved };
  return settings.capacityConfirmed ? settings : { ...settings, capacity, capacityConfirmed };
}

/** Everything the planner can edit directly, and the shape each record must have. */
export const COLLECTIONS = {
  guests: Guest,
  tasks: Task,
  shopping: ShoppingItem,
  menu: MenuItem,
  timeline: TimelineItem,
  pieces: Piece,
  seats: Seat,
  settings: Settings,
} as const;
export type CollectionName = keyof typeof COLLECTIONS;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: 'owner' | 'planner';
}

export interface PlanState {
  me: PublicUser;
  rsvps: Rsvp[];
  guests: Guest[];
  tasks: Task[];
  shopping: ShoppingItem[];
  menu: MenuItem[];
  timeline: TimelineItem[];
  pieces: Piece[];
  seats: Seat[];
  settings: Settings;
  hasPhoto: boolean;
}

export interface Person {
  id: string;
  name: string;
  rsvpId: string;
  dietary: string;
}

/** Everyone confirmed as coming, one entry per body in a chair. */
export function peopleComing(rsvps: Rsvp[]): Person[] {
  return rsvps
    .filter((r) => r.status === 'confirmed' && r.attending)
    .flatMap((r) => {
      const main = { id: `${r.id}-0`, name: r.name, rsvpId: r.id, dietary: r.dietary };
      return r.guestName
        ? [main, { id: `${r.id}-1`, name: r.guestName, rsvpId: r.id, dietary: '' }]
        : [main];
    });
}

export interface Headcount {
  coming: number;
  maybe: number;
  notComing: number;
  toReview: number;
}

export function countReplies(rsvps: Rsvp[]): Headcount {
  return {
    coming: peopleComing(rsvps).length,
    maybe: rsvps.filter((r) => r.status === 'confirmed' && answerOf(r) === 'maybe').length,
    notComing: rsvps.filter((r) => r.status === 'confirmed' && answerOf(r) === 'no').length,
    toReview: rsvps.filter((r) => r.status === 'pending' || r.proposed).length,
  };
}
