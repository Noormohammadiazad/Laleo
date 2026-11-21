// SPDX-License-Identifier: GPL-3.0-only

import type { ProtocolChat, ProtocolMessage } from '@laleo/protocol';

import type { MemoryState } from './state';
import type { ChatRecord } from './world';

import { getWorld } from './state';
import { getPeerKey, SELF_ID } from './world';

// Pages carry every peer their items reference, plus the members of the chats they list
export function collectPeers(state: MemoryState, records: ChatRecord[], messages: ProtocolMessage[]) {
  const world = getWorld(state);
  const userIds = new Set<string>([SELF_ID]);
  const chats = new Map<string, ProtocolChat>();

  records.forEach(({ chat, memberIds }) => {
    chats.set(getPeerKey(chat.ref), chat);
    if (chat.ref.kind === 'user') userIds.add(chat.ref.id);
    memberIds?.forEach((id) => userIds.add(id));
  });
  addSenders(state, messages, userIds, chats);

  return {
    users: [...userIds].map((id) => world.users.get(id)).filter(isDefined),
    chats: [...chats.values()],
  };
}

export function collectSenders(state: MemoryState, messages: ProtocolMessage[]) {
  const world = getWorld(state);
  const userIds = new Set<string>();
  const chats = new Map<string, ProtocolChat>();
  addSenders(state, messages, userIds, chats);

  return {
    users: [...userIds].map((id) => world.users.get(id)).filter(isDefined),
    chats: [...chats.values()],
  };
}

function addSenders(
  state: MemoryState, messages: ProtocolMessage[], userIds: Set<string>, chats: Map<string, ProtocolChat>,
) {
  const world = getWorld(state);
  messages.forEach(({ sender }) => {
    if (!sender) return;

    if (sender.kind === 'user') {
      userIds.add(sender.id);
      return;
    }

    const chat = world.chats.get(getPeerKey(sender))?.chat;
    if (chat) chats.set(getPeerKey(sender), chat);
  });
}

export function isDefined<T>(value: T | undefined): value is T {
  return value !== undefined;
}
