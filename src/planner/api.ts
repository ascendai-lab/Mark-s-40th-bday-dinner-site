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

/** What a form changed, laid over the record as it is now, since someone else may have edited it meanwhile. */
export function merge<T extends object>(opened: T | null | undefined, edited: T, now: T | undefined): T {
  if (!opened || !now) return edited;
  const changed = Object.entries(edited).filter(([key, value]) => value !== opened[key as keyof T]);
  return { ...now, ...Object.fromEntries(changed) };
}

type Listed = Exclude<CollectionName, 'settings'>;
export type RecordOf<N extends Listed> = PlanState[N][number];

/** What went wrong, which is also shown at the bottom of the screen, or null if it was saved. */
export type Outcome = Promise<Error | null>;

export interface Plan {
  state: PlanState;
  save<N extends Listed>(name: N, items: RecordOf<N>[], removeIds?: string[]): Outcome;
  /** Save a form, given the record as it was when the form opened. */
  edit<N extends Listed>(name: N, opened: RecordOf<N> | null, edited: RecordOf<N>): Outcome;
  remove(name: Listed, ids: string[]): Outcome;
  saveSettings(change: Partial<PlanState['settings']>): Outcome;
  /** Run a request, then reload. */
  act(request: () => Promise<unknown>): Outcome;
  /** Show a short message at the bottom of the screen, with a way back if there is one. */
  tell(text: string, undo?: () => void): void;
}

export interface Notice {
  text: string;
  undo?: () => void;
  /** Something failed. It stays until the host closes it. */
  bad?: boolean;
}

const REFRESH_MS = 20_000;

export function usePlan() {
  const [state, setState] = useState<PlanState | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'signed-out' | 'broken'>('loading');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [saving, setSaving] = useState(0);
  /** Counts edits, so a reload that started before an edit cannot undo it on screen. */
  const edits = useRef(0);
  const inFlight = useRef(0);
  /** The plan as the server has it, without edits that are still on their way. */
  const saved = useRef<PlanState | null>(null);

  const refresh = useCallback(async () => {
    const before = edits.current;
    try {
      const next = await call<PlanState>('plan');
      if (edits.current === before && inFlight.current === 0) setState((saved.current = next));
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
    async (request: () => Promise<unknown>, reload: boolean, change = (s: PlanState) => s): Outcome => {
      edits.current++;
      inFlight.current++;
      setSaving(inFlight.current);
      setState((s) => s && change(s));
      let failed: Error | null = null;
      try {
        await request();
        saved.current = saved.current && change(saved.current);
        setNotice((n) => (n?.bad ? null : n));
      } catch (err) {
        failed = err as Error;
        setNotice({ text: failed.message, bad: true });
      }
      inFlight.current--;
      setSaving(inFlight.current);
      // Takes back what did not save, even with no connection to reload over.
      if (inFlight.current === 0) setState(saved.current);
      if (reload || failed) await refresh();
      return failed;
    },
    [refresh],
  );

  const plan: Plan | null = state && {
    state,
    save(name, items, removeIds = []) {
      const change = (s: PlanState): PlanState => {
        const list = s[name] as { id: string }[];
        const incoming = new Map(items.map((i) => [i.id, i as { id: string }]));
        const gone = new Set(removeIds);
        const kept = list.filter((i) => !gone.has(i.id)).map((i) => incoming.get(i.id) ?? i);
        const known = new Set(list.map((i) => i.id));
        return { ...s, [name]: [...kept, ...items.filter((i) => !known.has(i.id))] };
      };
      return send(async () => {
        // The server takes 100 at a time.
        for (let i = 0; i < Math.max(items.length, removeIds.length); i += 100) {
          await call(`plan/${name}`, 'POST', { save: items.slice(i, i + 100), remove: removeIds.slice(i, i + 100) });
        }
      }, name === 'guests', change);
    },
    edit(name, opened, edited) {
      const now = (state[name] as (typeof edited)[]).find((r) => r.id === edited.id);
      return this.save(name, [merge(opened, edited, now)]);
    },
    remove(name, ids) {
      return this.save(name, [], ids);
    },
    saveSettings(change) {
      const settings = { ...state.settings, ...change };
      return send(() => call('plan/settings', 'POST', { save: [settings] }), false, (s) => ({ ...s, settings }));
    },
    act: (request) => send(request, true),
    tell: (text, undo) => setNotice({ text, undo }),
  };

  return { plan, status, notice, saving: saving > 0, refresh, dismiss: () => setNotice(null) };
}

export const newId = () => crypto.randomUUID().replaceAll('-', '').slice(0, 16);
