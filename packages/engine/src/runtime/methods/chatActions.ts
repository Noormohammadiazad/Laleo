// SPDX-License-Identifier: GPL-3.0-only

import type { ChatListEntry, ChatListPage } from '@laleo/protocol';

import type { ApiMessage } from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';
import { MAIN_THREAD_ID } from '../../api/types';

import { ARCHIVED_FOLDER_ID } from '../../config';
import { withErrorReports } from '../errors';
import { getPeerKey } from '../identity';
import { buildApiMessages, learnReferences } from '../messages';
import { buildThreadReadState } from '../normalize/messages';
import {
  buildApiChat, buildApiNotifySettings, buildFolderEdit, buildPeerLookup,
} from '../normalize/peers';
import {
  buildDeliveredUsers, deliverPeers, markPeersDelivered, requirePeerRef, requireUserRef,
} from '../runtime';

// One page of the list is enough for the pinned chats, which only the first page has
const PINNED_PAGE_LIMIT = 1;

// What the user does with chats in the list, and with folders
export const CHAT_ACTION_METHODS = {
  // Opens a direct chat that is not in the list
  async fetchChat(runtime, { type, user }) {
    const { selfRef, supportRef, identity } = runtime.context;
    const ref = type === 'self' ? selfRef : type === 'support' ? supportRef : undefined;
    const id = ref ? identity.toEngineId(ref) : user?.id;
    if (id === undefined) return undefined;

    await updateChat(runtime, id);
    return { chatId: id };
  },

  async requestChatUpdate(runtime, { chat, noLastMessage }) {
    await updateChat(runtime, chat.id, noLastMessage);
    return undefined;
  },

  async fetchPinnedDialogs(runtime, { listType }) {
    if (listType === 'saved') return undefined;

    const page = await runtime.adapter.chats.list({
      isArchived: listType === 'archived' ? true : undefined, limit: PINNED_PAGE_LIMIT,
    });
    const pinned = page.pinned || [];
    return {
      dialogIds: pinned.map(({ chat }) => runtime.context.identity.toEngineId(chat)),
      ...await buildEntries(runtime, page, pinned),
      users: buildDeliveredUsers(runtime, page.users),
    };
  },

  async fetchSendAs(runtime, { chat, isForPaidReactions }) {
    const result = isForPaidReactions ? undefined
      : await runtime.adapter.messages.senders?.list(requirePeerRef(runtime, chat.id));
    // With nobody else to write as, the composer has no picker
    if (!result || result.peers.length < 2) return [];

    deliverPeers(runtime, result.users, result.chats);
    return result.peers.map((peer) => ({ id: runtime.context.identity.toEngineId(peer) }));
  },

  ...withErrorReports({
    async toggleChatPinned(runtime, { chat, shouldBePinned }) {
      await runtime.adapter.chats.setPinned?.(requirePeerRef(runtime, chat.id), shouldBePinned);
    },

    async toggleChatArchived(runtime, { chat, folderId }) {
      await runtime.adapter.chats.setArchived?.(requirePeerRef(runtime, chat.id), folderId === ARCHIVED_FOLDER_ID);
      return true as const;
    },

    async updateChatNotifySettings(runtime, { chat, settings }) {
      await runtime.adapter.chats.setNotify?.(requirePeerRef(runtime, chat.id), settings);
    },

    async toggleDialogUnread(runtime, { chat, hasUnreadMark }) {
      await runtime.adapter.chats.setUnreadMark?.(requirePeerRef(runtime, chat.id), Boolean(hasUnreadMark));
    },

    async setHistoryTtl(runtime, { peer, period }) {
      await runtime.adapter.messages.autoDelete?.set(requirePeerRef(runtime, peer.id), period);
      runtime.emitUpdate({ '@type': 'updatePeerHistoryTtl', id: peer.id, ttlPeriod: period || undefined });
      return true as const;
    },

    async toggleNoForwards(runtime, { user, isEnabled }) {
      await runtime.adapter.chats.setProtected?.(requireUserRef(runtime, user.id), isEnabled);
      return true as const;
    },

    async togglePeerTranslations(runtime, { chat, isEnabled }) {
      await runtime.adapter.translation?.setOffered?.(requirePeerRef(runtime, chat.id), isEnabled);
      return true;
    },

    async saveDefaultSendAs(runtime, { chat, sendAs }) {
      await runtime.adapter.messages.senders?.setDefault(
        requirePeerRef(runtime, chat.id), requirePeerRef(runtime, sendAs.id),
      );
      return true;
    },

    // The UI numbers a new folder itself
    async editChatFolder(runtime, { id, folderUpdate }) {
      const folder = buildFolderEdit(runtime.context, folderUpdate);
      const { folders } = runtime.adapter;
      const nativeId = runtime.folderIds.toNative(BigInt(id));
      if (nativeId !== undefined) {
        await folders?.edit?.(nativeId, folder);
        return;
      }

      const creation = folders?.create?.(folder).then((created) => runtime.folderIds.assign(created.id, BigInt(id)));
      runtime.folderCreation = creation?.catch(() => undefined);
      await creation;
    },

    async deleteChatFolder(runtime, id) {
      const nativeId = runtime.folderIds.toNative(BigInt(id));
      if (nativeId !== undefined) await runtime.adapter.folders?.delete?.(nativeId);
    },

    async sortChatFolders(runtime, ids) {
      // The list of all chats takes part in the order as id 0, and always leads for the backend
      const nativeIds = ids.map((id) => runtime.folderIds.toNative(BigInt(id))).filter(Boolean);
      await runtime.adapter.folders?.reorder?.(nativeIds);
      return true;
    },
  } satisfies RuntimeMethods),
} satisfies RuntimeMethods;

// Sends one chat to the UI again, with its place in the list
async function updateChat(runtime: Runtime, chatId: string, noLastMessage?: boolean) {
  const { adapter, context } = runtime;
  const ref = requirePeerRef(runtime, chatId);
  const page = await adapter.chats.entry?.(ref);
  const entry = page?.items[0];
  if (page && entry) {
    await emitChatEntry(runtime, entry, page, noLastMessage);
    return;
  }

  // A direct chat with nobody's message in it yet
  if (ref.kind !== 'user') return;

  const users = await adapter.peers.users([{ kind: 'user', id: ref.id }]);
  deliverPeers(runtime, users);
  emitMainThread(runtime, chatId);
  runtime.emitUpdate({
    '@type': 'updateChat',
    id: chatId,
    chat: buildApiChat(context, { ref }, buildPeerLookup(users)),
    noTopChatsRequest: true,
  });
}

// The store keeps the message list of a chat in its main thread
function emitMainThread(runtime: Runtime, chatId: string, lastMessageId?: number) {
  runtime.emitUpdate({
    '@type': 'updateThreadInfo',
    threadInfo: {
      isCommentsInfo: false, chatId, threadId: MAIN_THREAD_ID, lastMessageId,
    },
  });
}

export async function emitChatEntry(
  runtime: Runtime, entry: ChatListEntry, page: Pick<ChatListPage, 'users' | 'chats'>, noLastMessage?: boolean,
) {
  const { context, emitUpdate } = runtime;
  const { messages, chats: [chat] } = await buildEntries(runtime, page, [entry]);
  deliverPeers(runtime, page.users, page.chats?.filter(({ ref }) => getPeerKey(ref) !== getPeerKey(entry.chat)));
  markPeersDelivered(runtime, [chat.id]);

  emitMainThread(runtime, chat.id, messages[0]?.id);
  emitUpdate({
    '@type': 'updateChat',
    id: chat.id,
    chat,
    readState: buildThreadReadState(context, entry.chat, entry.read, entry.lastMessage),
    noTopChatsRequest: true,
  });
  if (entry.notify) {
    emitUpdate({
      '@type': 'updateChatNotifySettings', chatId: chat.id, settings: buildApiNotifySettings(entry.notify),
    });
  }
  if (messages.length && !noLastMessage) {
    emitUpdate({ '@type': 'updateChatLastMessage', id: chat.id, lastMessage: messages[0] });
  }
}

async function buildEntries(
  runtime: Runtime, { users, chats }: Pick<ChatListPage, 'users' | 'chats'>, entries: ChatListEntry[],
) {
  const { context } = runtime;
  const chatsByKey = new Map(chats?.map((chat) => [getPeerKey(chat.ref), chat]));
  const lookup = buildPeerLookup(users);
  const apiChats = entries.map((entry) => ({
    ...buildApiChat(context, chatsByKey.get(getPeerKey(entry.chat)) || { ref: entry.chat }, lookup),
    folderId: entry.isArchived ? ARCHIVED_FOLDER_ID : undefined,
    isListed: true,
  }));
  const messages: ApiMessage[] = await buildApiMessages(
    runtime, entries.map(({ lastMessage }) => lastMessage).filter(Boolean), { kind: 'latest' },
  );
  await Promise.all(entries.map(({ chat, read }) => learnReferences(runtime, chat, [
    read.lastReadInboxId, read.lastReadOutboxId, ...read.unreadMentionIds || [], ...read.unreadReactionIds || [],
  ])));

  return { chats: apiChats, messages };
}
