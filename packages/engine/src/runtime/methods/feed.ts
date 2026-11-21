// SPDX-License-Identifier: GPL-3.0-only

import type { FeedPosition, FeedSources, MessageRef } from '@laleo/protocol';

import type { ApiFeedItem, ApiFeedPosition, ApiFeedSettings, ApiFeedSourcesSettings } from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { withErrorReports } from '../errors';
import { buildApiMessages, learnReferences } from '../messages';
import { buildApiFormattedText } from '../normalize/text';
import { deliverPeers, requirePeerRef } from '../runtime';
import { hashString } from '../surrogates';
import { requireMessage } from './messageActions';

const SETTINGS_KEY = 'feed';
// Categories are shown by a number, which follows from the backend's id
const INTEREST_ID_SPAN = 2 ** 31;

type SavedSettings = Omit<ApiFeedSettings, 'filterIds'> & { folderIds?: string[] };

// How the user reads the feed stays in this browser; the backend gets only what it needs to pick posts
export const FEED_METHODS = {
  async fetchFeed(runtime, { offsetPosition, limit, sources }) {
    const { feed } = runtime.adapter;
    if (!feed) return undefined;

    if (sources) saveSources(runtime, sources);
    const { messages, readUpTo, users, chats } = await feed.following({
      before: offsetPosition && buildFeedPosition(runtime, offsetPosition),
      limit,
      sources: buildFeedSources(runtime),
    });
    deliverPeers(runtime, users, chats);
    const apiMessages = await buildApiMessages(runtime, messages);
    return {
      settings: buildApiFeedSettings(runtime),
      messages: apiMessages,
      readMaxPosition: readUpTo && await buildApiFeedPosition(runtime, readUpTo),
    };
  },

  async readFeed(runtime, { maxPosition }) {
    await runtime.adapter.feed?.markRead(buildFeedPosition(runtime, maxPosition));
    return true;
  },

  async fetchForYouFeed(runtime, { limit, query, isRefresh }) {
    const result = await runtime.adapter.feed?.recommended?.list({ search: query, limit, shouldRefresh: isRefresh });
    if (!result) return undefined;

    deliverPeers(runtime, result.users, result.chats);
    const posts = await Promise.all(result.posts.map((messages) => buildApiMessages(runtime, messages)));
    const items: ApiFeedItem[] = posts.map((messages) => ({ type: 'messages', messages }));
    return {
      items: result.isMissingInterests && runtime.context.capabilities.feed?.interests
        ? [{ type: 'interestCategories' }, ...items] : items,
      recommendationId: undefined,
    };
  },

  async rateFeedPost(runtime, { chat, messageId, isLike }) {
    const { recommended } = runtime.adapter.feed || {};
    if (!recommended) return undefined;

    await recommended.rate(requireMessage(runtime, chat, messageId), isLike);
    return true;
  },

  async fetchFeedHiddenChannels(runtime, { offset, limit }) {
    const result = await runtime.adapter.feed?.recommended?.hidden({ cursor: offset || undefined, limit });
    if (!result) return { chatIds: [], count: 0, nextOffset: undefined };

    deliverPeers(runtime, [], result.chats);
    return {
      chatIds: result.chats.map(({ ref }) => runtime.context.identity.toEngineId(ref)),
      count: result.total,
      nextOffset: result.next,
    };
  },

  async setFeedChannelHidden(runtime, { chat, isHidden }) {
    const { recommended } = runtime.adapter.feed || {};
    if (!recommended) return undefined;

    await recommended.setHidden(requirePeerRef(runtime, chat.id), isHidden);
    return true;
  },

  async fetchInterestCategories(runtime) {
    const { categories = [], selectedIds = [] } = await runtime.adapter.feed?.interests?.list() || {};
    return {
      categories: categories.map(({ id, title, emoji }) => ({ id: buildInterestId(id), title, emoji })),
      selectedIds: selectedIds.map(buildInterestId),
    };
  },

  async setInterestCategories(runtime, { categoryIds }) {
    const { interests } = runtime.adapter.feed || {};
    if (!interests) return undefined;

    const { categories } = await interests.list();
    await interests.select(
      categories.map(({ id }) => id).filter((id) => categoryIds.includes(buildInterestId(id))),
    );
    return true;
  },

  fetchFeedSettings: (runtime) => Promise.resolve(buildApiFeedSettings(runtime)),
  setFeedExpandedView: (runtime, { isExpanded }) => saveSettings(runtime, { isExpandedView: isExpanded }),
  setFeedSelectedTab: (runtime, { isAdded }) => saveSettings(runtime, { isAddedOpen: isAdded }),

  setFeedForYouSettings: (runtime, { translateToLang, doNotTranslateLangs }) => saveSettings(runtime, {
    forYouTranslateToLang: translateToLang,
    forYouDoNotTranslateLangs: doNotTranslateLangs ?? readSettings(runtime).forYouDoNotTranslateLangs,
  }),

  async translateFeedPosts(runtime, { posts, toLanguageCode }) {
    const { adapter, context } = runtime;
    if (!adapter.translation) return undefined;

    const originals = await Promise.all(posts.map(async ({ chat, messageId }) => {
      const { chat: ref, id } = requireMessage(runtime, chat, messageId);
      const { items: [message] } = await adapter.messages.byIds(ref, [id]);
      return message?.text || { text: '' };
    }));
    const texts = await adapter.translation.texts(originals, toLanguageCode);
    return texts.map((text) => (text ? buildApiFormattedText(context, text) : { text: '' }));
  },

  ...withErrorReports({
    async editChannelNews(runtime, { chat, isInNews }) {
      await runtime.adapter.feed?.setFeedOnly?.(requirePeerRef(runtime, chat.id), isInNews);
      return true as const;
    },
  } satisfies RuntimeMethods),
} satisfies RuntimeMethods;

function buildInterestId(id: string) {
  return hashString(id) % INTEREST_ID_SPAN;
}

function buildFeedPosition(runtime: Runtime, { chatId, messageId, date }: ApiFeedPosition): FeedPosition {
  return { post: requireMessage(runtime, { id: chatId }, messageId), date };
}

async function buildApiFeedPosition(
  runtime: Runtime, { post, date }: FeedPosition,
): Promise<ApiFeedPosition | undefined> {
  const messageId = await learnPost(runtime, post);
  return messageId !== undefined
    ? { chatId: runtime.context.identity.toEngineId(post.chat), messageId, date } : undefined;
}

async function learnPost(runtime: Runtime, { chat, id }: MessageRef) {
  await learnReferences(runtime, chat, [id]);
  return runtime.context.ordering.toOrdinal(chat, id);
}

function saveSources(runtime: Runtime, { shouldExcludeArchive, filterIds }: ApiFeedSourcesSettings) {
  void saveSettings(runtime, {
    shouldExcludeArchive,
    folderIds: filterIds
      ? filterIds.map((id) => runtime.folderIds.toNative(BigInt(id))).filter(Boolean)
      : readSettings(runtime).folderIds,
  });
}

function buildFeedSources(runtime: Runtime): FeedSources {
  const { folderIds = [], shouldExcludeArchive } = readSettings(runtime);
  return { folderIds, excludesArchive: shouldExcludeArchive ? true : undefined };
}

function saveSettings(runtime: Runtime, change: Partial<SavedSettings>) {
  runtime.storage.write(SETTINGS_KEY, { ...readSettings(runtime), ...change });
  return Promise.resolve(buildApiFeedSettings(runtime));
}

function readSettings(runtime: Runtime): SavedSettings {
  return runtime.storage.read<SavedSettings>(SETTINGS_KEY) || {};
}

function buildApiFeedSettings(runtime: Runtime): ApiFeedSettings {
  const { folderIds = [], isAddedOpen, ...settings } = readSettings(runtime);
  return {
    ...settings,
    // Without recommendations, the followed channels are the whole feed
    isAddedOpen: !runtime.adapter.feed?.recommended || isAddedOpen,
    filterIds: folderIds.map((id) => Number(runtime.folderIds.toRaw(id))),
  };
}
