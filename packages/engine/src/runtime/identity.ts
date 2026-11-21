// SPDX-License-Identifier: GPL-3.0-only

import type { PeerKind, PeerRef, SpecialPeers } from '@laleo/protocol';

import type { RuntimeStorage } from './storage';

import {
  ANONYMOUS_USER_ID, BOT_MANAGER_USER_ID, REPLIES_USER_ID, SERVICE_NOTIFICATIONS_USER_ID, VERIFICATION_CODES_USER_ID,
} from '../config';
import { SurrogateIndex } from './surrogates';

// Engine peer ids keep the UI's numeric algebra (`src/util/entities/ids.ts`): users are positive, groups are
// negative above -10^12 and channels lie below -10^12. Adapters never see these ids.
const CHANNEL_ID_BASE = 10n ** 12n;
const WIDE_SPACE = 2n ** 52n;
const GROUP_SPACE = 5n * 10n ** 11n;
// User ids the UI gives a role; an adapter reaches one only by declaring the peer in `manifest.specialPeers`
const SPECIAL_USER_IDS: Partial<Record<keyof SpecialPeers, bigint>> = {
  systemNotifications: BigInt(SERVICE_NOTIFICATIONS_USER_ID),
  replies: BigInt(REPLIES_USER_ID),
  verificationCodes: BigInt(VERIFICATION_CODES_USER_ID),
  anonymousForwards: BigInt(ANONYMOUS_USER_ID),
  botManager: BigInt(BOT_MANAGER_USER_ID),
};

export class PeerIdentityIndex {
  private readonly indexes: Record<PeerKind, SurrogateIndex>;

  constructor(storage: RuntimeStorage) {
    this.indexes = {
      user: new SurrogateIndex({
        directLimit: WIDE_SPACE, hashBase: WIDE_SPACE, hashSpan: WIDE_SPACE, storageKey: 'peers.user',
      }, storage, new Set(Object.values(SPECIAL_USER_IDS).filter(Boolean))),
      group: new SurrogateIndex({
        directLimit: GROUP_SPACE, hashBase: GROUP_SPACE, hashSpan: GROUP_SPACE, storageKey: 'peers.group',
      }, storage),
      channel: new SurrogateIndex({
        directLimit: WIDE_SPACE, hashBase: WIDE_SPACE, hashSpan: WIDE_SPACE, storageKey: 'peers.channel',
      }, storage),
    };
  }

  pinSpecialPeers(specialPeers: SpecialPeers) {
    (Object.keys(specialPeers) as (keyof SpecialPeers)[]).forEach((role) => {
      const userId = SPECIAL_USER_IDS[role];
      if (userId !== undefined) this.indexes.user.pin(specialPeers[role]!.id, userId);
    });
  }

  toEngineId({ kind, id }: PeerRef) {
    const raw = this.indexes[kind].toRaw(id);
    switch (kind) {
      case 'user':
        return String(raw);
      case 'group':
        return String(-raw);
      case 'channel':
        return String(-CHANNEL_ID_BASE - raw);
    }
  }

  toPeerRef(engineId: string): PeerRef | undefined {
    const value = BigInt(engineId);
    const kind: PeerKind = value > 0n ? 'user' : value > -CHANNEL_ID_BASE ? 'group' : 'channel';
    const raw = kind === 'user' ? value : kind === 'group' ? -value : -value - CHANNEL_ID_BASE;
    const id = this.indexes[kind].toNative(raw);
    return id !== undefined ? { kind, id } : undefined;
  }
}

export function getPeerKey(ref: PeerRef) {
  return `${ref.kind}:${ref.id}`;
}
