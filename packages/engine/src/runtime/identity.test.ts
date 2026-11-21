// SPDX-License-Identifier: GPL-3.0-only

import type { PeerKind, PeerRef } from '@laleo/protocol';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import {
  ANONYMOUS_USER_ID, REPLIES_USER_ID, SERVICE_NOTIFICATIONS_USER_ID, VERIFICATION_CODES_USER_ID,
} from '../config';
import { getRawPeerId, isChannelId, isUserId } from '../util/entities/ids';
import { PeerIdentityIndex } from './identity';
import { createMemoryRuntimeStorage } from './storage';

const KINDS: PeerKind[] = ['user', 'group', 'channel'];
const CHANNEL_ID_BASE = 10n ** 12n;

const nativeIdArbitrary = fc.oneof(
  fc.bigInt({ min: 1n, max: 2n ** 60n }).map(String),
  fc.string({ minLength: 1, maxLength: 40 }),
  fc.uuid(),
);
const refArbitrary = fc.record({ kind: fc.constantFrom(...KINDS), id: nativeIdArbitrary });

describe('PeerIdentityIndex', () => {
  it('keeps the UI\'s id algebra and round-trips every native id', () => {
    fc.assert(fc.property(fc.uniqueArray(refArbitrary, {
      maxLength: 200, selector: ({ kind, id }) => `${kind}:${id}`,
    }), (refs) => {
      const index = new PeerIdentityIndex(createMemoryRuntimeStorage());
      const engineIds = refs.map((ref) => index.toEngineId(ref));

      expect(new Set(engineIds).size).toBe(engineIds.length);
      refs.forEach((ref, position) => {
        const engineId = engineIds[position];
        expect(isUserId(engineId)).toBe(ref.kind === 'user');
        expect(isChannelId(engineId)).toBe(ref.kind === 'channel');
        expect(getRawPeerId(engineId) > 0n).toBe(true);
        if (ref.kind === 'group') expect(BigInt(engineId) > -CHANNEL_ID_BASE).toBe(true);
        expect(index.toEngineId(ref)).toBe(engineId);
        expect(index.toPeerRef(engineId)).toEqual(ref);
      });
    }));
  });

  it('maps small numeric ids to the engine\'s own encoding', () => {
    const index = new PeerIdentityIndex(createMemoryRuntimeStorage());
    expect(index.toEngineId({ kind: 'user', id: '201' })).toBe('201');
    expect(index.toEngineId({ kind: 'group', id: '102' })).toBe('-102');
    expect(index.toEngineId({ kind: 'channel', id: '101' })).toBe('-1000000000101');
  });

  it('gives every id the same engine id after a reload, whatever order ids arrive in', () => {
    fc.assert(fc.property(fc.uniqueArray(refArbitrary, {
      minLength: 1, maxLength: 100, selector: ({ kind, id }) => `${kind}:${id}`,
    }), (refs) => {
      const storage = createMemoryRuntimeStorage();
      const first = new PeerIdentityIndex(storage);
      const engineIds = new Map(refs.map((ref) => [`${ref.kind}:${ref.id}`, first.toEngineId(ref)]));

      const reloaded = new PeerIdentityIndex(storage);
      [...refs].reverse().forEach((ref: PeerRef) => {
        expect(reloaded.toEngineId(ref)).toBe(engineIds.get(`${ref.kind}:${ref.id}`));
      });
    }));
  });

  it('gives the reserved user ids only to the special peers the manifest declares', () => {
    const reservedIds = [SERVICE_NOTIFICATIONS_USER_ID, REPLIES_USER_ID, VERIFICATION_CODES_USER_ID, ANONYMOUS_USER_ID];
    fc.assert(fc.property(fc.uniqueArray(refArbitrary, {
      maxLength: 100, selector: ({ kind, id }) => `${kind}:${id}`,
    }), fc.string({ minLength: 1, maxLength: 20 }), (refs, systemId) => {
      const index = new PeerIdentityIndex(createMemoryRuntimeStorage());
      index.pinSpecialPeers({ systemNotifications: { kind: 'user', id: systemId } });
      const ownRefs = [...refs, ...reservedIds.map((id) => ({ kind: 'user' as const, id }))]
        .filter((ref) => ref.kind !== 'user' || ref.id !== systemId);

      expect(index.toEngineId({ kind: 'user', id: systemId })).toBe(SERVICE_NOTIFICATIONS_USER_ID);
      expect(index.toPeerRef(SERVICE_NOTIFICATIONS_USER_ID)).toEqual({ kind: 'user', id: systemId });
      ownRefs.forEach((ref) => {
        const engineId = index.toEngineId(ref);
        expect(reservedIds).not.toContain(engineId);
        expect(index.toPeerRef(engineId)).toEqual(ref);
      });
      expect(index.toPeerRef(REPLIES_USER_ID)).toBeUndefined();
    }));
  });
});
