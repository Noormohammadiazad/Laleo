// SPDX-License-Identifier: GPL-3.0-only

import { describe, expect, it } from 'vitest';

import { runCacheMigrations } from './cacheMigrations';

type State = { cacheVersion: number; names?: string[]; count?: number };

const MIGRATIONS = {
  2: (cached: State) => ({ ...cached, names: [...cached.names!, 'second'] }),
  3: (cached: State) => ({ ...cached, count: cached.names!.length }),
};

describe('runCacheMigrations', () => {
  it('runs every step from the version of the cache, in order', () => {
    expect(runCacheMigrations({ cacheVersion: 2, names: ['first'] }, 4, MIGRATIONS))
      .toEqual({ cacheVersion: 4, names: ['first', 'second'], count: 2 });
    expect(runCacheMigrations({ cacheVersion: 3, names: ['first'] }, 4, MIGRATIONS))
      .toEqual({ cacheVersion: 4, names: ['first'], count: 1 });
  });

  it('keeps a cache of the current version as it is', () => {
    const cached: State = { cacheVersion: 4, count: 7 };
    expect(runCacheMigrations(cached, 4, MIGRATIONS)).toBe(cached);
  });

  it('refuses a cache from before the first step and one from a newer version', () => {
    expect(runCacheMigrations({ cacheVersion: 1 }, 4, MIGRATIONS)).toBeUndefined();
    expect(runCacheMigrations({ cacheVersion: 5 }, 4, MIGRATIONS)).toBeUndefined();
  });

  it('refuses a cache without a version', () => {
    expect(runCacheMigrations({} as State, 4, MIGRATIONS)).toBeUndefined();
  });
});
