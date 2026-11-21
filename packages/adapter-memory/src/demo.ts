// SPDX-License-Identifier: GPL-3.0-only

import type { ProtocolMessage } from '@laleo/protocol';

import type { MemoryState } from './state';
import type { ChatRecord } from './world';

import { getDemoAnswer } from './world/tour';
import { addMessage } from './chatState';
import { emit, getNow, getWorld, pause } from './state';
import { getChatMessages, getPeerKey, PEERS, SELF_ID } from './world';

const READ_DELAY_MS = 900;
const TYPING_DELAY_MS = 700;
const TYPING_MS = 1800;
const ONLINE_SECONDS = 300;

// In a demo someone answers: a person in their own chat, or the member of a group who wrote last. They come online,
// read the message and type for a while. Only the last of several messages in a row gets an answer.
export async function answerInDemo(state: MemoryState, record: ChatRecord, message: ProtocolMessage) {
  const user = findAnswering(state, record);
  if (!user) return;

  const { chat, id } = message.ref;
  const isObsolete = () => {
    const ownMessages = getChatMessages(record).filter(({ sender }) => sender?.id === SELF_ID);
    return !state.context || !getWorld(state).chats.has(getPeerKey(chat))
      || ownMessages[ownMessages.length - 1]?.ref.id !== id;
  };

  await pause(READ_DELAY_MS);
  if (isObsolete()) return;
  record.read = { ...record.read!, lastReadOutboxId: id };
  emit(state, [
    ...(user.isBot ? [] : [{
      type: 'presence', user: user.ref, presence: { state: 'online', expiresAt: getNow() + ONLINE_SECONDS },
    } as const]),
    { type: 'read', chat, box: 'outbox', upTo: id },
  ]);

  await pause(TYPING_DELAY_MS);
  if (isObsolete()) return;
  emit(state, {
    type: 'typing', chat, thread: message.thread, user: user.ref, action: 'typing',
  });

  await pause(TYPING_MS);
  emit(state, {
    type: 'typing', chat, thread: message.thread, user: user.ref, action: 'cancel',
  });
  if (isObsolete()) return;
  const count = getChatMessages(record).filter(({ sender }) => sender?.id === user.ref.id).length;
  record.read = { ...record.read, unreadCount: record.read.unreadCount + 1 };
  addMessage(state, record, {
    sender: user.ref, thread: message.thread, text: { text: getDemoAnswer(user.ref.id, message.text?.text, count) },
  });
}

function findAnswering(state: MemoryState, record: ChatRecord) {
  const { ref, isBroadcast } = record.chat;
  const { users } = getWorld(state);
  // The toolbox bot has answers of its own
  if (isBroadcast || ref.id === SELF_ID || ref.id === PEERS.toolboxBot.id) return undefined;
  if (ref.kind === 'user') return state.blocked.has(getPeerKey(ref)) ? undefined : users.get(ref.id);

  const lastFromOthers = getChatMessages(record).findLast(({ sender }) => (
    sender?.kind === 'user' && sender.id !== SELF_ID && !users.get(sender.id)?.isBot
  ));
  return lastFromOthers && users.get(lastFromOthers.sender!.id);
}
