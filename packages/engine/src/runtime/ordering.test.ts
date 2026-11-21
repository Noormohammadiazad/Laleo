// SPDX-License-Identifier: GPL-3.0-only

import type { PeerRef } from '@laleo/protocol';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { Placement } from './ordering';

import { LOCAL_MESSAGES_LIMIT } from '../config';
import { MAX_ORDINAL, MessageOrderIndex, OrdinalTimeline } from './ordering';
import { createMemoryRuntimeStorage } from './storage';

type Operation =
  | { kind: 'byDate'; dates: number[] }
  | { kind: 'before' | 'after'; anchorIndex: number; count: number };

const MAX_LOCAL_MESSAGES = 1000;

const operationArbitrary: fc.Arbitrary<Operation> = fc.oneof(
  fc.record({
    kind: fc.constant('byDate' as const),
    dates: fc.array(fc.integer({ min: 0, max: 2 ** 31 }), { minLength: 1, maxLength: 20 }),
  }),
  fc.record({
    kind: fc.constantFrom('before' as const, 'after' as const),
    anchorIndex: fc.nat(),
    count: fc.integer({ min: 1, max: 40 }),
  }),
);

describe('OrdinalTimeline', () => {
  it('keeps ordinals unique, increasing along the timeline and below 2^31 under any inserts and backfills', () => {
    fc.assert(fc.property(fc.array(operationArbitrary, { maxLength: 60 }), (operations) => {
      const timeline = new OrdinalTimeline();
      let order: string[] = [];
      let nextId = 0;

      operations.forEach((operation) => {
        if (operation.kind === 'byDate') {
          const items = operation.dates.sort((a, b) => a - b).map((date) => ({ id: `m${nextId++}`, date }));
          timeline.place(items);
          order = sortByOrdinal(timeline, [...order, ...items.map(({ id }) => id)]);
          return;
        }

        if (!order.length) return;

        const anchor = order[operation.anchorIndex % order.length];
        const items = Array.from({ length: operation.count }, () => ({ id: `m${nextId++}`, date: 0 }));
        const placement: Placement = { kind: operation.kind, anchor };
        timeline.place(items, placement);

        const anchorPosition = order.indexOf(anchor);
        const position = operation.kind === 'before' ? anchorPosition : anchorPosition + 1;
        order = [...order.slice(0, position), ...items.map(({ id }) => id), ...order.slice(position)];
      });

      const ordinals = order.map((id) => timeline.getOrdinal(id)!);
      ordinals.forEach((ordinal, index) => {
        expect(Number.isInteger(ordinal)).toBe(true);
        expect(ordinal).toBeGreaterThan(0);
        expect(ordinal).toBeLessThanOrEqual(MAX_ORDINAL);
        if (index) expect(ordinal).toBeGreaterThan(ordinals[index - 1]);
        expect(timeline.getId(ordinal)).toBe(order[index]);
      });
    }));
  });

  it('takes the history before a known message without renumbering it', () => {
    const timeline = new OrdinalTimeline();
    timeline.place([{ id: 'last', date: 1000 }]);
    const history = Array.from({ length: 100 }, (_, index) => ({ id: `m${index}`, date: index }));

    expect(timeline.place([...history, { id: 'last', date: 1000 }])).toBeUndefined();
    expect(timeline.place([{ id: 'older', date: -1 }])).toBeUndefined();
  });

  it('takes a run that is longer than its gap', () => {
    const timeline = new OrdinalTimeline();
    timeline.place([{ id: 'first', date: 0 }, { id: 'last', date: 1 }]);
    const run = Array.from({ length: 3000 }, (_, index) => ({ id: `m${index}`, date: 0 }));

    timeline.place(run, { kind: 'after', anchor: 'first' });
    expect(timeline.getOrdinals()).toEqual(['first', ...run.map(({ id }) => id), 'last'].map((id) => (
      timeline.getOrdinal(id)
    )));
    expect(timeline.getOrdinals()).toEqual(timeline.getOrdinals().sort((left, right) => left - right));
  });

  it('orders items placed by date by (date, id)', () => {
    fc.assert(fc.property(fc.array(fc.array(fc.integer({ min: 0, max: 1000 }), { maxLength: 30 }), { maxLength: 10 }),
      (batches) => {
        const timeline = new OrdinalTimeline();
        const items: { id: string; date: number }[] = [];
        batches.forEach((dates, batchIndex) => {
          const batch = dates.map((date, index) => ({ id: `${batchIndex}-${index}`, date }));
          timeline.place(batch);
          items.push(...batch);
        });

        const expected = [...items].sort((a, b) => a.date - b.date || (a.id < b.id ? -1 : 1));
        expect(sortByOrdinal(timeline, items.map(({ id }) => id))).toEqual(expected.map(({ id }) => id));
      }));
  });

  // Pending messages take `last + n / LOCAL_MESSAGES_LIMIT`: each must stay distinct, ordered, fractional and
  // below the next message
  it('leaves room for local ids after every ordinal', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 2, maxLength: 300 }), (dates) => {
      const timeline = new OrdinalTimeline();
      timeline.place(dates.map((date, index) => ({ id: String(index), date })));
      const ordinals = timeline.getOrdinals();

      ordinals.forEach((ordinal, index) => {
        const next = ordinals[index + 1] ?? MAX_ORDINAL + 1;
        const invalidLocalIds: number[] = [];
        let previousLocalId = ordinal;
        for (let counter = 1; counter <= MAX_LOCAL_MESSAGES; counter++) {
          const localId = ordinal + counter / LOCAL_MESSAGES_LIMIT;
          if (Number.isInteger(localId) || localId <= previousLocalId || localId >= next) invalidLocalIds.push(localId);
          previousLocalId = localId;
        }
        expect(invalidLocalIds).toEqual([]);
      });
    }), { numRuns: 20 });
  });
});

describe('MessageOrderIndex', () => {
  const CHAT: PeerRef = { kind: 'user', id: 'leila' };

  it('uses sequence ids as ordinals and rejects ids it cannot represent', () => {
    const index = new MessageOrderIndex();
    expect(index.toOrdinal(CHAT, '4979')).toBe(4979);
    expect(index.toNativeId(CHAT, 4979)).toBe('4979');
    expect(index.toNativeId(CHAT, 4979.000001)).toBeUndefined();
    expect(() => index.toOrdinal(CHAT, String(2 ** 31))).toThrow();
    expect(() => index.toOrdinal(CHAT, 'abc')).toThrow();
  });

  it('keeps what the UI knows in step with the order through late arrivals, remaps and restarts', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 3 }), { minLength: 1, maxLength: 120 }), (dates) => {
      const storage = createMemoryRuntimeStorage();
      // Ordinal to native id, as a UI holds them that only applies the remaps it is sent
      let known = new Map<number, string>();
      const handleRemap = (_: PeerRef, remap: Map<number, number>) => {
        known = new Map([...known].map(([ordinal, id]) => [remap.get(ordinal) ?? ordinal, id]));
      };

      let index = new MessageOrderIndex('timestamp', storage, handleRemap);
      dates.forEach((date, position) => {
        const id = `m${position}`;
        index.place(CHAT, [{ id, date }]);
        known.set(index.toOrdinal(CHAT, id)!, id);
        if (position % 40 === 0) index = new MessageOrderIndex('timestamp', storage, handleRemap);
      });

      expect(known.size).toBe(dates.length);
      known.forEach((id, ordinal) => {
        expect(index.toOrdinal(CHAT, id)).toBe(ordinal);
        expect(index.toNativeId(CHAT, ordinal)).toBe(id);
      });
      const datesByOrdinal = [...known].sort(([first], [second]) => first - second)
        .map(([, id]) => dates[Number(id.slice(1))]);
      expect(datesByOrdinal).toEqual([...dates].sort((first, second) => first - second));
    }));
  });

  it('still names a message by an ordinal it had before a remap, and gives that ordinal to no other', () => {
    let remapCount = 0;
    const formerIds = new Map<number, string>();
    const index = new MessageOrderIndex('timestamp', undefined, () => {
      remapCount++;
    });
    index.place(CHAT, [{ id: 'first', date: 0 }, { id: 'last', date: 1000 }]);

    for (let date = 1; date <= 200; date++) {
      const id = `m${date}`;
      index.place(CHAT, [{ id, date }]);
      const ordinal = index.toOrdinal(CHAT, id)!;
      expect(formerIds.has(ordinal)).toBe(false);
      formerIds.set(ordinal, id);
    }

    expect(remapCount).toBeGreaterThan(0);
    formerIds.forEach((id, ordinal) => expect(index.toNativeId(CHAT, ordinal)).toBe(id));
  });

  it('follows the pages of a timeline backend, whatever the dates say', () => {
    const index = new MessageOrderIndex('timeline');
    const run = (...ids: string[]) => ids.map((id) => ({ id, date: 100 - ids.indexOf(id) }));
    index.place(CHAT, run('d', 'e'), { kind: 'latest' });
    index.place(CHAT, run('b', 'c'), { kind: 'before', anchor: 'd' });
    index.place(CHAT, run('g'), { kind: 'latest' });
    index.place(CHAT, run('e', 'f', 'g', 'h'), { kind: 'after', anchor: 'd' });
    index.place(CHAT, run('a', 'b'), { kind: 'before', anchor: 'c' });

    const ordinals = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => index.toOrdinal(CHAT, id)!);
    expect(ordinals).toEqual([...ordinals].sort((first, second) => first - second));
  });
});

function sortByOrdinal(timeline: OrdinalTimeline, ids: string[]) {
  return [...ids].sort((a, b) => timeline.getOrdinal(a)! - timeline.getOrdinal(b)!);
}
