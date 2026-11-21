// SPDX-License-Identifier: GPL-3.0-only

import type {
  HistoryQuery, Page, PeerRef, ProtocolMessage, SendRequest, SharedMediaKind, TypingAction,
} from '@laleo/protocol';

import type { SearchResults } from '../../api/engine/methods';
import type { ApiInputReplyInfo, ApiPeer, ApiSendMessageAction } from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { PLAYLIST_NEWEST_ANCHOR_ID, PLAYLIST_OLDEST_ANCHOR_ID } from '../../config';
import { getErrorMessage } from '../errors';
import {
  buildApiMessages, buildApiScheduledMessages, buildDraft, learnReferences,
} from '../messages';
import { buildFormattedText } from '../normalize/text';
import {
  buildDeliveredUsers, deliverPeers, requirePeerRef, requireThread,
} from '../runtime';

const TYPING_ACTIONS: Partial<Record<ApiSendMessageAction['type'], TypingAction>> = {
  typing: 'typing',
  recordAudio: 'recordingVoice',
  recordRound: 'recordingVideo',
  chooseSticker: 'choosingSticker',
  cancel: 'cancel',
};

// The result types of a search in a chat that messages of the protocol can have
const SHARED_MEDIA_KINDS: Record<string, SharedMediaKind | undefined> = {
  media: 'media', gif: 'gifs', documents: 'documents', links: 'links', audio: 'audio', voice: 'voice',
};
const EMPTY_SEARCH_RESULTS: SearchResults = {
  messages: [], topics: [], userStatusesById: {}, totalCount: 0,
};

export const MESSAGE_METHODS = {
  // The UI asks for `limit` messages around `offsetId`, `-addOffset` of them at or after it, the rest before it,
  // newest first. That is one window or two on the adapter's side.
  async fetchMessages(runtime, {
    chat, threadId, offsetId, addOffset = 0, limit,
  }) {
    const ref = requirePeerRef(runtime, chat.id);
    const thread = requireThread(runtime, ref, threadId);
    const anchor = offsetId ? runtime.context.ordering.toNativeId(ref, offsetId) : undefined;
    const newerCount = Math.min(Math.max(-addOffset, 0), limit);
    const pages = await fetchWindow((windowQuery) => runtime.adapter.messages.history(windowQuery), {
      chat: ref, thread, anchor, addOffset, limit,
    });

    // The pages meet at the anchor, so together they are one run. The messages of a thread are not one in their chat.
    const messages = pages.flatMap(({ items }) => items);
    const apiMessages = await buildApiMessages(runtime, messages, thread !== undefined ? undefined
      : anchor !== undefined ? { kind: newerCount ? 'after' : 'before', anchor } : { kind: 'latest' });
    pages.forEach((page) => deliverPeers(runtime, undefined, page.chats));

    return {
      messages: apiMessages,
      users: buildDeliveredUsers(runtime, dedupeUsers(pages)),
      chats: [],
      count: pages[0]?.total ?? messages.length,
      topics: [],
    };
  },

  async fetchMessagesById(runtime, { chat, messageIds }) {
    const page = await fetchByIds(runtime, chat.id, messageIds);
    return buildApiMessages(runtime, page.items);
  },

  async fetchMessage(runtime, { chat, messageId }) {
    const [message] = await buildApiMessages(runtime, (await fetchByIds(runtime, chat.id, [messageId])).items);
    return message ? { message } : 'MESSAGE_DELETED' as const;
  },

  async findFirstMessageIdAfterDate(runtime, { chat, timestamp }) {
    const { adapter, context } = runtime;
    const ref = await adapter.messages.atDate?.(requirePeerRef(runtime, chat.id), timestamp);
    if (!ref) return undefined;

    await learnReferences(runtime, ref.chat, [ref.id]);
    return context.ordering.toOrdinal(ref.chat, ref.id);
  },

  async searchMessagesInChat(runtime, {
    peer, type = 'text', query, threadId, offsetId, addOffset = 0, limit, fromPeer,
  }) {
    const { adapter, context } = runtime;
    const kind = SHARED_MEDIA_KINDS[type];
    if (!adapter.search || (type !== 'text' && !kind)) return EMPTY_SEARCH_RESULTS;

    const { search } = adapter;
    const ref = requirePeerRef(runtime, peer.id);
    const conditions = {
      thread: requireThread(runtime, ref, threadId),
      text: query || undefined,
      kind,
      sender: fromPeer && requirePeerRef(runtime, fromPeer.id),
    };
    const isFromNewest = !offsetId || offsetId === PLAYLIST_NEWEST_ANCHOR_ID;
    const pages = offsetId === PLAYLIST_OLDEST_ANCHOR_ID
      ? [await search.messages({
        ...conditions, chat: ref, direction: 'newer', limit,
      })]
      : await fetchWindow((windowQuery) => search.messages({ ...windowQuery, ...conditions }), {
        chat: ref,
        anchor: isFromNewest ? undefined : context.ordering.toNativeId(ref, offsetId),
        addOffset: isFromNewest ? 0 : addOffset,
        limit,
      });
    pages.forEach((page) => deliverPeers(runtime, page.users, page.chats));

    const messages = await buildApiMessages(runtime, pages.flatMap(({ items }) => items));
    return {
      ...EMPTY_SEARCH_RESULTS,
      messages,
      totalCount: pages[0]?.total ?? messages.length,
      nextOffsetId: messages[messages.length - 1]?.id,
    };
  },

  async fetchPinnedMessages(runtime, { chat, threadId }) {
    const ref = requirePeerRef(runtime, chat.id);
    const page = await runtime.adapter.messages.pinned?.(ref, requireThread(runtime, ref, threadId));
    deliverPeers(runtime, page?.users, page?.chats);
    return { messages: await buildApiMessages(runtime, page?.items || []) };
  },

  async markMessageListRead(runtime, { chat, threadId, maxId }) {
    const ref = requirePeerRef(runtime, chat.id);
    const upTo = maxId !== undefined ? runtime.context.ordering.toNativeId(ref, maxId) : undefined;
    await runtime.adapter.messages.markRead(ref, upTo, requireThread(runtime, ref, threadId));
  },

  markMessagesRead: () => Promise.resolve(),
  setOpenedChannelIds: () => undefined,

  async sendMessageAction(runtime, { peer, threadId, action }) {
    const typingAction = TYPING_ACTIONS[action.type];
    if (runtime.adapter.typing && typingAction) {
      const ref = requirePeerRef(runtime, peer.id);
      await runtime.adapter.typing.send(ref, typingAction, requireThread(runtime, ref, threadId));
    }

    return true;
  },

  sendMessageLocal: (runtime, params) => Promise.resolve(runtime.outbox.createLocal(params)!),

  async sendMessage(runtime, params, onProgress) {
    const { chat } = params;
    if (!chat) return;

    const localMessage = params.localMessage || runtime.outbox.createLocal(params)!;
    const clientId = runtime.outbox.track(localMessage);

    try {
      const chatRef = requirePeerRef(runtime, chat.id);
      const message = await runtime.adapter.messages.send({
        chat: chatRef,
        clientId,
        draft: await buildDraft(runtime, params, onProgress),
        ...buildReply(runtime, chatRef, params.replyInfo),
        albumId: params.groupedId,
        isSilent: params.isSilent ? true : undefined,
        sendAt: params.scheduledAt,
        repeatSeconds: params.scheduleRepeatPeriod,
        sendAs: getSender(runtime, params.sendAs),
      });
      const [apiMessage] = await (params.scheduledAt ? buildApiScheduledMessages(runtime, [message])
        : buildApiMessages(runtime, [message], { kind: 'latest' }));
      runtime.outbox.settle(clientId, apiMessage);
    } catch (err) {
      runtime.outbox.fail(clientId, getErrorMessage(err));
    }
  },

} satisfies RuntimeMethods;

// Whom a message is from when that can be chosen; the UI names the user themselves otherwise
export function getSender(runtime: Runtime, sendAs?: ApiPeer) {
  return sendAs && runtime.context.capabilities.messaging.sendAs ? requirePeerRef(runtime, sendAs.id) : undefined;
}

// One window next to the anchor, or two that meet at it, newest first
async function fetchWindow(
  fetchPage: (query: HistoryQuery) => Promise<Page<ProtocolMessage>>,
  { addOffset, ...query }: Pick<HistoryQuery, 'chat' | 'thread' | 'anchor' | 'limit'> & { addOffset: number },
) {
  const { anchor, limit } = query;
  if (anchor === undefined) {
    const page = await fetchPage({
      ...query, direction: 'older', limit: Math.max(limit + Math.min(addOffset, 0), 0),
    });
    return [{ ...page, items: page.items.slice(Math.max(addOffset, 0)) }];
  }

  const newerCount = Math.min(Math.max(-addOffset, 0), limit);
  const pages = await Promise.all([
    newerCount ? fetchPage({
      ...query, direction: 'newer', isAnchorIncluded: true, limit: newerCount,
    }) : undefined,
    limit > newerCount ? fetchPage({ ...query, direction: 'older', limit: limit - newerCount }) : undefined,
  ]);

  return pages.filter(Boolean);
}

async function fetchByIds(runtime: Runtime, chatId: string, ordinals: number[]) {
  const ref: PeerRef = requirePeerRef(runtime, chatId);
  const ids = ordinals.map((ordinal) => runtime.context.ordering.toNativeId(ref, ordinal)).filter(Boolean);
  const page = await runtime.adapter.messages.byIds(ref, ids);
  deliverPeers(runtime, page.users, page.chats);
  return page;
}

// The UI answers the first message of a thread when it only means the thread
function buildReply(
  runtime: Runtime, chat: PeerRef, replyInfo?: ApiInputReplyInfo,
): Pick<SendRequest, 'thread' | 'replyTo' | 'replyQuote' | 'replyToStory'> {
  const { context } = runtime;
  if (replyInfo?.type === 'story') {
    return { replyToStory: { peer: requirePeerRef(runtime, replyInfo.peerId), id: String(replyInfo.storyId) } };
  }
  if (replyInfo?.type !== 'message') return {};

  const { replyToMsgId, replyToTopId, quoteText } = replyInfo;
  return {
    thread: requireThread(runtime, chat, replyToTopId),
    replyTo: replyToMsgId !== replyToTopId ? context.ordering.toNativeId(chat, replyToMsgId) : undefined,
    replyQuote: quoteText && buildFormattedText(context, quoteText.text, quoteText.entities),
  };
}

function dedupeUsers(pages: Page<ProtocolMessage>[]) {
  const users = new Map(pages.flatMap((page) => page.users || []).map((user) => [user.ref.id, user]));
  return [...users.values()];
}
