import type { Config } from '@netlify/functions';
import { z } from 'zod';
import {
  COLLECTIONS, currentSettings, HostRsvp, ID,
  type CollectionName, type Guest, type PlanState, type Rsvp, type Settings, type Task,
} from '../../shared/schema.ts';
import { STARTER } from '../../shared/starter.ts';
import { requireUser } from '../lib/auth.ts';
import { body, handle, HttpError, json } from '../lib/http.ts';
import { confirmInvited, decide, MAX_REPLIES, type Decision } from '../lib/replies.ts';
import { read, remove, update, write, writeBinary } from '../lib/store.ts';

type Records = Record<string, { id: string }>;
const NAMES = Object.keys(COLLECTIONS) as CollectionName[];
const MAX_RECORDS = 600;
const MAX_PHOTO = 4_000_000;

const byId = (items: { id: string }[]): Records => Object.fromEntries(items.map((i) => [i.id, i]));
const seed = (name: CollectionName): Records =>
  name in STARTER ? byId(STARTER[name as keyof typeof STARTER]) : {};

async function state(req: Request): Promise<Response> {
  const me = await requireUser(req);
  const [rsvps, photo, ...found] = await Promise.all([
    read<Rsvp[]>('rsvps'),
    read('photo-info'),
    ...NAMES.map((n) => read<Records>(`plan/${n}`)),
  ]);
  const records = Object.fromEntries(
    NAMES.map((n, i) => [n, Object.values(found[i] ?? seed(n))]),
  ) as unknown as Omit<PlanState, 'me' | 'rsvps' | 'settings' | 'hasPhoto'> & { settings: Settings[] };
  const plan: PlanState = {
    ...records,
    me,
    tasks: records.tasks.map(withoutHallPage),
    rsvps: (rsvps ?? []).map(withoutSecrets),
    settings: currentSettings(records.settings[0]),
    hasPhoto: photo !== null,
  };
  return json(plan);
}

/** Plans saved while there was a 3D hall still send people to its page. */
const withoutHallPage = (t: Task): Task =>
  ({ ...t, notes: t.notes.replace(' Then update the room size on the Hall page.', '') });

function withoutSecrets({ editHash: _e, proposed, ...rest }: Rsvp) {
  return proposed ? { ...rest, proposed: { ...proposed, editHash: '' } } : rest;
}

const Change = z.object({
  save: z.array(z.looseObject({ id: z.string() })).max(100).default([]),
  remove: z.array(ID).max(100).default([]),
});

async function edit(req: Request, name: CollectionName): Promise<Response> {
  const change = await body(req, Change);
  const items = change.save.map((item) => {
    const parsed = COLLECTIONS[name].safeParse(item);
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? 'Check that entry.');
    return parsed.data;
  });

  await update<Records, null>(`plan/${name}`, () => seed(name), (current) => {
    const next = { ...current };
    for (const id of change.remove) delete next[id];
    for (const item of items) next[item.id] = item;
    if (Object.keys(next).length > MAX_RECORDS) throw new HttpError(400, 'That list is full.');
    if (name === 'guests') rejectSharedPhones(Object.values(next) as Guest[]);
    return { value: next, result: null };
  });

  if (name === 'guests') {
    const phones = (items as Guest[]).map((g) => g.phone).filter(Boolean);
    if (phones.length) {
      const at = new Date().toISOString();
      await update<Rsvp[], null>('rsvps', () => [], (all) => ({
        value: phones.reduce((list, p) => confirmInvited(list, p, at), all),
        result: null,
      }));
    }
  }
  return json({ ok: true });
}

function rejectSharedPhones(guests: Guest[]): void {
  const seen = new Map<string, string>();
  for (const g of guests) {
    if (!g.phone) continue;
    const other = seen.get(g.phone);
    if (other) throw new HttpError(409, `${other} already has that phone number.`);
    seen.set(g.phone, g.name);
  }
}

const Decide = z.object({
  id: ID,
  decision: z.enum(['confirm', 'decline', 'wait', 'accept-change', 'dismiss-change', 'delete']),
});

async function replies(req: Request): Promise<Response> {
  const at = new Date().toISOString();

  if (req.method === 'PUT') {
    const input = await body(req, HostRsvp);
    await update<Rsvp[], null>('rsvps', () => [], (all) => {
      if (input.phone && all.some((r) => r.phone === input.phone && r.id !== input.id)) {
        throw new HttpError(409, 'There is already a reply for that phone number.');
      }
      const old = all.find((r) => r.id === input.id);
      if (!old && all.length >= MAX_REPLIES) throw new HttpError(400, 'That list is full.');
      const next: Rsvp = {
        ...(old ?? { createdAt: at, status: 'confirmed' as const }),
        ...input,
        updatedAt: at,
      };
      return { value: old ? all.map((r) => (r === old ? next : r)) : [...all, next], result: null };
    });
    return json({ ok: true });
  }

  const { id, decision } = await body(req, Decide);
  await update<Rsvp[], null>('rsvps', () => [], (all) => ({
    value:
      decision === 'delete'
        ? all.filter((r) => r.id !== id)
        : all.map((r) => (r.id === id ? decide(r, decision as Decision, at) : r)),
    result: null,
  }));
  return json({ ok: true });
}

async function photo(req: Request): Promise<Response> {
  if (req.method === 'DELETE') {
    await Promise.all([remove('photo'), remove('photo-info')]);
    return json({ ok: true });
  }
  if (Number(req.headers.get('content-length') ?? 0) > MAX_PHOTO) {
    throw new HttpError(413, 'That photo is too large.');
  }
  const data = await req.arrayBuffer();
  const head = new Uint8Array(data.slice(0, 3));
  if (data.byteLength > MAX_PHOTO) throw new HttpError(413, 'That photo is too large.');
  if (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) {
    throw new HttpError(415, 'Please choose a photo.');
  }
  await writeBinary('photo', data);
  await write('photo-info', { at: new Date().toISOString() });
  return json({ ok: true });
}

export default handle(async (req) => {
  const route = new URL(req.url).pathname.replace(/^\/api\/plan\/?/, '');
  if (req.method === 'GET' && route === '') return state(req);
  await requireUser(req);
  if (route === 'rsvps' && (req.method === 'PUT' || req.method === 'POST')) return replies(req);
  if (route === 'photo' && (req.method === 'PUT' || req.method === 'DELETE')) return photo(req);
  if (req.method === 'POST' && (NAMES as string[]).includes(route)) {
    return edit(req, route as CollectionName);
  }
  throw new HttpError(404, 'Not found.');
});

export const config: Config = { path: ['/api/plan', '/api/plan/*'] };
