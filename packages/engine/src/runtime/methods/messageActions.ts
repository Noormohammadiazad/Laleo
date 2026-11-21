// SPDX-License-Identifier: GPL-3.0-only

import type {
  DeletionScope, Draft, MessageRef, PeerRef, ProtocolMessage,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { ApiChat, ApiMessage } from '../../api/types';
import type { ThreadId } from '../../types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { getErrorMessage, reportError, withErrorReports } from '../errors';
import {
  buildApiMessages, buildApiScheduledMessages, buildDraft, learnMessages,
} from '../messages';
import { buildApiWebPage } from '../normalize/articles';
import { buildApiReaction, buildProtocolReaction } from '../normalize/messages';
import { buildApiPoll, buildTodoItems, buildTodoList } from '../normalize/polls';
import { buildFormattedText } from '../normalize/text';
import {
  buildDeliveredUsers, deliverPeers, requirePeerRef, requireThread,
} from '../runtime';
import { getSender } from './messages';

const REACTORS_LIMIT = 100;
const VOTERS_LIMIT = 50;

// What the user does with messages that are already there. Their results reach the UI as updates.
export const MESSAGE_ACTION_METHODS = {
  ...withErrorReports({
    async deleteMessages(runtime, { chat, messageIds, shouldDeleteForAll }) {
      const { ref, ids } = requireMessages(runtime, chat, messageIds);
      await runtime.adapter.messages.delete?.(ref, ids, getDeletionScope(runtime, chat, shouldDeleteForAll));
    },

    async deleteHistory(runtime, { chat, shouldDeleteForAll }) {
      const scope = getDeletionScope(runtime, chat, shouldDeleteForAll);
      await runtime.adapter.messages.clear?.(requirePeerRef(runtime, chat.id), scope, { shouldLeave: true });
    },

    async pinMessage(runtime, {
      chat, messageId, isUnpin, isSilent,
    }) {
      await runtime.adapter.messages.setPinned?.(requireMessage(runtime, chat, messageId), !isUnpin, { isSilent });
    },

    async unpinAllMessages(runtime, { chat, threadId }) {
      const ref = requirePeerRef(runtime, chat.id);
      await runtime.adapter.messages.unpinAll?.(ref, requireThread(runtime, ref, threadId));
    },

    async sendPollVote(runtime, { chat, messageId, options }) {
      const poll = await runtime.adapter.polls?.vote(requireMessage(runtime, chat, messageId), options);
      if (poll) emitPoll(runtime, poll);
    },

    async closePoll(runtime, { chat, messageId }) {
      const poll = await runtime.adapter.polls?.close(requireMessage(runtime, chat, messageId));
      if (poll) emitPoll(runtime, poll);
    },

    async appendPollAnswer(runtime, { chat, messageId, text }) {
      const poll = await runtime.adapter.polls?.addOption?.(requireMessage(runtime, chat, messageId), { text });
      if (poll) emitPoll(runtime, poll);
    },

    async loadPollOptionResults(runtime, {
      chat, messageId, option, offset, limit = VOTERS_LIMIT, shouldResetVoters,
    }) {
      const message = requireMessage(runtime, chat, messageId);
      const page = option !== undefined && await runtime.adapter.polls?.voters(message, {
        optionId: option, cursor: offset || undefined, limit,
      });
      if (!page) return undefined;

      deliverPeers(runtime, page.users, page.chats);
      return {
        count: page.total ?? page.items.length,
        votes: page.items.map(({ peer, votedAt }) => ({
          peerId: runtime.context.identity.toEngineId(peer), date: votedAt,
        })),
        nextOffset: page.next,
        shouldResetVoters,
      };
    },

    async editTodo(runtime, { chat, message, todo }) {
      await editContent(runtime, chat, message, { todo: buildTodoList(runtime.context, todo.todo) });
    },

    async appendTodoList(runtime, { chat, message, items }) {
      await runtime.adapter.todos?.add(
        requireMessage(runtime, chat, message.id), buildTodoItems(runtime.context, items),
      );
    },

    async toggleTodoCompleted(runtime, {
      chat, messageId, completedIds, incompletedIds,
    }) {
      await runtime.adapter.todos?.setDone(requireMessage(runtime, chat, messageId), {
        done: completedIds, reopened: incompletedIds,
      });
    },

    async sendReaction(runtime, { chat, messageId, reactions = [] }) {
      await runtime.adapter.reactions?.set(
        requireMessage(runtime, chat, messageId),
        reactions.map((reaction) => buildProtocolReaction(runtime.context, reaction)).filter(Boolean),
      );
      return true as const;
    },

    async clearRecentReactions(runtime) {
      await runtime.adapter.reactions?.forgetRecent();
      return true;
    },

    async deleteParticipantReaction(runtime, { chat, messageId, peer }) {
      const { chat: ref, id } = requireMessage(runtime, chat, messageId);
      await runtime.adapter.reactions?.removeFrom?.(ref, requirePeerRef(runtime, peer.id), id);
      return true as const;
    },

    async deleteParticipantReactions(runtime, { chat, peer }) {
      await runtime.adapter.reactions?.removeFrom?.(
        requirePeerRef(runtime, chat.id), requirePeerRef(runtime, peer.id),
      );
      return true as const;
    },

    async deleteParticipantHistory(runtime, { chat, peer }) {
      await runtime.adapter.messages.deleteFrom?.(requirePeerRef(runtime, chat.id), requirePeerRef(runtime, peer.id));
    },

    async setDefaultReaction(runtime, { reaction }) {
      const protocolReaction = buildProtocolReaction(runtime.context, reaction);
      if (!protocolReaction) return undefined;

      await runtime.adapter.reactions?.setDefault?.(protocolReaction);
      return true;
    },

    async sendScheduledMessages(runtime, { chat, ids }) {
      const { ref, nativeIds } = requireScheduledMessages(runtime, chat, ids);
      await runtime.adapter.messages.scheduled?.sendNow(ref, nativeIds);
    },

    async rescheduleMessage(runtime, {
      chat, message, scheduledAt, scheduleRepeatPeriod,
    }) {
      const { ref, nativeIds: [id] } = requireScheduledMessages(runtime, chat, [message.id]);
      await runtime.adapter.messages.scheduled?.reschedule({ chat: ref, id }, scheduledAt, scheduleRepeatPeriod);
    },

    async deleteScheduledMessages(runtime, { chat, messageIds }) {
      const { ref, nativeIds } = requireScheduledMessages(runtime, chat, messageIds);
      await runtime.adapter.messages.scheduled?.delete(ref, nativeIds);
    },

    async exportMessageLink(runtime, { chat, id }) {
      return runtime.adapter.messages.link?.(requireMessage(runtime, chat, id));
    },
  } satisfies RuntimeMethods),

  // Shows the new content at once and takes it back when the backend refuses it
  async editMessage(runtime, {
    chat, message, text, entities, richMessage, attachment, noWebPage,
  }, onProgress) {
    const isTextShown = !attachment && !richMessage;
    if (isTextShown) {
      emitEdit(runtime, message, { ...message.content, text: text ? { text, entities } : undefined });
    }

    try {
      await editContent(runtime, chat, message, await buildDraft(runtime, {
        text: richMessage ? undefined : text, entities, richMessage, attachment, noWebPage,
      }, onProgress));
    } catch (err) {
      if (isTextShown) emitEdit(runtime, message, message.content);
      reportError(runtime, err);
    }
  },

  forwardMessagesLocal(runtime, params) {
    const localMessages = runtime.outbox.createLocalForwards(params);
    return Promise.resolve({ messageIds: params.messages.map(({ id }) => id), localMessages });
  },

  async forwardMessages(runtime, params) {
    const {
      fromChat, toChat, toThreadId, messages, noAuthors, noCaptions, isSilent, scheduledAt, sendAs,
    } = params;
    const localMessages = params.forwardedLocalMessagesSlice?.localMessages
      || runtime.outbox.createLocalForwards(params);
    const clientIds = localMessages.map((message) => runtime.outbox.track(message));

    try {
      const { ref: from, ids } = requireMessages(runtime, fromChat, messages.map(({ id }) => id));
      const to = requirePeerRef(runtime, toChat.id);
      const sentMessages = await runtime.adapter.messages.forward?.({
        from,
        ids,
        to,
        thread: requireThread(runtime, to, toThreadId),
        clientIds,
        isAnonymous: noAuthors ? true : undefined,
        hasNoCaptions: noCaptions ? true : undefined,
        isSilent: isSilent ? true : undefined,
        sendAt: scheduledAt,
        sendAs: getSender(runtime, sendAs),
      }) || [];
      const apiMessages = await buildSentMessages(runtime, sentMessages, Boolean(scheduledAt));
      apiMessages.forEach((message, index) => runtime.outbox.settle(clientIds[index], message));
    } catch (err) {
      clientIds.forEach((clientId) => runtime.outbox.fail(clientId, getErrorMessage(err)));
    }
  },

  async saveDraft(runtime, { chat, draft }) {
    const { context, adapter } = runtime;
    const ref = requirePeerRef(runtime, chat.id);
    const { replyInfo } = draft || {};
    const { replyToMsgId = undefined, replyToTopId = undefined } = replyInfo?.type === 'message' ? replyInfo : {};
    await adapter.messages.saveDraft?.(ref, draft?.text ? {
      text: buildFormattedText(context, draft.text.text, draft.text.entities),
      replyTo: replyToMsgId !== undefined && replyToMsgId !== replyToTopId
        ? context.ordering.toNativeId(ref, replyToMsgId) : undefined,
    } : undefined, requireThread(runtime, ref, replyToTopId));
    return true;
  },

  async fetchScheduledHistory(runtime, { chat }) {
    const page = await runtime.adapter.messages.scheduled?.list(requirePeerRef(runtime, chat.id));
    deliverPeers(runtime, page?.users, page?.chats);
    return { messages: await buildApiScheduledMessages(runtime, page?.items || []) };
  },

  async fetchSeenBy(runtime, { chat, messageId }) {
    const readers = await runtime.adapter.messages.readers?.(requireMessage(runtime, chat, messageId));
    return readers && Object.fromEntries(readers.map(({ user, readAt = 0 }) => [
      runtime.context.identity.toEngineId(user), readAt,
    ]));
  },

  async fetchOutboxReadDate(runtime, { chat, messageId }) {
    const readers = await runtime.adapter.messages.readers?.(requireMessage(runtime, chat, messageId));
    const readAt = readers?.[0]?.readAt;
    return readAt !== undefined ? { date: readAt } : undefined;
  },

  async fetchWebPagePreview(runtime, { text }) {
    const preview = await runtime.adapter.messages.linkPreview?.(
      buildFormattedText(runtime.context, text.text, text.entities),
    );
    return preview && buildApiWebPage(runtime.context, preview);
  },

  async fetchMessageReactionsList(runtime, {
    chat, messageId, reaction, offset,
  }) {
    const { context } = runtime;
    const page = await runtime.adapter.reactions?.reactors(requireMessage(runtime, chat, messageId), {
      reaction: reaction && buildProtocolReaction(context, reaction),
      cursor: offset || undefined,
      limit: REACTORS_LIMIT,
    });
    if (!page) return undefined;

    deliverPeers(runtime, page.users, page.chats);
    const selfId = context.selfRef?.id;
    return {
      nextOffset: page.next,
      reactions: page.items.map(({ peer, reaction: peerReaction, reactedAt }) => ({
        peerId: context.identity.toEngineId(peer),
        reaction: buildApiReaction(context, peerReaction),
        isOwn: peer.kind === 'user' && peer.id === selfId ? true : undefined,
        addedDate: reactedAt,
      })),
      count: page.total ?? page.items.length,
    };
  },

  readAllMentions: (runtime, { chat, threadId }) => markSeen(runtime, chat, 'mentions', threadId),
  readAllReactions: (runtime, { chat, threadId }) => markSeen(runtime, chat, 'reactions', threadId),
  readAllPollVotes: () => Promise.resolve(),

  fetchUnreadMentions: (runtime, { chat }) => fetchUnread(runtime, chat, 'unreadMentionIds'),
  fetchUnreadReactions: (runtime, { chat }) => fetchUnread(runtime, chat, 'unreadReactionIds'),
  fetchUnreadPollVotes: () => Promise.resolve({ totalCount: 0, messages: [], topics: [] }),
} satisfies RuntimeMethods;

export function requireMessage(runtime: Runtime, chat: Pick<ApiChat, 'id'>, messageId: number): MessageRef {
  const { ref, ids: [id] } = requireMessages(runtime, chat, [messageId]);
  if (id === undefined) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown message ${messageId}` });
  return { chat: ref, id };
}

function requireMessages(runtime: Runtime, chat: Pick<ApiChat, 'id'>, messageIds: number[]) {
  const ref = requirePeerRef(runtime, chat.id);
  return { ref, ids: messageIds.map((id) => runtime.context.ordering.toNativeId(ref, id)).filter(Boolean) };
}

function requireScheduledMessages(runtime: Runtime, chat: ApiChat, messageIds: number[]) {
  const ref = requirePeerRef(runtime, chat.id);
  const { scheduledOrdering } = runtime.context;
  return { ref, nativeIds: messageIds.map((id) => scheduledOrdering.toNativeId(ref, id)).filter(Boolean) };
}

// In large groups and channels the UI offers no choice, because there a message is deleted for everyone
function getDeletionScope(runtime: Runtime, chat: ApiChat, shouldDeleteForAll?: boolean): DeletionScope {
  const scopes = runtime.context.capabilities.messaging.deletion?.scopes || [];
  const isShared = chat.type === 'chatTypeChannel' || chat.type === 'chatTypeSuperGroup';
  const scope = shouldDeleteForAll || isShared ? 'everyone' : 'self';
  return scopes.includes(scope) ? scope : scopes[0];
}

async function editContent(runtime: Runtime, chat: ApiChat, message: ApiMessage, draft: Draft) {
  const { messages } = runtime.adapter;
  if (message.isScheduled) {
    const { ref, nativeIds: [id] } = requireScheduledMessages(runtime, chat, [message.id]);
    const edited = await messages.scheduled?.edit({ chat: ref, id }, draft);
    if (!edited) return;

    const [apiMessage] = await buildApiScheduledMessages(runtime, [edited]);
    runtime.emitUpdate({
      '@type': 'updateScheduledMessage', chatId: chat.id, id: apiMessage.id, message: apiMessage,
    });
    return;
  }

  const edited = await messages.edit?.(requireMessage(runtime, chat, message.id), draft);
  if (!edited) return;

  const [apiMessage] = await buildApiMessages(runtime, [edited]);
  runtime.emitUpdate({
    '@type': 'updateMessage', chatId: chat.id, id: apiMessage.id, message: apiMessage, isFull: true,
  });
}

function emitEdit(runtime: Runtime, { id, chatId, isScheduled }: ApiMessage, content: ApiMessage['content']) {
  const update = { chatId, id, message: { content } };
  runtime.emitUpdate(isScheduled ? { '@type': 'updateScheduledMessage', ...update } : {
    '@type': 'updateMessage', ...update,
  });
}

function emitPoll(runtime: Runtime, poll: Parameters<typeof buildApiPoll>[1]) {
  runtime.emitUpdate({
    '@type': 'updateMessagePoll', pollId: poll.id, pollUpdate: buildApiPoll(runtime.context, poll),
  });
}

function buildSentMessages(runtime: Runtime, messages: ProtocolMessage[], isScheduled: boolean) {
  // Messages come in the order they were sent, and pages are newest first
  const newestFirst = [...messages].reverse();
  return (isScheduled ? buildApiScheduledMessages(runtime, newestFirst)
    : buildApiMessages(runtime, newestFirst, { kind: 'latest' })).then((apiMessages) => apiMessages.reverse());
}

async function markSeen(runtime: Runtime, chat: ApiChat, what: 'mentions' | 'reactions', threadId?: ThreadId) {
  const ref: PeerRef = requirePeerRef(runtime, chat.id);
  await runtime.adapter.messages.markSeen?.(ref, what, requireThread(runtime, ref, threadId));
}

async function fetchUnread(runtime: Runtime, chat: ApiChat, key: 'unreadMentionIds' | 'unreadReactionIds') {
  const ref = requirePeerRef(runtime, chat.id);
  const entry = (await runtime.adapter.chats.entry?.(ref))?.items[0];
  const ids = entry?.read[key] || [];
  const page = ids.length ? await runtime.adapter.messages.byIds(ref, ids) : undefined;
  const messages = page?.items || [];
  await learnMessages(runtime, messages);
  buildDeliveredUsers(runtime, page?.users);
  return { totalCount: ids.length, messages: await buildApiMessages(runtime, messages), topics: [] };
}
