// SPDX-License-Identifier: GPL-3.0-only

import type { NamespacedStore } from '@laleo/protocol';
import type { UseStore } from 'idb-keyval';
import { createStore, del, entries, get, setMany } from 'idb-keyval';

import { BRAND } from '../../brand/brand.config';

const WRITE_DELAY_MS = 500;
const RUNTIME_PREFIX = 'runtime:';
const ADAPTER_PREFIX = 'adapter:';

// The runtime's own tables load once at start and are read synchronously afterwards; writes are batched. The
// adapter gets an async key-value namespace in the same database.
export type RuntimeStorage = {
  read<T>(key: string): T | undefined;
  write(key: string, value: unknown): void;
  adapterStore: NamespacedStore;
};

export async function openRuntimeStorage(accountSlot?: number): Promise<RuntimeStorage> {
  const store = createStore(`${BRAND.storagePrefix}-runtime${accountSlot ? `-${accountSlot}` : ''}`, 'kv');
  const values = new Map<string, unknown>();
  const pending = new Map<string, unknown>();
  let writeTimeout: ReturnType<typeof setTimeout> | undefined;

  try {
    (await entries<string, unknown>(store)).forEach(([key, value]) => {
      if (key.startsWith(RUNTIME_PREFIX)) values.set(key.slice(RUNTIME_PREFIX.length), value);
    });
  } catch {
    // Without IndexedDB (private modes, tests) the tables live for this worker only
  }

  return {
    read: <T>(key: string) => values.get(key) as T | undefined,
    write(key, value) {
      values.set(key, value);
      pending.set(`${RUNTIME_PREFIX}${key}`, value);
      writeTimeout ||= setTimeout(() => {
        writeTimeout = undefined;
        flush(store, pending);
      }, WRITE_DELAY_MS);
    },
    adapterStore: createAdapterStore(store),
  };
}

export function createMemoryRuntimeStorage(): RuntimeStorage {
  const values = new Map<string, unknown>();
  return {
    read: <T>(key: string) => values.get(key) as T | undefined,
    write: (key, value) => {
      values.set(key, value);
    },
    adapterStore: {
      get: <T>(key: string) => Promise.resolve(values.get(`${ADAPTER_PREFIX}${key}`) as T | undefined),
      set: (key, value) => {
        values.set(`${ADAPTER_PREFIX}${key}`, value);
        return Promise.resolve();
      },
      delete: (key) => {
        values.delete(`${ADAPTER_PREFIX}${key}`);
        return Promise.resolve();
      },
    },
  };
}

function createAdapterStore(store: UseStore): NamespacedStore {
  return {
    get: (key) => get(`${ADAPTER_PREFIX}${key}`, store),
    set: (key, value) => setMany([[`${ADAPTER_PREFIX}${key}`, value]], store),
    delete: (key) => del(`${ADAPTER_PREFIX}${key}`, store),
  };
}

function flush(store: UseStore, pending: Map<string, unknown>) {
  const batch = [...pending.entries()];
  pending.clear();
  setMany(batch, store).catch(() => undefined);
}
