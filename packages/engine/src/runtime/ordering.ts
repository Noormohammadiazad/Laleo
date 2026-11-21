// SPDX-License-Identifier: GPL-3.0-only

import type { MessageOrdering, PeerRef } from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { RuntimeStorage } from './storage';

import { getPeerKey } from './identity';

// The UI orders messages by numeric id and slots pending messages in at `last + n / 10^6`, so every ordinal is an
// integer below 2^31: that keeps fractional local ids exact and DOM anchors (`#message-<id>`) stable.
export const MAX_ORDINAL = 2 ** 31 - 1;
const CENTER_ORDINAL = 2 ** 30;
export const ORDINAL_STRIDE = 2 ** 10;

export type OrderedItem = {
  id: string;
  date: number;
};

// Where a run of items sits: placed by date, next to an item the timeline already holds, or after everything it holds
export type Placement =
  | { kind: 'byDate' }
  | { kind: 'before'; anchor: string }
  | { kind: 'after'; anchor: string }
  | { kind: 'latest' };

export type Remap = Map<number, number>;

type Entry = OrderedItem & { ordinal: number };

type SavedTimeline = {
  entries: [id: string, date: number, ordinal: number][];
  retired: [ordinal: number, id: string][];
};

const STORAGE_KEY_PREFIX = 'order:';
export const SCHEDULED_STORAGE_KEY_PREFIX = 'scheduledOrder:';
const MIN_STRIDE = 2;
const MAX_SPREADS = 3;

// Ordinals for one chat whose native ids carry no order. New items take a stride at the ends and spread evenly in
// between; when a gap is used up, the whole timeline is spread out again and the old-to-new mapping is returned.
// An ordinal is never used for a second message, so a former one still names its message.
export class OrdinalTimeline {
  private entries: Entry[] = [];

  private readonly byId = new Map<string, Entry>();

  private readonly byOrdinal = new Map<number, Entry>();

  private readonly retired = new Map<number, string>();

  constructor(saved?: SavedTimeline) {
    saved?.entries.forEach(([id, date, ordinal], index) => this.insert({ id, date }, ordinal, index));
    saved?.retired.forEach(([ordinal, id]) => this.retired.set(ordinal, id));
  }

  getOrdinal(id: string) {
    return this.byId.get(id)?.ordinal;
  }

  getId(ordinal: number) {
    return this.byOrdinal.get(ordinal)?.id ?? this.retired.get(ordinal);
  }

  getOrdinals() {
    return this.entries.map(({ ordinal }) => ordinal);
  }

  save(): SavedTimeline {
    return {
      entries: this.entries.map(({ id, date, ordinal }) => [id, date, ordinal]),
      retired: [...this.retired],
    };
  }

  // Takes a contiguous run, oldest first. Returns a remap when existing ordinals had to move.
  place(items: OrderedItem[], placement: Placement = { kind: 'byDate' }): Remap | undefined {
    let remap: Remap | undefined;
    let runIndex = placement.kind === 'byDate' ? undefined : this.findRunIndex(items, placement);

    items.forEach((item, position) => {
      const known = this.byId.get(item.id);
      if (known) {
        if (runIndex !== undefined) runIndex = this.entries.indexOf(known) + 1;
        return;
      }

      const index = runIndex ?? this.findDateIndex(item);
      const followerCount = this.countFollowers(items, position, runIndex === undefined ? index : undefined);
      let ordinal = this.findFreeOrdinal(index, followerCount);
      for (let attempt = 0; ordinal === undefined && attempt < MAX_SPREADS; attempt++) {
        remap = mergeRemaps(remap, this.spread());
        ordinal = this.findFreeOrdinal(index, followerCount);
      }
      if (ordinal === undefined) throw buildOverflowError();

      this.insert(item, ordinal, index);
      if (runIndex !== undefined) runIndex++;
    });

    return remap;
  }

  // The items before the first known one of a run go right before it, whatever the anchor
  private findRunIndex(items: OrderedItem[], placement: Exclude<Placement, { kind: 'byDate' }>) {
    const firstKnown = items.map(({ id }) => this.byId.get(id)).find(Boolean);
    if (firstKnown) return this.entries.indexOf(firstKnown);
    if (placement.kind === 'latest') return this.entries.length;

    const anchor = this.byId.get(placement.anchor);
    if (placement.kind === 'before') return anchor ? this.entries.indexOf(anchor) : 0;
    return anchor ? this.entries.indexOf(anchor) + 1 : this.entries.length;
  }

  private findDateIndex(item: OrderedItem) {
    let low = 0;
    let high = this.entries.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      const entry = this.entries[middle];
      if (entry.date < item.date || (entry.date === item.date && entry.id < item.id)) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }

    return low;
  }

  // How many of the next items go into the same gap, so that the item leaves room for them
  private countFollowers(items: OrderedItem[], position: number, dateIndex?: number) {
    let count = 0;
    for (let i = position + 1; i < items.length; i++) {
      if (this.byId.has(items[i].id)) break;
      if (dateIndex !== undefined && this.findDateIndex(items[i]) !== dateIndex) break;
      count++;
    }

    return count;
  }

  private findFreeOrdinal(index: number, followerCount: number) {
    const previous = this.entries[index - 1]?.ordinal;
    const next = this.entries[index]?.ordinal;
    const first = previous !== undefined ? previous + 1 : 1;
    const last = next !== undefined ? next - 1 : MAX_ORDINAL;

    let preferred: number;
    if (previous !== undefined && next !== undefined) {
      preferred = previous + Math.max(1, Math.floor((next - previous) / (followerCount + 2)));
    } else if (previous !== undefined) {
      preferred = previous + ORDINAL_STRIDE;
    } else {
      preferred = next !== undefined
        ? Math.max(first, next - ORDINAL_STRIDE * (followerCount + 1)) : CENTER_ORDINAL;
    }
    if (preferred < first || preferred > last) return undefined;

    // Former ordinals stay taken, so the closest one that is still free is used
    for (let distance = 0; preferred + distance <= last || preferred - distance >= first; distance++) {
      if (preferred + distance <= last && !this.retired.has(preferred + distance)) return preferred + distance;
      if (preferred - distance >= first && !this.retired.has(preferred - distance)) return preferred - distance;
    }

    return undefined;
  }

  private insert(item: OrderedItem, ordinal: number, index: number) {
    const entry = { ...item, ordinal };
    this.entries.splice(index, 0, entry);
    this.byId.set(item.id, entry);
    this.byOrdinal.set(ordinal, entry);
  }

  // Spaces the timeline evenly around the center and moves every item to an ordinal that was never used
  private spread(): Remap {
    const count = this.entries.length + 1;
    const stride = Math.max(MIN_STRIDE, Math.min(ORDINAL_STRIDE, Math.floor(MAX_ORDINAL / (count + 1))));
    const start = Math.max(1, CENTER_ORDINAL - Math.floor((count * stride) / 2));

    this.entries.forEach(({ ordinal, id }) => this.retired.set(ordinal, id));
    this.byOrdinal.clear();

    const remap: Remap = new Map();
    let previous = 0;
    this.entries.forEach((entry, index) => {
      let ordinal = Math.max(start + index * stride, previous + MIN_STRIDE);
      while (this.retired.has(ordinal)) ordinal++;
      if (ordinal > MAX_ORDINAL) throw buildOverflowError();

      remap.set(entry.ordinal, ordinal);
      entry.ordinal = ordinal;
      this.byOrdinal.set(ordinal, entry);
      previous = ordinal;
    });

    return remap;
  }
}

// Native message id ↔ engine ordinal, per chat. A `sequence` backend's ids are the ordinals. For the other modes a
// message gets its ordinal when the runtime learns about it (`learnMessages`), and the ordinals are kept in the
// storage, because the UI's cached messages outlive the worker.
export class MessageOrderIndex {
  readonly isSequence: boolean;

  private readonly timelines = new Map<string, OrdinalTimeline>();

  constructor(
    private readonly mode: MessageOrdering = 'sequence',
    private readonly storage?: RuntimeStorage,
    private readonly onRemap?: (chat: PeerRef, remap: Remap) => void,
    private readonly storagePrefix = STORAGE_KEY_PREFIX,
  ) {
    this.isSequence = mode === 'sequence';
  }

  // Takes a contiguous run, oldest first. Only a `timeline` backend's pages say more than the dates do.
  place(chat: PeerRef, items: OrderedItem[], placement?: Placement) {
    if (this.isSequence) return;

    const timeline = this.getTimeline(chat);
    if (items.every(({ id }) => timeline.getOrdinal(id) !== undefined)) return;

    const remap = timeline.place(items, this.mode === 'timeline' ? placement : undefined);
    this.storage?.write(`${this.storagePrefix}${getPeerKey(chat)}`, timeline.save());
    if (remap?.size) this.onRemap?.(chat, remap);
  }

  // `undefined` for a message the runtime has not learned about
  toOrdinal(chat: PeerRef, id: string) {
    return this.isSequence ? parseSequenceId(id) : this.getTimeline(chat).getOrdinal(id);
  }

  // Pending local messages have fractional ids and no native id
  toNativeId(chat: PeerRef, ordinal: number) {
    if (!Number.isInteger(ordinal)) return undefined;

    return this.isSequence ? String(ordinal) : this.getTimeline(chat).getId(ordinal);
  }

  private getTimeline(chat: PeerRef) {
    const key = getPeerKey(chat);
    let timeline = this.timelines.get(key);
    if (!timeline) {
      timeline = new OrdinalTimeline(this.storage?.read<SavedTimeline>(`${this.storagePrefix}${key}`));
      this.timelines.set(key, timeline);
    }

    return timeline;
  }
}

// Stories are numbered in sequence whatever the ordering of messages
export function parseSequenceId(id: string) {
  const ordinal = Number(id);
  if (!Number.isInteger(ordinal) || ordinal < 1 || ordinal > MAX_ORDINAL) {
    throw new ProtocolError({ code: 'INVALID', message: `Id ${id} is not a sequence number below 2^31` });
  }

  return ordinal;
}

function mergeRemaps(first: Remap | undefined, second: Remap) {
  if (!first) return second;

  const merged: Remap = new Map(second);
  first.forEach((to, from) => merged.set(from, second.get(to) ?? to));
  return merged;
}

function buildOverflowError() {
  return new ProtocolError({ code: 'INTERNAL', message: 'The chat holds more messages than ordinals allow' });
}
