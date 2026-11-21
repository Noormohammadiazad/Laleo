// SPDX-License-Identifier: GPL-3.0-only

import type { ChatListEntry, PeerRef } from '@laleo/protocol';

import type {
  ApiChat, ApiChatMember, ApiChatReactions, ApiPeerNotifySettings, ApiThreadInfo,
} from '../../api/types';
import type { NormalizeContext } from '../normalize/context';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';
import { MAIN_THREAD_ID } from '../../api/types';

import { ALL_FOLDER_ID, ARCHIVED_FOLDER_ID } from '../../config';
import { reportError } from '../errors';
import { getPeerKey } from '../identity';
import { deliverMessageEntities, learnMessages, learnReferences } from '../messages';
import { buildApiWritingStyle } from '../normalize/language';
import { buildApiDraft, buildApiMessage, buildThreadReadState } from '../normalize/messages';
import {
  buildApiChat, buildApiChatFolder, buildApiNotifySettings, buildApiUserStatuses, buildPeerLookup,
} from '../normalize/peers';
import { buildApiChatMember } from '../normalize/rights';
import {
  buildDeliveredUsers, deliverPeers, markPeersDelivered, requirePeerRef,
} from '../runtime';
import { announceGroupCall } from './groupCalls';
import { buildInviteUrl } from './management';

const MANAGED_MEMBERS_LIMIT = 200;
// Any reaction the backend offers (`ReactionsPort`)
const ALL_REACTIONS: ApiChatReactions = { type: 'all' };

export const CHAT_METHODS = {
  // The UI pages with offsets taken from the previous page's last chat; the adapter pages with cursors. The
  // runtime remembers which cursor follows which chat, and an offset it does not know starts from the top.
  async fetchChats(runtime, {
    limit, offsetPeer, archived, withPinned,
  }) {
    const { context } = runtime;
    const listKey = archived ? 'archived' : 'main';
    const cursor = offsetPeer ? runtime.cursors.get(`${listKey}:${offsetPeer.id}`) : undefined;
    const page = await runtime.adapter.chats.list({ isArchived: archived, cursor, limit });

    const lookup = buildPeerLookup(page.users);
    const chatsByKey = new Map(page.chats?.map((chat) => [getPeerKey(chat.ref), chat]));
    const pinned = cursor ? [] : page.pinned || [];
    const entries = [...pinned, ...page.items];
    const lastEntry = page.items[page.items.length - 1];
    const lastMessage = lastEntry?.lastMessage;
    const isFullyLoaded = !page.next;

    if (page.next && lastEntry) {
      runtime.cursors.set(`${listKey}:${context.identity.toEngineId(lastEntry.chat)}`, page.next);
    }

    const messages = entries.map(({ lastMessage: message }) => message).filter(Boolean);
    await learnMessages(runtime, messages, { kind: 'latest' });
    deliverMessageEntities(runtime, messages);
    await Promise.all(entries.map(({ chat, read, draft }) => learnReferences(runtime, chat, [
      read.lastReadInboxId, read.lastReadOutboxId, draft?.replyTo, ...read.unreadMentionIds || [],
      ...read.unreadReactionIds || [],
    ])));

    const users = buildDeliveredUsers(runtime, page.users);
    markPeersDelivered(runtime, entries.map(({ chat }) => context.identity.toEngineId(chat)));

    return {
      chatIds: entries.map(({ chat }) => context.identity.toEngineId(chat)),
      chats: entries.map((entry) => ({
        ...buildApiChat(context, chatsByKey.get(getPeerKey(entry.chat)) || { ref: entry.chat }, lookup),
        folderId: entry.isArchived ? ARCHIVED_FOLDER_ID : undefined,
        isListed: true,
      })),
      users,
      userStatusesById: buildApiUserStatuses(context, page.users || []),
      draftsById: Object.fromEntries(entries.filter(({ draft }) => draft).map(({ chat, draft }) => [
        context.identity.toEngineId(chat), buildApiDraft(context, chat, draft!),
      ])),
      aiStylesById: Object.fromEntries(entries.filter((entry) => entry.writingStyle).map(({ chat, writingStyle }) => [
        context.identity.toEngineId(chat), buildApiWritingStyle(writingStyle!),
      ])),
      orderedPinnedIds: withPinned ? pinned.map(({ chat }) => context.identity.toEngineId(chat)) : undefined,
      totalChatCount: page.total ?? entries.length,
      lastMessageByChatId: Object.fromEntries(messages.map((message) => [
        context.identity.toEngineId(message.ref.chat), context.ordering.toOrdinal(message.ref.chat, message.ref.id)!,
      ])),
      messages: messages.map((message) => buildApiMessage(context, message)),
      notifyExceptionById: buildNotifyExceptions(runtime, entries),
      nextOffsetId: !isFullyLoaded && lastMessage
        ? context.ordering.toOrdinal(lastMessage.ref.chat, lastMessage.ref.id) : undefined,
      nextOffsetPeerId: !isFullyLoaded && lastEntry ? context.identity.toEngineId(lastEntry.chat) : undefined,
      nextOffsetDate: !isFullyLoaded ? lastMessage?.date : undefined,
      isFullyLoaded: isFullyLoaded ? true as const : undefined,
      threadReadStatesById: Object.fromEntries(entries.map(({ chat, read, lastMessage: message }) => [
        context.identity.toEngineId(chat), buildThreadReadState(context, chat, read, message),
      ])),
      threadInfos: entries.map(({ chat, lastMessage: message }): ApiThreadInfo => ({
        isCommentsInfo: false,
        chatId: context.identity.toEngineId(chat),
        threadId: MAIN_THREAD_ID,
        lastMessageId: message && context.ordering.toOrdinal(chat, message.ref.id),
      })),
    };
  },

  async fetchChatFolders(runtime) {
    const folders = await runtime.adapter.folders?.list() || [];
    const apiFolders = folders.map((folder) => buildApiChatFolder(
      runtime.context, Number(runtime.folderIds.toRaw(folder.id)), folder,
    ));
    runtime.deliveredFolderIds = apiFolders.map(({ id }) => id);

    return {
      byId: Object.fromEntries(apiFolders.map((folder) => [folder.id, folder])),
      orderedIds: [ALL_FOLDER_ID, ...apiFolders.map(({ id }) => id)],
      areTagsEnabled: await runtime.adapter.folders?.tags?.isOn() || undefined,
    };
  },

  // Plain and domain handles alike; the backend decides which ones name a peer
  async getChatByUsername(runtime, username) {
    const { context } = runtime;
    const result = await runtime.adapter.peers.resolve(username);
    if (!result) return undefined;

    const { peer } = result;
    const chat = peer.kind === 'user' ? { ref: peer }
      : result.chats?.find(({ ref }) => getPeerKey(ref) === getPeerKey(peer));
    if (!chat) return undefined;

    const users = buildDeliveredUsers(runtime, result.users);
    markPeersDelivered(runtime, [context.identity.toEngineId(peer)]);
    return {
      chat: buildApiChat(context, chat, buildPeerLookup(result.users)),
      user: peer.kind === 'user' ? users.find(({ id }) => id === context.identity.toEngineId(peer)) : undefined,
    };
  },

  async fetchFullChat(runtime, chat) {
    const { context } = runtime;
    const full = await runtime.adapter.chats.full(requirePeerRef(runtime, chat.id));
    if (!full) return undefined;

    deliverPeers(runtime, full.users, full.chats);
    if (full.callId !== undefined) {
      void announceGroupCall(runtime, full.callId).catch((err) => reportError(runtime, err));
    }
    const lookup = buildPeerLookup(full.users);
    const members = full.members?.map((member) => buildApiChatMember(context, member));
    const { admins, banned } = await fetchManagedMembers(runtime, chat);
    const adminMembers = admins || members?.filter(({ isAdmin }) => isAdmin);
    const memberUsers = full.members?.map(({ user }) => lookup.get(getPeerKey(user))).filter(Boolean) || [];

    return {
      fullInfo: {
        about: full.about,
        members,
        adminMembersById: adminMembers && Object.fromEntries(adminMembers.map((member) => [member.userId, member])),
        kickedMembers: banned,
        canViewMembers: Boolean(members),
        onlineCount: full.members && memberUsers.filter(({ presence }) => presence?.state === 'online').length,
        enabledReactions: context.capabilities.reactions ? buildApiChatReactions(full.reactions) : undefined,
        inviteLink: full.inviteHash !== undefined ? buildInviteUrl(runtime, full.inviteHash) : undefined,
        requestsPending: full.pendingRequests,
        linkedChatId: full.linkedChat && context.capabilities.comments
          ? context.identity.toEngineId(full.linkedChat) : undefined,
        sendAsId: buildSenderId(context, full.sender),
        isTranslationDisabled: context.capabilities.translation?.chatSwitch && full.isTranslationOff,
        isPreHistoryHidden: full.isHistoryHidden,
        areParticipantsHidden: full.areMembersHidden,
        canViewStatistics: context.capabilities.statistics ? full.canViewStatistics : undefined,
        slowMode: full.slowModeSeconds ? { seconds: full.slowModeSeconds } : undefined,
        groupCallId: context.capabilities.groupCalls ? full.callId : undefined,
        hasPinnedStories: Boolean(context.capabilities.stories?.kept && full.hasKeptStories),
        starGiftCount: context.capabilities.gifts ? full.giftCount : undefined,
      },
      chats: [],
      userStatusesById: buildApiUserStatuses(context, memberUsers),
      membersCount: chat.membersCount,
    };
  },

  fetchJoinedCommunities: () => Promise.resolve({ communities: [] }),
  fetchChatThemes: () => Promise.resolve({ chatThemes: [] }),

  // Saved messages are notes only: no chat has messages saved from it
  fetchSavedChats: () => Promise.resolve({
    chatIds: [],
    chats: [],
    users: [],
    userStatusesById: {},
    draftsById: {},
    orderedPinnedIds: [],
    totalChatCount: 0,
    lastMessageByChatId: {},
    messages: [],
    notifyExceptionById: {},
    isFullyLoaded: true as const,
    threadInfos: [],
  }),
} satisfies RuntimeMethods;

// Those who run a large group or channel see its admins and the people banned from it
async function fetchManagedMembers(
  runtime: Runtime, chat: ApiChat,
): Promise<{ admins?: ApiChatMember[]; banned?: ApiChatMember[] }> {
  const { management } = runtime.adapter;
  if (!management || !(chat.isOwner || chat.adminRights) || chat.type === 'chatTypeBasicGroup') return {};

  const ref = requirePeerRef(runtime, chat.id);
  const [admins, banned] = await Promise.all((['admins', 'banned'] as const).map(async (filter) => {
    const page = await management.members(ref, { filter, limit: MANAGED_MEMBERS_LIMIT });
    deliverPeers(runtime, page.users, page.chats);
    return page.items.map((member) => buildApiChatMember(runtime.context, member));
  }));
  return { admins, banned };
}

function buildApiChatReactions(emojis?: string[]): ApiChatReactions | undefined {
  if (!emojis) return ALL_REACTIONS;
  return emojis.length ? {
    type: 'some', allowed: emojis.map((emoticon) => ({ type: 'emoji', emoticon })),
  } : undefined;
}

function buildNotifyExceptions(runtime: Runtime, entries: ChatListEntry[]) {
  return Object.fromEntries(entries.filter(({ notify }) => notify).map(({ chat, notify }) => [
    runtime.context.identity.toEngineId(chat), buildApiNotifySettings(notify!),
  ])) as Record<string, ApiPeerNotifySettings>;
}

// Without a choice of the user, they write as themselves
function buildSenderId({ capabilities, identity, selfRef }: NormalizeContext, sender: PeerRef | undefined) {
  const ref = sender ?? selfRef;
  return capabilities.messaging.sendAs && ref ? identity.toEngineId(ref) : undefined;
}
