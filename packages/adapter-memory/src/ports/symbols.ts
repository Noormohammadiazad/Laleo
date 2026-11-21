// SPDX-License-Identifier: GPL-3.0-only

import type {
  GifsPort, MediaRef, MessageRef, ProtocolMessage, ProtocolReaction, ProtocolStickerSet, ReactionDescriptor,
  ReactionsPort, ReactionSummary, Reactor, SavedGif, StickerMedia, StickersPort, TypingPort,
} from '@laleo/protocol';

import type { MemoryState } from '../state';

import { patchMessage, requireMessage } from '../chatState';
import {
  buildUserRef, emit, getWorld, requireChat,
} from '../state';
import { getChatMessages, getPeerKey, SELF_ID } from '../world';
import { buildMedia, EMOJI_SET_ID, STICKER_SET_ID } from '../world/media';
import { FEATURED_PEOPLE } from '../world/people';
import { CUSTOM_EMOJIS } from '../world/showcase';

const STICKER_EMOJIS = ['👍', '😂', '❤', '🎉', '🤔', '😮', '🙏', '🔥', '👋', '😴', '🚀', '🌙'];
const STICKER_ID_BASE = 7001;
const GIF_ID_BASE = 7101;
const REACTION_ICON_ID_BASE = 7201;
const STICKER_SET_SHORT_NAME = 'fixture_orbits';
const EMOJI_SET_SHORT_NAME = 'fixture_garden';
const GIF_COUNT = 4;
const FOUND_GIF_COUNT = 3;
const GIF_SIZE = 320;
const GIF_DURATION = 3;
const RECENT_REACTION_COUNT = 4;
const TAG_REACTION_COUNT = 6;
const RECENT_STICKER_COUNT = 4;
const FAVORITE_STICKERS = [4, 6];
const REACTIONS: [emoji: string, title: string][] = [
  ['👍', 'Thumbs Up'], ['❤', 'Red Heart'], ['🔥', 'Fire'], ['🎉', 'Party Popper'], ['😂', 'Face with Tears of Joy'],
  ['😮', 'Face with Open Mouth'], ['😢', 'Crying Face'], ['🙏', 'Folded Hands'], ['👌', 'OK Hand'], ['🤔', 'Thinking'],
];

export function createReactionsPort(state: MemoryState): ReactionsPort {
  const reactionList: ProtocolReaction[] = REACTIONS.map(([emoji]) => ({ emoji }));
  let recentCount = RECENT_REACTION_COUNT;
  // Members whose reactions an admin took away, by message
  const removedReactors = new Map<string, Set<string>>();

  // The current user comes first, then as many others as the summary counts
  function getReactors({ ref, date, reactions }: ProtocolMessage) {
    const removed = removedReactors.get(getMessageKey(ref));
    const people = FEATURED_PEOPLE.map(({ id }) => id).filter((id) => !removed?.has(id));
    return (reactions?.results ?? []).flatMap(({ reaction, count, chosenOrder }) => {
      const isChosen = chosenOrder !== undefined;
      return [...isChosen ? [SELF_ID] : [], ...people.slice(0, count - Number(isChosen))]
        .map((id): Reactor => ({ peer: buildUserRef(id), reaction, reactedAt: date }));
    });
  }

  function saveSummary(message: MessageRef, reactions: ReactionSummary) {
    patchMessage(state, message, { reactions });
    emit(state, { type: 'reactions', message, reactions });
  }

  function removeReactor(message: ProtocolMessage, id: string) {
    const given = getReactors(message)
      .filter(({ peer }) => peer.id === id)
      .map(({ reaction }) => getReactionKey(reaction));
    if (!given.length) return;

    const key = getMessageKey(message.ref);
    removedReactors.set(key, new Set(removedReactors.get(key)).add(id));
    saveSummary(message.ref, {
      ...message.reactions,
      results: message.reactions!.results
        .map((result) => ({ ...result, count: result.count - Number(given.includes(getReactionKey(result.reaction))) }))
        .filter(({ count }) => count > 0),
    });
  }

  return {
    catalog: () => Promise.resolve(REACTIONS.map(([emoji, title], index): ReactionDescriptor => ({
      reaction: { emoji },
      title,
      icon: buildMedia({ kind: 'emoji', id: String(REACTION_ICON_ID_BASE + index), emoji }),
    }))),

    suggested(list) {
      switch (list) {
        case 'top':
          return Promise.resolve(reactionList);
        case 'recent':
          return Promise.resolve(reactionList.slice(0, recentCount));
        case 'tags':
          return Promise.resolve(reactionList.slice(0, TAG_REACTION_COUNT));
      }
    },

    set(message, chosen) {
      const { reactions } = requireMessage(state, message);
      const others = (reactions?.results ?? [])
        .map(({ reaction, count, chosenOrder }) => ({ reaction, count: count - Number(chosenOrder !== undefined) }))
        .filter(({ count }) => count > 0);
      const results = others.map(({ reaction, count }) => {
        const index = chosen.findIndex((item) => getReactionKey(item) === getReactionKey(reaction));
        return { reaction, count: count + Number(index !== -1), chosenOrder: index === -1 ? undefined : index };
      });
      const otherKeys = new Set(others.map(({ reaction }) => getReactionKey(reaction)));
      chosen.forEach((reaction, chosenOrder) => {
        if (!otherKeys.has(getReactionKey(reaction))) results.push({ reaction, count: 1, chosenOrder });
      });

      const summary: ReactionSummary = { isListVisible: true, ...reactions, results };
      patchMessage(state, message, { reactions: summary });
      emit(state, { type: 'reactions', message, reactions: summary });
      return Promise.resolve();
    },

    reactors(message, { reaction, limit }) {
      const { users } = getWorld(state);
      const items = getReactors(requireMessage(state, message))
        .filter((item) => !reaction || getReactionKey(item.reaction) === getReactionKey(reaction));
      return Promise.resolve({
        items: items.slice(0, limit),
        total: items.length,
        users: items.map(({ peer }) => users.get(peer.id)!),
      });
    },

    forgetRecent() {
      recentCount = 0;
      return Promise.resolve();
    },

    removeFrom(chat, { id }, messageId) {
      const messages = messageId !== undefined ? [requireMessage(state, { chat, id: messageId })]
        : getChatMessages(requireChat(state, chat));
      [...messages].forEach((message) => removeReactor(message, id));
      return Promise.resolve();
    },

    setDefault: () => Promise.resolve(),
  };
}

export function createStickersPort(state: MemoryState): StickersPort {
  let stickers: StickerMedia[] | undefined;
  let isInstalled = true;
  let forgotten: Set<MediaRef> | undefined;
  const favorites = new Map<MediaRef, boolean>();

  function getStickers() {
    stickers ||= STICKER_EMOJIS.map((emoji, index) => buildMedia({
      kind: 'sticker', id: String(STICKER_ID_BASE + index), emoji,
    }) as StickerMedia);
    return stickers;
  }

  function buildSet(): ProtocolStickerSet {
    return {
      id: STICKER_SET_ID,
      title: 'Orbits',
      shortName: STICKER_SET_SHORT_NAME,
      count: STICKER_EMOJIS.length,
      installedAt: isInstalled ? getWorld(state).epoch : undefined,
    };
  }

  function buildEmojiSet(): ProtocolStickerSet {
    return {
      id: EMOJI_SET_ID,
      title: 'Garden Emoji',
      shortName: EMOJI_SET_SHORT_NAME,
      count: CUSTOM_EMOJIS.length,
      installedAt: getWorld(state).epoch,
      isEmoji: true,
    };
  }

  return {
    installed: () => Promise.resolve(isInstalled ? [buildSet()] : []),

    set(query) {
      if ('id' in query ? query.id === EMOJI_SET_ID : query.shortName === EMOJI_SET_SHORT_NAME) {
        return Promise.resolve({ set: buildEmojiSet(), stickers: CUSTOM_EMOJIS });
      }

      const isKnown = 'id' in query ? query.id === STICKER_SET_ID : query.shortName === STICKER_SET_SHORT_NAME;
      return Promise.resolve(isKnown ? { set: buildSet(), stickers: getStickers() } : undefined);
    },

    recent: () => Promise.resolve(
      getStickers().slice(0, RECENT_STICKER_COUNT).filter(({ ref }) => !forgotten?.has(ref)),
    ),

    favorites: () => Promise.resolve(getStickers().filter(({ ref }, index) => (
      favorites.get(ref) ?? (index >= FAVORITE_STICKERS[0] && index < FAVORITE_STICKERS[1])
    ))),

    setInstalled(setId, shouldInstall) {
      if (setId === STICKER_SET_ID) isInstalled = shouldInstall;
      return Promise.resolve();
    },

    setFavorite(sticker, isFavorite) {
      favorites.set(sticker, isFavorite);
      return Promise.resolve();
    },

    forgetRecent(sticker) {
      forgotten = new Set([...forgotten ?? [], ...sticker ? [sticker] : getStickers().map(({ ref }) => ref)]);
      return Promise.resolve();
    },

    forEmoji: (emoji) => Promise.resolve(getStickers().filter((sticker) => sticker.emoji === emoji)),
    search: (text) => Promise.resolve(
      [buildSet()].filter(({ title }) => title.toLocaleLowerCase().includes(text.toLocaleLowerCase())),
    ),
    customEmoji: (refs) => Promise.resolve(CUSTOM_EMOJIS.filter(({ ref }) => refs.includes(ref))),
    customEmojiSets: () => Promise.resolve([buildEmojiSet()]),
  };
}

export function createGifsPort(): GifsPort {
  let gifs: SavedGif[] | undefined;
  let savedRefs: MediaRef[] | undefined;

  function getGifs() {
    gifs ||= Array.from({ length: GIF_COUNT + FOUND_GIF_COUNT }, (_, index) => buildMedia({
      kind: 'video',
      id: String(GIF_ID_BASE + index),
      width: GIF_SIZE,
      height: GIF_SIZE,
      duration: GIF_DURATION,
      isGif: true,
    }) as SavedGif);
    return gifs;
  }

  function getSavedRefs() {
    savedRefs ||= getGifs().slice(0, GIF_COUNT).map(({ ref }) => ref);
    return savedRefs;
  }

  return {
    saved: () => Promise.resolve(getGifs().filter(({ ref }) => getSavedRefs().includes(ref))),

    setSaved(gif, isSaved) {
      const others = getSavedRefs().filter((ref) => ref !== gif);
      savedRefs = isSaved ? [...others, gif] : others;
      return Promise.resolve();
    },

    search: () => Promise.resolve({ items: getGifs().slice(GIF_COUNT) }),
  };
}

function getReactionKey(reaction: ProtocolReaction) {
  return 'emoji' in reaction ? reaction.emoji : reaction.customEmoji;
}

export function createTypingPort(): TypingPort {
  return { send: () => Promise.resolve() };
}

function getMessageKey({ chat, id }: MessageRef) {
  return `${getPeerKey(chat)}/${id}`;
}
