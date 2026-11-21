// SPDX-License-Identifier: GPL-3.0-only

const UINT32_RANGE = 2 ** 32;

export type Random = {
  next: () => number;
  int: (min: number, max: number) => number;
  pick: <T>(items: readonly T[]) => T;
  chance: (probability: number) => boolean;
};

// Mulberry32: small, fast and fully reproducible for a given seed, which is all the fixture world needs
export function createRandom(seed: number): Random {
  let state = seed >>> 0;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / UINT32_RANGE;
  }

  function int(min: number, max: number) {
    return min + Math.floor(next() * (max - min + 1));
  }

  function pick<T>(items: readonly T[]) {
    return items[Math.floor(next() * items.length)];
  }

  function chance(probability: number) {
    return next() < probability;
  }

  return {
    next, int, pick, chance,
  };
}
