import { useCallback, useEffect, useRef, useState } from 'react';
import type { CollectionName, PlanState } from '../../shared/schema.ts';

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function call<T = unknown>(path: string, method = 'GET', data?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      ...(data === undefined
        ? {}
        : data instanceof Blob
          ? { body: data, headers: { 'content-type': data.type } }
          : { body: JSON.stringify(data), headers: { 'content-type': 'application/json' } }),
    });
  } catch {
    throw new ApiError(0, 'You seem to be offline. That change was not saved.');
  }
  const reply = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(res.status, reply.error ?? 'That did not work. Please try again.');
  return reply;
}

type Listed = Exclude<CollectionName, 'settings'>;
export type RecordOf<N extends Listed> = PlanState[N][number];

export interface Plan {
  state: PlanState;
  save<N extends Listed>(name: N, items: RecordOf<N>[], removeIds?: string[]): Promise<boolean>;
  remove(name: Listed, ids: string[]): Promise<boolean>;
  saveSettings(change: Partial<PlanState['settings']>): Promise<boolean>;
  /** Run a request, then reload. Resolves to false and shows the reason if it fails. */
  act(request: () => Promise<unknown>): Promise<boolean>;
}

const REFRESH_MS = 20_000;

export function usePlan() {
  const [state, setState] = useState<PlanState | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'signed-out' | 'broken'>('loading');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(0);
  /** Counts edits, so a reload that started before an edit cannot undo it on screen. */
  const edits = useRef(0);
  const inFlight = useRef(0);

  const refresh = useCallback(async () => {
    const before = edits.current;
    try {
      const next = await call<PlanState>('plan');
      if (edits.current === before && inFlight.current === 0) setState(next);
      setStatus('ready');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setState(null);
        setStatus('signed-out');
      } else {
        setStatus((s) => (s === 'loading' ? 'broken' : s));
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
    const tick = () => document.visibilityState === 'visible' && void refresh();
    const timer = setInterval(tick, REFRESH_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [refresh]);

  const send = useCallback(
    async (request: () => Promise<unknown>, reload: boolean) => {
      edits.current++;
      inFlight.current++;
      setSaving(inFlight.current);
      let ok = true;
      try {
        await request();
        setError('');
      } catch (err) {
        ok = false;
        setError(err instanceof Error ? err.message : 'That did not save.');
      }
      inFlight.current--;
      setSaving(inFlight.current);
      if (reload || !ok) await refresh();
      return ok;
    },
    [refresh],
  );

  const plan: Plan | null = state && {
    state,
    save(name, items, removeIds = []) {
      setState((s) => {
        if (!s) return s;
        const list = s[name] as { id: string }[];
        const incoming = new Map(items.map((i) => [i.id, i as { id: string }]));
        const gone = new Set(removeIds);
        const kept = list.filter((i) => !gone.has(i.id)).map((i) => incoming.get(i.id) ?? i);
        const known = new Set(list.map((i) => i.id));
        return { ...s, [name]: [...kept, ...items.filter((i) => !known.has(i.id))] };
      });
      return send(() => call(`plan/${name}`, 'POST', { save: items, remove: removeIds }), name === 'guests');
    },
    remove(name, ids) {
      return this.save(name, [], ids);
    },
    saveSettings(change) {
      const settings = { ...state.settings, ...change };
      setState((s) => s && { ...s, settings });
      return send(() => call('plan/settings', 'POST', { save: [settings] }), false);
    },
    act: (request) => send(request, true),
  };

  return { plan, status, error, saving: saving > 0, refresh, clearError: () => setError('') };
}

export const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16);
