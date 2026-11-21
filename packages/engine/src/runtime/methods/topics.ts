// SPDX-License-Identifier: GPL-3.0-only

import type {
  Page, PeerRef, ProtocolMessage, Topic,
} from '@laleo/protocol';

import type { ApiDraft, ApiMessage, ApiThreadInfo } from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { withErrorReports } from '../errors';
import { buildApiMessages, learnReferences } from '../messages';
import { buildThreadReadState } from '../normalize/messages';
import { buildApiTopicWithState } from '../normalize/threads';
import {
  deliverPeers, requirePeerRef, requireThread,
} from '../runtime';
import { requireMessage } from './messageActions';

const TOPICS_LIMIT = 20;

export const TOPIC_METHODS = {
  async fetchTopics(runtime, {
    chat, query, offsetTopicId, limit = TOPICS_LIMIT,
  }) {
    const ref = requirePeerRef(runtime, chat.id);
    const listKey = `topics:${chat.id}:${query || ''}`;
    const page = await runtime.adapter.topics?.list(ref, {
      text: query || undefined,
      cursor: offsetTopicId ? runtime.cursors.get(`${listKey}:${offsetTopicId}`) : undefined,
      limit,
    });
    if (!page) return undefined;

    const messages = await buildTopicMessages(runtime, ref, page);
    const topics = page.items.map((topic) => buildApiTopicWithState(runtime.context, ref, topic));
    const lastTopic = topics[topics.length - 1];
    if (page.next && lastTopic) runtime.cursors.set(`${listKey}:${lastTopic.topic.id}`, page.next);

    return {
      topics,
      messages,
      count: page.total ?? topics.length,
      draftsById: {} satisfies Record<number, ApiDraft>,
    };
  },

  async fetchTopicById(runtime, { chat, topicId }) {
    const ref = requirePeerRef(runtime, chat.id);
    const page = await runtime.adapter.topics?.byIds(ref, [requireThread(runtime, ref, topicId)!]);
    if (!page?.items.length) return undefined;

    const messages = await buildTopicMessages(runtime, ref, page);
    return { topic: buildApiTopicWithState(runtime.context, ref, page.items[0]), messages };
  },

  // The comments of a post, or a thread of the group that holds them
  async fetchDiscussionMessage(runtime, { chat, messageId }) {
    const { context } = runtime;
    const result = await runtime.adapter.comments?.open(requireMessage(runtime, chat, messageId));
    if (!result?.root.length) return undefined;

    const { root, read, lastMessage, total } = result;
    deliverPeers(runtime, result.users, result.chats);
    const topMessages = await buildApiMessages(runtime, root);
    const messages = lastMessage ? [...topMessages, ...await buildApiMessages(runtime, [lastMessage])] : topMessages;
    await learnReferences(runtime, result.chat, [read.lastReadInboxId, read.lastReadOutboxId]);

    const chatId = context.identity.toEngineId(result.chat);
    const threadId = Math.min(...topMessages.map(({ id }) => id));
    const lastMessageId = lastMessage && context.ordering.toOrdinal(result.chat, lastMessage.ref.id);
    const threadInfo: ApiThreadInfo = {
      isCommentsInfo: false,
      chatId,
      threadId,
      fromChannelId: chat.type === 'chatTypeChannel' ? chat.id : undefined,
      fromMessageId: chat.type === 'chatTypeChannel' ? messageId : undefined,
      messagesCount: total,
      lastMessageId,
    };

    return {
      messages,
      topMessages,
      threadId,
      threadReadState: buildThreadReadState(context, result.chat, read, lastMessage),
      threadInfo,
      lastMessageId,
      chatId,
      firstMessageId: threadId,
    };
  },

  ...withErrorReports({
    async createTopic(runtime, {
      chat, title, iconColor, iconEmojiId,
    }) {
      const ref = requirePeerRef(runtime, chat.id);
      const topic = await runtime.adapter.topics?.create(ref, {
        title, iconColor, icon: iconEmojiId ? runtime.context.media.toRef(iconEmojiId) : undefined,
      });
      return topic && runtime.context.threads.toThreadId(ref, topic.id);
    },

    async editTopic(runtime, {
      chat, topicId, title, iconEmojiId, isClosed, isHidden,
    }) {
      const ref = requirePeerRef(runtime, chat.id);
      await runtime.adapter.topics?.edit(ref, requireThread(runtime, ref, topicId)!, {
        title, icon: iconEmojiId ? runtime.context.media.toRef(iconEmojiId) : undefined, isClosed, isHidden,
      });
      return true as const;
    },

    async deleteTopic(runtime, { chat, topicId }) {
      const ref = requirePeerRef(runtime, chat.id);
      await runtime.adapter.topics?.delete(ref, requireThread(runtime, ref, topicId)!);
    },

    async togglePinnedTopic(runtime, { chat, topicId, isPinned }) {
      const ref = requirePeerRef(runtime, chat.id);
      await runtime.adapter.topics?.setPinned(ref, requireThread(runtime, ref, topicId)!, isPinned);
      return true as const;
    },

    async updateTopicMutedState(runtime, { chat, topicId, mutedUntil }) {
      const ref = requirePeerRef(runtime, chat.id);
      await runtime.adapter.topics?.setNotify?.(ref, requireThread(runtime, ref, topicId)!, { mutedUntil });
    },

    async toggleForum(runtime, { chat, isEnabled }) {
      await runtime.adapter.topics?.setEnabled?.(requirePeerRef(runtime, chat.id), isEnabled);
      return true as const;
    },
  } satisfies RuntimeMethods),
} satisfies RuntimeMethods;

// The last messages of topics, once the runtime knows everything the topics refer to
async function buildTopicMessages(
  runtime: Runtime, chat: PeerRef, page: Page<Topic>,
): Promise<ApiMessage[]> {
  deliverPeers(runtime, page.users, page.chats);
  const messages = page.items.map(({ lastMessage }) => lastMessage).filter(Boolean) satisfies ProtocolMessage[];
  await learnReferences(runtime, chat, page.items.flatMap(({ read }) => [
    read.lastReadInboxId, read.lastReadOutboxId, ...read.unreadMentionIds || [],
  ]));
  return buildApiMessages(runtime, messages);
}
