// SPDX-License-Identifier: GPL-3.0-only

import type { RuntimeStorage } from './storage';

// Maps native ids onto a numeric range the UI can use. A canonical decimal id below `directLimit` maps to itself,
// so numeric backends see their own ids. Any other id hashes into the disjoint range from `hashBase` on; a
// collision probes further, and the hashed entries are persisted so that the same id keeps its number after a
// reload, whatever order ids arrive in.
export type SurrogateSpace = {
  // Direct ids are at least `directMin` (default 1), so smaller values stay free for the engine's own use
  directMin?: bigint;
  directLimit: bigint;
  hashBase: bigint;
  hashSpan: bigint;
  storageKey: string;
};

const RE_CANONICAL_ID = /^[1-9]\d*$/;
const MAX_PROBES = 64;

export class SurrogateIndex {
  private readonly nativeToRaw = new Map<string, bigint>();

  private readonly rawToNative = new Map<bigint, string>();

  // Direct values the engine gives a role of its own; only a pinned native id reaches one
  private readonly pinnedByNative = new Map<string, bigint>();

  private readonly pinnedByRaw = new Map<bigint, string>();

  constructor(
    private readonly space: SurrogateSpace,
    private readonly storage: RuntimeStorage,
    private readonly reservedRaws: ReadonlySet<bigint> = new Set(),
  ) {
    const saved = storage.read<Record<string, string>>(space.storageKey);
    if (saved) {
      Object.entries(saved).forEach(([raw, native]) => this.remember(native, BigInt(raw)));
    }
  }

  // Gives `native` a reserved value for this run; pins come from the manifest and are not persisted
  pin(native: string, raw: bigint) {
    this.pinnedByNative.set(native, raw);
    this.pinnedByRaw.set(raw, native);
  }

  toRaw(native: string) {
    const pinned = this.pinnedByNative.get(native);
    if (pinned !== undefined) return pinned;

    const known = this.nativeToRaw.get(native);
    if (known !== undefined) return known;

    if (this.isDirect(native)) return BigInt(native);

    for (let attempt = 0; attempt < MAX_PROBES; attempt++) {
      const raw = this.space.hashBase + BigInt(hashString(attempt ? `${native}#${attempt}` : native))
        % this.space.hashSpan;
      if (!this.rawToNative.has(raw)) {
        this.assign(native, raw);
        return raw;
      }
    }

    throw new Error(`No free surrogate id for ${native}`);
  }

  // Gives `native` a number the engine picked before the backend named the item
  assign(native: string, raw: bigint) {
    this.remember(native, raw);
    this.storage.write(this.space.storageKey, Object.fromEntries(
      [...this.rawToNative.entries()].map(([key, value]) => [String(key), value]),
    ));
  }

  toNative(raw: bigint) {
    if (this.reservedRaws.has(raw)) return this.pinnedByRaw.get(raw);
    if (raw >= (this.space.directMin ?? 1n) && raw < this.space.directLimit) return String(raw);
    return this.rawToNative.get(raw);
  }

  private isDirect(native: string) {
    if (!RE_CANONICAL_ID.test(native)) return false;

    const value = BigInt(native);
    return value >= (this.space.directMin ?? 1n) && value < this.space.directLimit && !this.reservedRaws.has(value);
  }

  private remember(native: string, raw: bigint) {
    this.nativeToRaw.set(native, raw);
    this.rawToNative.set(raw, native);
  }
}

// cyrb53: a fast, well-distributed 53-bit string hash
export function hashString(value: string) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }

  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
