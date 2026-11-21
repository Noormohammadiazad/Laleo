// SPDX-License-Identifier: GPL-3.0-only

import type { ApiSticker, ApiStickerSetInfo } from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { withErrorReports } from '../errors';
import { buildApiTimezones } from '../normalize/business';
import { buildApiSticker, buildApiVideo } from '../normalize/media';
import { buildApiReaction } from '../normalize/messages';
import { buildApiAvailableReaction, buildApiStickerSet } from '../normalize/surfaces';

// The adapter has no change detection yet, so every list comes with the same hash and is fetched in full
// What the UI asks for the stickers an empty chat offers with
const GREETING_QUERY = '👋⭐️';
const GREETING_EMOJI = '👋';
const LIST_HASH = '1';
const GROUPS_HASH = 1;

export const SYMBOL_METHODS = {
  async fetchAvailableReactions(runtime) {
    const catalog = await runtime.adapter.reactions?.catalog() || [];
    return catalog.map((descriptor) => buildApiAvailableReaction(runtime.context, descriptor));
  },

  fetchTopReactions: (runtime) => fetchSuggestedReactions(runtime, 'top'),
  fetchRecentReactions: (runtime) => fetchSuggestedReactions(runtime, 'recent'),
  fetchDefaultTagReactions: (runtime) => fetchSuggestedReactions(runtime, 'tags'),

  async fetchStickerSets(runtime) {
    const sets = await runtime.adapter.stickers?.installed() || [];
    return { hash: LIST_HASH, sets: sets.map(buildApiStickerSet) };
  },

  async fetchStickers(runtime, { stickerSetInfo }) {
    const query = buildStickerSetQuery(stickerSetInfo);
    const result = query && await runtime.adapter.stickers?.set(query);
    if (!result) return undefined;

    const stickers = result.stickers.map((sticker) => buildApiSticker(runtime.context, sticker));
    const packs: Record<string, ApiSticker[]> = {};
    stickers.forEach((sticker) => {
      if (sticker.emoji) packs[sticker.emoji] = [...(packs[sticker.emoji] || []), sticker];
    });

    return { set: buildApiStickerSet(result.set), stickers, packs };
  },

  async fetchRecentStickers(runtime) {
    const stickers = await runtime.adapter.stickers?.recent() || [];
    return { hash: LIST_HASH, stickers: stickers.map((sticker) => buildApiSticker(runtime.context, sticker)) };
  },

  async fetchFavoriteStickers(runtime) {
    const stickers = await runtime.adapter.stickers?.favorites() || [];
    return { hash: LIST_HASH, stickers: stickers.map((sticker) => buildApiSticker(runtime.context, sticker)) };
  },

  async fetchSavedGifs(runtime) {
    const gifs = await runtime.adapter.gifs?.saved() || [];
    return { hash: LIST_HASH, gifs: gifs.map((gif) => buildApiVideo(runtime.context, gif)) };
  },

  async fetchStickersForEmoji(runtime, { emoji }) {
    const { stickers: port } = runtime.adapter;
    const stickers = await port?.forEmoji?.(emoji === GREETING_QUERY ? GREETING_EMOJI : emoji) || [];
    return { hash: LIST_HASH, stickers: stickers.map((sticker) => buildApiSticker(runtime.context, sticker)) };
  },

  async searchStickers(runtime, { query }) {
    const sets = await runtime.adapter.stickers?.search?.(query);
    return sets && { hash: LIST_HASH, sets: sets.map(buildApiStickerSet) };
  },

  async searchGifs(runtime, { query, offset }) {
    const result = await runtime.adapter.gifs?.search?.({ text: query, cursor: offset || undefined });
    return result && {
      nextOffset: result.next, gifs: result.items.map((gif) => buildApiVideo(runtime.context, gif)),
    };
  },

  async fetchCustomEmoji(runtime, { documentId }) {
    const refs = documentId.map((id) => runtime.context.media.toRef(id)).filter(Boolean);
    const stickers = await runtime.adapter.stickers?.customEmoji?.(refs) || [];
    return stickers.map((sticker) => buildApiSticker(runtime.context, sticker));
  },

  async fetchCustomEmojiSets(runtime) {
    const sets = await runtime.adapter.stickers?.customEmojiSets?.() || [];
    return { hash: LIST_HASH, sets: sets.map(buildApiStickerSet) };
  },

  fetchDefaultStatusEmojis: (runtime) => fetchFirstEmojiSet(runtime),
  fetchDefaultTopicIcons: (runtime) => fetchFirstEmojiSet(runtime),
  fetchRecentEmojiStatuses: () => Promise.resolve({ hash: LIST_HASH, emojiStatuses: [] }),

  ...withErrorReports({
    async installStickerSet(runtime, { stickerSetId }) {
      await runtime.adapter.stickers?.setInstalled(stickerSetId, true);
      runtime.emitUpdate({ '@type': 'updateStickerSets' });
    },

    async uninstallStickerSet(runtime, { stickerSetId }) {
      await runtime.adapter.stickers?.setInstalled(stickerSetId, false);
      runtime.emitUpdate({ '@type': 'updateStickerSets' });
    },

    async faveSticker(runtime, { sticker, unfave }) {
      const ref = runtime.context.media.toRef(sticker.id);
      if (ref === undefined) return;

      await runtime.adapter.stickers?.setFavorite(ref, !unfave);
      runtime.emitUpdate({ '@type': 'updateFavoriteStickers' });
    },

    async removeRecentSticker(runtime, { sticker }) {
      const ref = runtime.context.media.toRef(sticker.id);
      if (ref === undefined) return undefined;

      await runtime.adapter.stickers?.forgetRecent(ref);
      runtime.emitUpdate({ '@type': 'updateRecentStickers' });
      return true;
    },

    async clearRecentStickers(runtime) {
      await runtime.adapter.stickers?.forgetRecent();
      runtime.emitUpdate({ '@type': 'updateRecentStickers' });
      return true;
    },

    async saveGif(runtime, { gif, shouldUnsave }) {
      const ref = runtime.context.media.toRef(gif.id);
      if (ref === undefined) return undefined;

      await runtime.adapter.gifs?.setSaved(ref, !shouldUnsave);
      runtime.emitUpdate({ '@type': 'updateSavedGifs' });
      return true as const;
    },
  } satisfies RuntimeMethods),

  fetchFeaturedStickers: () => Promise.resolve({ hash: LIST_HASH, isPremium: false, sets: [] }),
  fetchFeaturedEmojiStickers: () => Promise.resolve({ isPremium: false, sets: [] }),
  fetchEmojiGroups: () => Promise.resolve({ hash: GROUPS_HASH, groups: [] }),
  fetchEmojiStickerGroups: () => Promise.resolve({ hash: GROUPS_HASH, groups: [] }),
  fetchEmojiKeywords: (_runtime, { language }) => Promise.resolve({ language, version: 1, keywords: {} }),
  fetchTimezones: () => Promise.resolve({ timezones: buildApiTimezones(new Date()), hash: GROUPS_HASH }),
} satisfies RuntimeMethods;

// The backend's first set of custom emoji serves wherever the UI offers a few to pick from
async function fetchFirstEmojiSet({ adapter: { stickers }, context }: Runtime) {
  const [set] = await stickers?.customEmojiSets?.() || [];
  const result = set && await stickers?.set({ id: set.id });
  return result && {
    set: buildApiStickerSet(set), stickers: result.stickers.map((sticker) => buildApiSticker(context, sticker)),
  };
}

async function fetchSuggestedReactions(runtime: Runtime, list: 'top' | 'recent' | 'tags') {
  const reactions = await runtime.adapter.reactions?.suggested(list) || [];
  return { hash: LIST_HASH, reactions: reactions.map((reaction) => buildApiReaction(runtime.context, reaction)) };
}

function buildStickerSetQuery(info: ApiStickerSetInfo) {
  if ('id' in info) return { id: info.id };
  if ('shortName' in info) return { shortName: info.shortName };
  return undefined;
}
