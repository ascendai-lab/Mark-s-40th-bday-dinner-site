import { beforeEach, expect, it, vi } from 'vitest';
import { update } from '../netlify/lib/store.ts';

/** A one-record store that answers like Netlify Blobs, with something happening before each save. */
let record: { data: number; etag: string } | null;
let beforeSave: (() => void)[];

vi.mock('@netlify/blobs', () => ({
  getStore: () => ({
    getWithMetadata: async () => record,
    setJSON: async (_key: string, data: number, only: { onlyIfMatch?: string; onlyIfNew?: boolean }) => {
      beforeSave.shift()?.();
      if (only.onlyIfMatch && !record) throw Object.assign(new Error('not found'), { status: 404 });
      if (only.onlyIfNew ? record : record!.etag !== only.onlyIfMatch) return { modified: false };
      record = { data, etag: `v${data}` };
      return { modified: true };
    },
  }),
}));

const addOne = () => update<number, number>('count', () => 0, (n) => ({ value: n + 1, result: n + 1 }));

beforeEach(() => {
  record = { data: 5, etag: 'v5' };
  beforeSave = [];
});

it('keeps an edit that someone else saved in between', async () => {
  beforeSave = [() => (record = { data: 9, etag: 'v9' })];
  expect(await addOne()).toBe(10);
});

it('starts again when the record was deleted in between', async () => {
  beforeSave = [() => (record = null)];
  expect(await addOne()).toBe(1);
});

it('passes on other failures', async () => {
  beforeSave = [() => { throw Object.assign(new Error('down'), { status: 500 }); }];
  await expect(addOne()).rejects.toThrow('down');
});
