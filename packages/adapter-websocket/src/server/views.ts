// SPDX-License-Identifier: GPL-3.0-only

import type {
  ChatListEntry, Page, PeerRef, Presence, ProtocolChat, ProtocolMessage, ProtocolSession, ProtocolUser,
  ReactionSummary, ReadState,
} from '@laleo/protocol';

import type {
  Store, StoredConversation, StoredMessage, StoredSession, StoredUser,
} from './store';

import { REACTIONS } from '../limits';

// What the store holds, as one user sees it: a conversation of two is named by the other person, and a message is
// outgoing only for its sender

const BROWSERS: [name: string, pattern: RegExp][] = [
  ['Edge', /Edg\//], ['Firefox', /Firefox\//], ['Chrome', /Chrome\//], ['Safari', /Safari\//],
];
const PLATFORMS: [name: string, pattern: RegExp][] = [
  ['Android', /Android/], ['iOS', /iPhone|iPad/], ['macOS', /Mac OS X/], ['Windows', /Windows/], ['Linux', /Linux/],
];
const APP_NAME = 'Web';

export function buildUserRef(id: string) {
  return { kind: 'user', id } as const;
}

export function getPeerRef({ id, title, memberIds }: StoredConversation, viewer: StoredUser): PeerRef {
  if (title !== undefined) return { kind: 'group', id };
  return buildUserRef([...memberIds].find((memberId) => memberId !== viewer.id) ?? viewer.id);
}

export function buildUser(user: StoredUser, viewer: StoredUser): ProtocolUser {
  const isSelf = user.id === viewer.id;
  return {
    ref: buildUserRef(user.id),
    firstName: user.profile.firstName,
    lastName: user.profile.lastName,
    handles: [{ value: user.handle }],
    // Nobody else learns the number someone signs in with
    phone: isSelf ? user.phone : undefined,
    // Everyone on the server is in everyone's contacts
    isContact: isSelf ? undefined : true,
    presence: buildPresence(user),
  };
}

export function buildPresence({ isOnline, seenAt }: StoredUser): Presence {
  return isOnline ? { state: 'online', expiresAt: seenAt } : { state: 'offline', lastSeenAt: seenAt };
}

export function buildChat(conversation: StoredConversation, viewer: StoredUser): ProtocolChat {
  const { title, memberIds } = conversation;
  return {
    ref: getPeerRef(conversation, viewer),
    title,
    memberCount: title !== undefined ? memberIds.size : undefined,
  };
}

export function buildMessage(
  conversation: StoredConversation, message: StoredMessage, viewer: StoredUser,
): ProtocolMessage {
  const {
    id, senderId, reactions, ...content
  } = message;
  return {
    ...content,
    ref: { chat: getPeerRef(conversation, viewer), id: String(id) },
    sender: buildUserRef(senderId),
    isOutgoing: senderId === viewer.id || undefined,
    reactions: reactions.size ? buildReactions(message, viewer) : undefined,
  };
}

export function buildReactions({ reactions }: StoredMessage, viewer: StoredUser): ReactionSummary {
  const given = [...reactions].map(([userId, { reaction }]) => ({
    userId, emoji: 'emoji' in reaction && reaction.emoji,
  }));
  const results = REACTIONS.map((emoji) => {
    const matching = given.filter((item) => item.emoji === emoji);
    return {
      reaction: { emoji },
      count: matching.length,
      chosenOrder: matching.some(({ userId }) => userId === viewer.id) ? 0 : undefined,
    };
  }).filter(({ count }) => count).sort((left, right) => right.count - left.count);
  return { isListVisible: true, results };
}

export function buildReadState(conversation: StoredConversation, store: Store, viewer: StoredUser): ReadState {
  const readId = viewer.reads.get(conversation.id) ?? 0;
  const othersReadId = Math.max(0, ...[...conversation.memberIds].filter((id) => id !== viewer.id)
    .map((id) => store.users.get(id)!.reads.get(conversation.id) ?? 0));
  return {
    unreadCount: conversation.messages.filter(({ id, senderId }) => id > readId && senderId !== viewer.id).length,
    lastReadInboxId: readId ? String(readId) : undefined,
    lastReadOutboxId: othersReadId ? String(othersReadId) : undefined,
  };
}

export function buildEntry(conversation: StoredConversation, store: Store, viewer: StoredUser): ChatListEntry {
  const lastMessage = conversation.messages.at(-1);
  return {
    chat: getPeerRef(conversation, viewer),
    lastMessage: lastMessage && buildMessage(conversation, lastMessage, viewer),
    read: buildReadState(conversation, store, viewer),
  };
}

// The people and groups that a list refers to, so that the app never shows a name it does not know
export function buildPeers(
  conversations: StoredConversation[], messages: StoredMessage[], store: Store, viewer: StoredUser,
) {
  const userIds = new Set([
    ...messages.map(({ senderId }) => senderId),
    ...conversations.flatMap(({ title, memberIds }) => (title === undefined ? [...memberIds] : [])),
  ]);
  return {
    users: [...userIds].map((id) => buildUser(store.users.get(id)!, viewer)),
    chats: conversations.map((conversation) => buildChat(conversation, viewer)),
  };
}

export function buildMessagePage(
  conversation: StoredConversation, messages: StoredMessage[], store: Store, viewer: StoredUser, total?: number,
): Page<ProtocolMessage> {
  return {
    items: messages.map((message) => buildMessage(conversation, message, viewer)),
    ...buildPeers([conversation], messages, store, viewer),
    total,
  };
}

export function buildSession(session: StoredSession, currentId: string): ProtocolSession {
  const { userAgent } = session;
  const platform = findName(PLATFORMS, userAgent);
  return {
    id: session.id,
    isCurrent: session.id === currentId || undefined,
    device: findName(BROWSERS, userAgent),
    platform,
    systemVersion: '',
    appName: APP_NAME,
    appVersion: '',
    createdAt: session.createdAt,
    activeAt: session.activeAt,
    ip: session.ip,
  };
}

function findName(names: [name: string, pattern: RegExp][], userAgent: string) {
  return names.find(([, pattern]) => pattern.test(userAgent))?.[0] ?? 'Unknown';
}
