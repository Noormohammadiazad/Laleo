// SPDX-License-Identifier: GPL-3.0-only

import type { MessageRef, WritingRequest, WritingTone } from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type {
  ApiAiComposeTone, ApiAiComposeToneDefault, ApiChat, ApiInputAiComposeTone, ApiMessage,
} from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { withErrorReports } from '../errors';
import { buildApiMessages, buildApiScheduledMessages, learnReferences } from '../messages';
import { buildApiArticle, buildApiWebPage } from '../normalize/articles';
import { buildWritingStyle, getToneId } from '../normalize/language';
import { buildApiChat, buildPeerLookup } from '../normalize/peers';
import {
  buildApiChannelStatistics, buildApiGraph, buildApiGroupStatistics, buildApiPostStatistics,
} from '../normalize/statistics';
import { buildApiFormattedText, buildFormattedText } from '../normalize/text';
import { deliverPeers, requirePeerRef } from '../runtime';
import { hashString } from '../surrogates';
import { requireMessage } from './messageActions';

const LIST_HASH = '1';
const SHARES_LIMIT = 50;
// Shortcuts are shown by a number, which follows from the backend's id
const QUICK_REPLY_ID_SPAN = 2 ** 31;

// Articles, translation, summaries, transcripts and the writing assistant, statistics, and tools of a business
export const CONTENT_METHODS = {
  async fetchWebPage(runtime, { url }) {
    const page = await runtime.adapter.articles?.page(url);
    return page && buildApiWebPage(runtime.context, page);
  },

  async fetchRichMessage(runtime, { chat, messageId }) {
    const { context, adapter } = runtime;
    const message = requireMessage(runtime, chat, messageId);
    const [{ items }, article] = await Promise.all([
      adapter.messages.byIds(message.chat, [message.id]), adapter.articles?.message?.(message),
    ]);
    if (!article || !items.length) return undefined;

    const [apiMessage] = await buildApiMessages(runtime, items);
    return {
      message: { ...apiMessage, content: { ...apiMessage.content, richMessage: buildApiArticle(context, article) } },
    };
  },

  async translateText(runtime, params) {
    const { context, adapter } = runtime;
    const { toLanguageCode, tone } = params;
    if ('text' in params) {
      const texts = params.text.map(({ text, entities }) => buildFormattedText(context, text, entities));
      const results = await adapter.translation?.texts(texts, toLanguageCode);
      return results?.map((result, index) => (
        result ? buildApiFormattedText(context, result) : params.text[index]
      ));
    }

    const { chat, messageIds, requestId } = params;
    const update = {
      chatId: chat.id, messageIds, requestId, toLanguageCode, tone,
    };
    try {
      const { items } = await fetchMessages(runtime, chat, messageIds);
      const byId = new Map(items.map((message) => [message.ref.id, message]));
      const originals = messageIds.map((id) => byId.get(requireMessage(runtime, chat, id).id)?.text || { text: '' });
      const results = await adapter.translation!.texts(originals, toLanguageCode);
      runtime.emitUpdate({
        '@type': 'updateMessageTranslations',
        ...update,
        translations: results.map((result) => ({ text: result && buildApiFormattedText(context, result) })),
      });
    } catch {
      runtime.emitUpdate({ '@type': 'failedMessageTranslations', ...update });
    }
    return undefined;
  },

  async fetchMessageSummary(runtime, { chat, id, toLanguageCode }) {
    const summary = await runtime.adapter.summaries?.message(requireMessage(runtime, chat, id), toLanguageCode);
    return summary && buildApiFormattedText(runtime.context, summary);
  },

  // The caller shows a failure on the message
  async transcribeAudio(runtime, { chat, messageId }) {
    const result = await runtime.adapter.transcription?.message(requireMessage(runtime, chat, messageId));
    if (!result) return undefined;

    runtime.emitUpdate({
      '@type': 'updateTranscribedAudio', transcriptionId: result.id, text: result.text, isPending: result.isPending,
    });
    return result.id;
  },

  async composeMessageWithAI(runtime, {
    text, shouldProofread, isEmojify, translateToLang, tone,
  }) {
    const { context, adapter } = runtime;
    try {
      const result = await adapter.assistant?.rewrite({
        text: buildFormattedText(context, text.text, text.entities),
        shouldFixMistakes: shouldProofread,
        shouldAddEmoji: isEmojify,
        language: translateToLang,
        tone: tone && buildToneRequest(tone),
      });
      return { result: result && { resultText: buildApiFormattedText(context, result) } };
    } catch {
      return { error: 'aiError' as const };
    }
  },

  async fetchAiComposeTones(runtime) {
    const tones = await runtime.adapter.assistant?.tones?.list();
    return tones && { tones: tones.map((tone) => buildApiTone(runtime, tone)), hash: LIST_HASH };
  },

  async fetchAiTone(runtime, { tone }) {
    const id = getToneId(tone);
    const result = id && await runtime.adapter.assistant?.tones?.byId(id);
    return result ? { tones: [buildApiTone(runtime, result)] } : undefined;
  },

  async fetchAiToneExample(runtime, { tone, num }) {
    const id = getToneId(tone);
    const example = id && await runtime.adapter.assistant?.tones?.example?.(id, num);
    return example ? {
      from: buildApiFormattedText(runtime.context, example.before),
      to: buildApiFormattedText(runtime.context, example.after),
    } : undefined;
  },

  async fetchChannelStatistics(runtime, { chat }) {
    const ref = requirePeerRef(runtime, chat.id);
    const stats = await runtime.adapter.statistics?.chat(ref);
    if (!stats) return undefined;

    await learnReferences(runtime, ref, (stats.recentPosts || []).map(({ message }) => message.id));
    return { stats: buildApiChannelStatistics(runtime.context, ref, stats), users: [] };
  },

  async fetchGroupStatistics(runtime, { chat }) {
    const stats = await runtime.adapter.statistics?.chat(requirePeerRef(runtime, chat.id));
    return stats && { stats: buildApiGroupStatistics(stats) };
  },

  async fetchMessageStatistics(runtime, { chat, messageId }) {
    const stats = await runtime.adapter.statistics?.message?.(requireMessage(runtime, chat, messageId));
    return stats && buildApiPostStatistics(stats);
  },

  async fetchMessagePublicForwards(runtime, {
    chat, messageId, offset, limit = SHARES_LIMIT,
  }) {
    const { context, adapter } = runtime;
    const page = await adapter.statistics?.shares?.(requireMessage(runtime, chat, messageId), {
      cursor: offset || undefined, limit,
    });
    if (!page) return undefined;

    deliverPeers(runtime, page.users, page.chats);
    const lookup = buildPeerLookup(page.users);
    const chatsById = new Map(page.chats?.map((shared) => [
      context.identity.toEngineId(shared.ref), buildApiChat(context, shared, lookup),
    ]));
    await Promise.all(page.items.map(({ message }) => learnReferences(runtime, message.chat, [message.id])));
    const forwards = page.items.flatMap(({ message, views }) => {
      const sharedChat = chatsById.get(context.identity.toEngineId(message.chat));
      const id = context.ordering.toOrdinal(message.chat, message.id);
      return sharedChat && id !== undefined ? [{
        messageId: id, views, title: sharedChat.title, chat: sharedChat,
      }] : [];
    });
    return { forwards, count: page.total ?? forwards.length, nextOffset: page.next };
  },

  async fetchStatisticsAsyncGraph(runtime, { token, x }) {
    const graph = await runtime.adapter.statistics?.graph?.(token, x !== undefined ? Math.floor(x / 1000) : undefined);
    return graph && buildApiGraph(graph);
  },

  async fetchQuickReplies(runtime) {
    const quickReplies = await runtime.adapter.business?.quickReplies() || [];
    const messages: ApiMessage[] = [];
    const replies = await Promise.all(quickReplies.map(async ({ id, shortcut, messages: replyMessages }) => {
      const apiMessages = await buildApiScheduledMessages(runtime, replyMessages);
      messages.push(...apiMessages);
      return { id: getQuickReplyId(id), shortcut, topMessageId: apiMessages[0]?.id };
    }));
    return { messages, quickReplies: replies.filter(({ topMessageId }) => topMessageId !== undefined) };
  },

  ...withErrorReports({
    async sendQuickReply(runtime, { chat, shortcutId }) {
      const { business } = runtime.adapter;
      const quickReply = (await business?.quickReplies())?.find(({ id }) => getQuickReplyId(id) === shortcutId);
      if (quickReply) await business!.sendQuickReply(requirePeerRef(runtime, chat.id), quickReply.id);
    },

    async resolveBusinessChatLink(runtime, { slug }) {
      const result = await runtime.adapter.business?.chatLink?.(slug);
      if (!result) return undefined;

      deliverPeers(runtime, result.users, result.chats);
      return {
        chatLink: {
          chatId: runtime.context.identity.toEngineId(result.chat),
          text: buildApiFormattedText(runtime.context, result.text),
        },
      };
    },

    async setAiChatStyle(runtime, { peer, style }) {
      await runtime.adapter.assistant?.setChatStyle?.(
        requirePeerRef(runtime, peer.id), style && buildWritingStyle(style),
      );
      return true as const;
    },

    async createAiTone(runtime, { title, emojiId, prompt }) {
      const tone = await runtime.adapter.assistant?.tones?.create({
        title, icon: runtime.context.media.toRef(emojiId), prompt,
      });
      return tone && buildApiTone(runtime, tone);
    },

    async updateAiTone(runtime, {
      tone, title, emojiId, prompt,
    }) {
      const result = await runtime.adapter.assistant?.tones?.edit(requireToneId(tone), {
        title, icon: emojiId !== undefined ? runtime.context.media.toRef(emojiId) : undefined, prompt,
      });
      return result && buildApiTone(runtime, result);
    },

    async deleteAiTone(runtime, { tone }) {
      await runtime.adapter.assistant?.tones?.delete(requireToneId(tone));
      return true;
    },

    async saveAiTone(runtime, { tone, unsave }) {
      await runtime.adapter.assistant?.tones?.setSaved(requireToneId(tone), !unsave);
      return true;
    },
  } satisfies RuntimeMethods),
} satisfies RuntimeMethods;

function fetchMessages(runtime: Runtime, chat: ApiChat, messageIds: number[]) {
  const refs: MessageRef[] = messageIds.map((id) => requireMessage(runtime, chat, id));
  return runtime.adapter.messages.byIds(requirePeerRef(runtime, chat.id), refs.map(({ id }) => id));
}

function getQuickReplyId(id: string) {
  return hashString(id) % QUICK_REPLY_ID_SPAN;
}

function buildToneRequest(tone: ApiInputAiComposeTone): WritingRequest['tone'] {
  return tone.type === 'singleUse' ? { prompt: tone.customPrompt } : { id: getToneId(tone)! };
}

function requireToneId(tone: ApiInputAiComposeTone) {
  const id = getToneId(tone);
  if (id === undefined) throw new ProtocolError({ code: 'NOT_FOUND', message: 'This tone was not saved' });
  return id;
}

function buildApiTone(runtime: Runtime, tone: WritingTone): ApiAiComposeTone | ApiAiComposeToneDefault {
  const emojiId = tone.icon !== undefined ? runtime.context.media.toEngineId(tone.icon) : undefined;
  if (tone.isBuiltIn) return { tone: tone.id, title: tone.title, emojiId: emojiId ?? '' };

  return {
    id: tone.id,
    slug: tone.id,
    title: tone.title,
    emojiId,
    prompt: tone.prompt,
    isCreator: tone.isOwned,
    installsCount: tone.useCount,
    authorId: tone.author && runtime.context.identity.toEngineId(tone.author),
  };
}
