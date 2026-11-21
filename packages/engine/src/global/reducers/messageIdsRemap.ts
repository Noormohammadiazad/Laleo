// SPDX-License-Identifier: GPL-3.0-only

import type { ApiDraft, ApiMessage, ApiThreadInfo } from '../../api/types';
import type { TabThread, Thread, ThreadId } from '../../types';
import type { GlobalState, TabState } from '../types';

import { mapValues } from '../../util/iteratees';
import { type MessageIdMap, remapMessageId } from '../../util/keys/messageIdRemap';
import { updateMessageStore } from './messages';
import { updateTabState } from './tabs';

const CHAT_FIELDS = ['chatId', 'fromChatId', 'loadingChatId'];
const ID_FIELDS = ['messageId', 'loadingMessageId'];
const THREAD_FIELD = 'threadId';
const ID_LIST_FIELD = 'messageIds';
// Deep enough for `audioPlayer.activeItem` and the origins of modals
const MAX_TAB_DEPTH = 3;

// Every place that holds ids of the chat's messages changes in one update, so no render sees both numberings. A
// message keeps its first id in `previousLocalId`, like one that has just been sent, so its element stays, and the
// message list finds the scroll anchor through `formerIds` in the same frame.
export function remapMessageIds<T extends GlobalState>(global: T, chatId: string, idMap: MessageIdMap): T {
  // A thread is known by its first message, and a topic by an id of its own
  const threadIdMap = global.chats.byId[chatId]?.isForum ? {} : idMap;
  const store = global.messages.byChatId[chatId];
  if (store) {
    global = updateMessageStore(global, chatId, {
      byId: Object.fromEntries(Object.values(store.byId).map((message) => {
        const newMessage = remapMessage(message, idMap);
        return [newMessage.id, newMessage];
      })),
      summaryById: remapKeys(store.summaryById, idMap),
      threadsById: remapThreadKeys(
        mapValues(store.threadsById, (thread) => remapThread(thread, idMap, threadIdMap)), threadIdMap,
      ),
    });
  }

  const linkedChatId = global.chats.fullInfoById[chatId]?.linkedChatId;
  const linkedStore = linkedChatId ? global.messages.byChatId[linkedChatId] : undefined;
  if (linkedStore) {
    global = updateMessageStore(global, linkedChatId!, {
      threadsById: mapValues(linkedStore.threadsById, (thread) => remapThreadOrigin(thread, chatId, idMap)),
    });
  }

  const { all, saved } = global.chats.lastMessageIds;
  const { playbackByChatId } = global.messages;
  const { byChatId: translationsByChatId } = global.translations;
  global = {
    ...global,
    chats: {
      ...global.chats,
      lastMessageIds: {
        all: all && updateChatEntry(all, chatId, (id) => remapMessageId(idMap, id)),
        saved: saved && updateChatEntry(saved, chatId, (id) => remapMessageId(idMap, id)),
      },
    },
    messages: {
      ...global.messages,
      playbackByChatId: updateChatEntry(playbackByChatId, chatId, ({ byId }) => ({ byId: remapKeys(byId, idMap) })),
    },
    translations: {
      ...global.translations,
      byChatId: updateChatEntry(translationsByChatId, chatId, ({ byLangCode }) => ({
        byLangCode: mapValues(byLangCode, (byId) => remapKeys(byId, idMap)),
      })),
    },
  };

  Object.values(global.byTabId).forEach((tabState) => {
    global = updateTabState(global, {
      ...remapReferences(tabState, chatId, idMap, threadIdMap) as TabState,
      messageLists: tabState.messageLists.map((list) => (
        list.chatId === chatId ? { ...list, threadId: remapThreadId(list.threadId, threadIdMap) } : list
      )),
      tabThreads: updateChatEntry(tabState.tabThreads, chatId, (threads) => remapThreadKeys(
        mapValues(threads, (thread): TabThread => ({
          ...thread,
          viewportIds: remapList(thread.viewportIds, idMap),
          replyStack: remapList(thread.replyStack, idMap),
        })),
        threadIdMap,
      )),
    }, tabState.id);
  });

  return global;
}

function remapMessage(message: ApiMessage, idMap: MessageIdMap): ApiMessage {
  const { id, replyInfo } = message;

  return {
    ...message,
    id: remapMessageId(idMap, id),
    previousLocalId: message.previousLocalId || id,
    formerIds: [...(message.formerIds || []), id],
    replyInfo: replyInfo?.type === 'message' && !replyInfo.replyToPeerId ? {
      ...replyInfo,
      replyToMsgId: remapOptional(replyInfo.replyToMsgId, idMap),
      replyToTopId: remapOptional(replyInfo.replyToTopId, idMap),
    } : replyInfo,
  };
}

function remapThread(thread: Thread, idMap: MessageIdMap, threadIdMap: MessageIdMap): Thread {
  const { localState, threadInfo, readState } = thread;

  return {
    localState: {
      ...localState,
      lastViewportIds: remapList(localState.lastViewportIds, idMap),
      listedIds: remapList(localState.listedIds, idMap),
      outlyingLists: localState.outlyingLists?.map((list) => remapList(list, idMap)!),
      pinnedIds: remapList(localState.pinnedIds, idMap),
      firstMessageId: remapOptional(localState.firstMessageId, idMap),
      editingId: remapOptional(localState.editingId, idMap),
      draft: localState.draft && remapDraft(localState.draft, idMap),
    },
    threadInfo: threadInfo && remapThreadInfo(threadInfo, idMap, threadIdMap),
    readState: readState && {
      ...readState,
      lastReadInboxMessageId: remapOptional(readState.lastReadInboxMessageId, idMap),
      lastReadOutboxMessageId: remapOptional(readState.lastReadOutboxMessageId, idMap),
      unreadMentions: remapList(readState.unreadMentions, idMap),
      unreadReactions: remapList(readState.unreadReactions, idMap),
      unreadPollVotes: remapList(readState.unreadPollVotes, idMap),
    },
  };
}

function remapThreadInfo(info: ApiThreadInfo, idMap: MessageIdMap, threadIdMap: MessageIdMap): ApiThreadInfo {
  const lastMessageId = remapOptional(info.lastMessageId, idMap);

  return info.isCommentsInfo
    ? { ...info, lastMessageId, originMessageId: remapMessageId(idMap, info.originMessageId) }
    : { ...info, lastMessageId, threadId: remapThreadId(info.threadId, threadIdMap) };
}

// The comments of a post are a thread of the linked group that names the post
function remapThreadOrigin(thread: Thread, channelId: string, idMap: MessageIdMap): Thread {
  const { threadInfo } = thread;
  if (!threadInfo || threadInfo.isCommentsInfo || threadInfo.fromChannelId !== channelId) return thread;

  return { ...thread, threadInfo: { ...threadInfo, fromMessageId: remapOptional(threadInfo.fromMessageId, idMap) } };
}

function remapDraft(draft: ApiDraft, idMap: MessageIdMap): ApiDraft {
  const { replyInfo } = draft;
  if (replyInfo?.type !== 'message' || replyInfo.replyToPeerId) return draft;

  return { ...draft, replyInfo: { ...replyInfo, replyToMsgId: remapMessageId(idMap, replyInfo.replyToMsgId) } };
}

// Modals, the player, the viewer and the selection name a message by a chat id and a message id side by side
function remapReferences(
  value: unknown, chatId: string, idMap: MessageIdMap, threadIdMap: MessageIdMap, depth = 0,
): unknown {
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) return value;

  const source = value as Record<string, unknown>;
  const isOfChat = CHAT_FIELDS.some((field) => source[field] === chatId);
  let result = source;

  Object.entries(source).forEach(([key, item]) => {
    let newItem = item;
    if (isOfChat && ID_FIELDS.includes(key) && typeof item === 'number') {
      newItem = remapMessageId(idMap, item);
    } else if (isOfChat && key === THREAD_FIELD) {
      newItem = remapThreadId(item as ThreadId, threadIdMap);
    } else if (isOfChat && key === ID_LIST_FIELD && Array.isArray(item)) {
      newItem = remapList(item, idMap);
    } else if (depth < MAX_TAB_DEPTH) {
      newItem = remapReferences(item, chatId, idMap, threadIdMap, depth + 1);
    }

    if (newItem !== item) result = { ...result, [key]: newItem };
  });

  return result;
}

function updateChatEntry<V>(byChatId: Record<string, V>, chatId: string, update: (value: V) => V) {
  const value = byChatId[chatId];
  return value !== undefined ? { ...byChatId, [chatId]: update(value) } : byChatId;
}

function remapKeys<V>(byId: Record<number, V>, idMap: MessageIdMap): Record<number, V> {
  return Object.fromEntries(Object.entries(byId).map(([id, value]) => [remapMessageId(idMap, Number(id)), value]));
}

function remapThreadKeys<V>(byId: Record<ThreadId, V>, idMap: MessageIdMap): Record<ThreadId, V> {
  return Object.fromEntries(Object.entries(byId).map(([id, value]) => {
    const messageId = Number(id);
    return [messageId in idMap ? remapMessageId(idMap, messageId) : id, value];
  }));
}

function remapThreadId(threadId: ThreadId, idMap: MessageIdMap) {
  return typeof threadId === 'number' ? remapMessageId(idMap, threadId) : threadId;
}

function remapList(ids: number[] | undefined, idMap: MessageIdMap) {
  return ids?.map((id) => remapMessageId(idMap, id));
}

function remapOptional(id: number | undefined, idMap: MessageIdMap) {
  return id !== undefined ? remapMessageId(idMap, id) : undefined;
}
