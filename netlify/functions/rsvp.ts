import type { Config } from '@netlify/functions';
import { repliesOpen } from '../../shared/event.ts';
import { DEFAULT_SETTINGS, RsvpInput, type Guest, type Rsvp, type Settings } from '../../shared/schema.ts';
import { digest, newId, newToken } from '../lib/auth.ts';
import { body, handle, HttpError, json } from '../lib/http.ts';
import { applyReply } from '../lib/replies.ts';
import { read, update } from '../lib/store.ts';

export default handle(async (req) => {
  const input = await body(req, RsvpInput);
  const editToken = newToken();
  // Bots get the same answer as people, and nothing is saved.
  if (input.website) return json({ ok: true, editToken });

  const settings = (await read<Record<string, Settings>>('plan/settings'))?.main ?? DEFAULT_SETTINGS;
  if (!repliesOpen(settings.rsvpBy, new Date())) {
    throw new HttpError(403, 'Replies have closed. Please text Mark directly.');
  }

  const guests = Object.values((await read<Record<string, Guest>>('plan/guests')) ?? {});
  const stamp = { id: newId(), editHash: digest(editToken), at: new Date().toISOString() };
  const provided = input.editToken ? digest(input.editToken) : '';

  const saved = await update<Rsvp[], boolean>('rsvps', () => [], (current) => {
    const next = applyReply(current, guests, input, provided, stamp);
    return next === 'full' ? { value: current, result: false } : { value: next, result: true };
  });
  if (!saved) throw new HttpError(503, 'Replies are paused right now. Please text Mark directly.');

  // The answer never says whether the number was on the guest list.
  return json({ ok: true, editToken });
});

export const config: Config = {
  path: '/api/rsvp',
  method: 'POST',
  rateLimit: { windowSize: 60, windowLimit: 12, aggregateBy: ['ip', 'domain'] },
};
