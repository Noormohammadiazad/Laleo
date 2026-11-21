// SPDX-License-Identifier: GPL-3.0-only

import type {
  AdapterContext, ChatKind, MessageOrdering, NotifySettings, PeerRef, ProtocolCall, ProtocolUpdate, UserRef,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { ConnectionsState } from './ports/connections';
import type { GroupCallsState } from './ports/groupCalls';
import type { MoneyState } from './ports/money';
import type { StakingState } from './ports/staking';
import type { WalletExtrasState } from './ports/walletExtras';
import type { ChatRecord, World } from './world';
import type { DemoOptions } from './world/tour';

import { getPeerKey } from './world';

// Everything one adapter instance knows; the ports share it
export type MemoryState = {
  epoch: number;
  ordering: MessageOrdering;
  world?: World;
  context?: AdapterContext;
  uploads: Map<string, Blob>;
  calls: Map<string, ProtocolCall>;
  // Built on first use
  money?: MoneyState;
  walletExtras?: WalletExtrasState;
  staking?: StakingState;
  connections?: ConnectionsState;
  // The text of memos the history lists as private, by transaction id
  privateMemos: Map<string, string>;
  // Where links to the backend start
  webPrefix: string;
  demo?: DemoOptions;
  // By peer key
  blocked: Map<string, PeerRef>;
  notifications: Record<ChatKind, NotifySettings>;
  // Asked for besides the sign-in code, once the user sets it
  password?: { value: string; hint?: string };
  recoveryEmail?: string;
  // Built on first use
  groupCalls?: GroupCallsState;
};

export function getWorld(state: MemoryState) {
  if (!state.world) throw new ProtocolError({ code: 'UNAUTHORIZED', message: 'The adapter has not started' });
  return state.world;
}

export function requireChat(state: MemoryState, ref: PeerRef): ChatRecord {
  const { chats, users } = getWorld(state);
  const key = getPeerKey(ref);
  const record = chats.get(key);
  if (record) return record;

  // A chat with anyone exists before its first message; until then it is not in the list
  if (ref.kind === 'user' && users.has(ref.id)) {
    const newRecord: ChatRecord = { chat: { ref }, buildMessages: () => [], isUnlisted: true };
    chats.set(key, newRecord);
    return newRecord;
  }

  throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown chat ${key}` });
}

export function emit(state: MemoryState, update: ProtocolUpdate | ProtocolUpdate[]) {
  state.context?.emit(update);
}

export function getNow() {
  return Math.floor(Date.now() / 1000);
}

export function buildUserRef(id: string): UserRef {
  return { kind: 'user', id };
}

export function pause(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
