// SPDX-License-Identifier: GPL-3.0-only

import type {
  ChatEvent, ChatListEntry, ChatMember, MessageRef, PeerRef, ProtocolChat, ProtocolMessage, ProtocolUser, ReadState,
  UserFull,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from './state';
import type { ChatRecord } from './world';

import {
  buildUserRef, emit, getNow, getWorld, requireChat,
} from './state';
import {
  getChatMessages, getLastMessage, getNextMessageId, SELF_ID, SELF_REF,
} from './world';

const MS_IN_SECOND = 1000;
export const MAX_TIMEOUT_MS = 2 ** 31 - 1;
const DAY = 86400;
const MEMBER_JOIN_STEP_DAYS = 30;

// What the ports share for reading and changing chats. Every change also goes out as an update.

export function requireMessage(state: MemoryState, { chat, id }: MessageRef): ProtocolMessage {
  const message = getChatMessages(requireChat(state, chat)).find(({ ref }) => ref.id === id);
  if (!message) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown message ${id}` });
  return message;
}

export function addMessage(
  state: MemoryState, record: ChatRecord, content: Partial<ProtocolMessage>, clientId?: string,
): ProtocolMessage {
  const { ref: chat, isBroadcast } = record.chat;
  const message: ProtocolMessage = {
    ref: { chat, id: getNextMessageId(record) },
    date: getNow(),
    sender: isBroadcast ? chat : SELF_REF,
    isOutgoing: isBroadcast || (content.sender && content.sender.id !== SELF_ID) ? undefined : true,
    autoDeleteSeconds: record.chat.autoDeleteSeconds,
    ...content,
  };
  getChatMessages(record).push(message);
  if (message.autoDeleteSeconds) deleteWhenDue(state, record, message);
  if (record.isUnlisted && chat.kind === 'user') {
    record.isUnlisted = undefined;
    emitChatAdded(state, record);
  }
  emit(state, { type: 'message.new', message, clientId });
  updateTopicOf(state, record, message);
  return message;
}

export function deleteMessages(state: MemoryState, record: ChatRecord, ids: string[]) {
  const { ref: chat } = record.chat;
  record.messages = getChatMessages(record).filter(({ ref }) => !ids.includes(ref.id));
  emit(state, { type: 'message.delete', refs: ids.map((id) => ({ chat, id })) });
}

function deleteWhenDue(state: MemoryState, record: ChatRecord, { ref, autoDeleteSeconds }: ProtocolMessage) {
  const delay = autoDeleteSeconds! * MS_IN_SECOND;
  if (delay > MAX_TIMEOUT_MS) return;

  setTimeout(() => {
    if (state.context) deleteMessages(state, record, [ref.id]);
  }, delay);
}

export function addEvent(state: MemoryState, record: ChatRecord, event: ChatEvent, extra?: Partial<ProtocolMessage>) {
  return addMessage(state, record, { event, ...extra });
}

// Changes a message without telling the engine, for changes that have updates of their own
export function patchMessage(state: MemoryState, ref: MessageRef, change: Partial<ProtocolMessage>) {
  const messages = getChatMessages(requireChat(state, ref.chat));
  const index = messages.indexOf(requireMessage(state, ref));
  messages[index] = { ...messages[index], ...change };
  return messages[index];
}

export function editMessage(state: MemoryState, ref: MessageRef, change: Partial<ProtocolMessage>) {
  const message = patchMessage(state, ref, change);
  emit(state, { type: 'message.edit', message });
  return message;
}

export function updateChat(state: MemoryState, record: ChatRecord, change: Partial<ProtocolChat>) {
  record.chat = { ...record.chat, ...change };
  emit(state, { type: 'chat.upsert', chat: record.chat });
}

export function updateProfileDetails(state: MemoryState, id: string, change: Partial<UserFull>) {
  const { userDetails } = getWorld(state);
  userDetails.set(id, { ...userDetails.get(id), ...change });
}

export function updateUser(state: MemoryState, id: string, change: Partial<ProtocolUser>) {
  const world = getWorld(state);
  const user = { ...world.users.get(id)!, ...change };
  world.users.set(id, user);
  if (id === SELF_ID) world.self = user;
  emit(state, { type: 'user.upsert', user });
  return user;
}

// Tells the engine about a chat that is new in the list
export function emitChatAdded(state: MemoryState, record: ChatRecord) {
  const { users } = getWorld(state);
  emit(state, {
    type: 'chat.added',
    entry: buildEntry(record),
    chats: [record.chat],
    users: (record.memberIds ?? []).map((id) => users.get(id)!),
  });
}

export function buildEntry(record: ChatRecord): ChatListEntry {
  return {
    chat: record.chat.ref,
    lastMessage: getLastMessage(record),
    read: getReadState(record),
    notify: record.notify,
    draft: record.drafts?.get(''),
    writingStyle: record.writingStyle,
    isArchived: record.isArchived,
  };
}

export function getReadState(record: ChatRecord): ReadState {
  getChatMessages(record);
  return record.read!;
}

export function getMembers(state: MemoryState, record: ChatRecord): ChatMember[] {
  const isOwn = record.chat.membership?.role === 'owner';
  const ownerIndex = isOwn ? 0 : 1;
  const { epoch } = getWorld(state);
  record.members ||= (record.memberIds ?? []).map((id, index): ChatMember => ({
    user: buildUserRef(id),
    joinedAt: epoch - (index + 1) * MEMBER_JOIN_STEP_DAYS * DAY,
    role: index === ownerIndex ? 'owner' : index < 2 && !isOwn ? 'admin' : undefined,
  }));
  return record.members;
}

// Which messages belong to a topic, or hang from a message
export function isInThread(record: ChatRecord, message: ProtocolMessage, thread: string) {
  return (message.thread ?? record.chat.topics?.generalId) === thread;
}

export function getThreadMessages(record: ChatRecord, thread?: string) {
  const messages = getChatMessages(record);
  return thread === undefined ? messages : messages.filter((message) => isInThread(record, message, thread));
}

export function countUnread(messages: ProtocolMessage[], upTo?: string) {
  const start = upTo ? messages.findIndex(({ ref }) => Number(ref.id) > Number(upTo)) : 0;
  return start === -1 ? 0 : messages.slice(start).filter(({ isOutgoing }) => !isOutgoing).length;
}

export function findRecordOf(state: MemoryState, isMatch: (record: ChatRecord) => boolean) {
  return [...getWorld(state).chats.values()].find(isMatch);
}

export function isSamePeer(first?: PeerRef, second?: PeerRef) {
  return first?.kind === second?.kind && first?.id === second?.id;
}

function updateTopicOf(state: MemoryState, record: ChatRecord, message: ProtocolMessage) {
  const topicId = message.thread ?? record.chat.topics?.generalId;
  const index = record.topics?.findIndex(({ id }) => id === topicId) ?? -1;
  if (index === -1) return;

  const topic = { ...record.topics![index], lastMessage: message };
  record.topics![index] = topic;
  emit(state, { type: 'topic.upsert', chat: record.chat.ref, topic });
}
