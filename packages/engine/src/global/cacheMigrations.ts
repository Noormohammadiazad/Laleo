// SPDX-License-Identifier: GPL-3.0-only

import type { GlobalState, SharedState } from './types';

type Migration<State> = (cached: State) => State;
type Migrations<State> = Record<number, Migration<State>>;

// The step under `N` brings a cache of version `N` to version `N + 1`. A released step stays as it is, because browsers
// may hold a cache of any version since 1.0. How to add one is described in `CODESTYLE.md`.
export const GLOBAL_STATE_MIGRATIONS: Migrations<GlobalState> = {};
export const SHARED_STATE_MIGRATIONS: Migrations<SharedState> = {};

// Returns `undefined` when no chain of steps leads to `targetVersion`: the cache was saved before 1.0, or by a newer
// version of the app. Such a cache is dropped, and the state loads again from the backend.
export function runCacheMigrations<State extends { cacheVersion: number }>(
  cached: State, targetVersion: number, migrations: Migrations<State>,
): State | undefined {
  let migrated = cached;

  while (migrated.cacheVersion !== targetVersion) {
    const { cacheVersion } = migrated;
    const migrate = migrations[cacheVersion];
    if (!migrate) return undefined;

    migrated = { ...migrate(migrated), cacheVersion: cacheVersion + 1 };
  }

  return migrated;
}
