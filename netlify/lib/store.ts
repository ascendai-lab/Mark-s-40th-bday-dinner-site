import { getStore, type Store } from '@netlify/blobs';
import { getContext } from '@netlify/functions';

/** Production data is kept apart from previews and local work. */
function store(): Store {
  let production = false;
  try {
    production = getContext().deploy?.context === 'production';
  } catch {
    // Outside a request there is no context, so stay on the scratch store.
  }
  return getStore({ name: production ? 'party' : 'party-preview', consistency: 'strong' });
}

export async function read<T>(key: string): Promise<T | null> {
  return (await store().get(key, { type: 'json' })) as T | null;
}

export async function remove(key: string): Promise<void> {
  await store().delete(key);
}

export async function write(key: string, value: unknown): Promise<void> {
  await store().setJSON(key, value);
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Read, change and save one record without losing anyone else's edit. If the record
 * changed or was deleted in between, the change is applied again to what is there now.
 */
export async function update<T, R>(
  key: string,
  empty: () => T,
  change: (current: T) => { value: T; result: R },
): Promise<R> {
  const s = store();
  for (let attempt = 0; attempt < 10; attempt++) {
    const found = await s.getWithMetadata(key, { type: 'json' });
    const { value, result } = change(found ? (found.data as T) : empty());
    const saved = await s
      .setJSON(key, value, found?.etag ? { onlyIfMatch: found.etag } : { onlyIfNew: true })
      .catch((err: { status?: number }) => {
        // The record was deleted in between, which the store answers with "not found".
        if (found && err.status === 404) return { modified: false };
        throw err;
      });
    if (saved.modified) return result;
    await wait(40 * (attempt + 1) + Math.random() * 80);
  }
  throw new Error(`Could not save ${key}: too many edits at once`);
}

export async function readBinary(key: string) {
  return store().getWithMetadata(key, { type: 'arrayBuffer' });
}

export async function writeBinary(key: string, data: ArrayBuffer): Promise<void> {
  await store().set(key, data);
}
