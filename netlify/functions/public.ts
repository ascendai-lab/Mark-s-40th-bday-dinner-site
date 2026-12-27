import type { Config } from '@netlify/functions';
import { repliesOpen } from '../../shared/event.ts';
import { DEFAULT_SETTINGS, type Settings } from '../../shared/schema.ts';
import { handle, json } from '../lib/http.ts';
import { read, readBinary } from '../lib/store.ts';

export default handle(async (req) => {
  if (new URL(req.url).pathname === '/api/photo') {
    const photo = await readBinary('photo');
    if (!photo) return new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } });
    return new Response(photo.data, {
      headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=300' },
    });
  }
  const settings = (await read<Record<string, Settings>>('plan/settings'))?.main ?? DEFAULT_SETTINGS;
  return json({
    rsvpBy: settings.rsvpBy,
    open: repliesOpen(settings.rsvpBy, new Date()),
    hasPhoto: (await read('photo-info')) !== null,
  });
});

export const config: Config = { path: ['/api/event', '/api/photo'], method: 'GET' };
