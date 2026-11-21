// SPDX-License-Identifier: GPL-3.0-only

import type {
  ChatFolder, FeedPort, FeedPosition, MessageRef, PeerRef, ProtocolMessage,
} from '@laleo/protocol';

import type { MemoryState } from '../state';
import type { ChatRecord } from '../world';

import { updateChat } from '../chatState';
import { getWorld, requireChat } from '../state';
import { getChatMessages, getPeerKey } from '../world';
import { INTEREST_CATEGORIES } from '../world/showcase';

const DAY = 86400;

// The feed of the channels the user follows, and picks from channels they can find
export function createFeedPort(state: MemoryState, listFolders: () => Promise<ChatFolder[]>): FeedPort {
  const rated = new Map<string, boolean>();
  const hiddenKeys = new Set<string>();
  const shownKeys = new Set<string>();
  let readUpTo: FeedPosition | undefined;
  let selectedInterestIds: string[] = [];

  function getChannels(isFollowed: boolean) {
    return [...getWorld(state).chats.values()]
      .filter((record) => record.chat.isBroadcast && Boolean(record.isUnlisted) !== isFollowed);
  }

  function getPicks(search?: string) {
    const query = search?.trim().toLowerCase();
    const posts = groupAlbums([...getChannels(false), ...getChannels(true)]
      .filter(({ chat }) => chat.handles && !hiddenKeys.has(getPeerKey(chat.ref)))
      .flatMap(getPosts).sort(compareByDate));
    return posts.filter(([first]) => (query !== undefined
      ? first.text?.text.toLowerCase().includes(query) : rated.get(getMessageKey(first.ref)) !== false));
  }

  return {
    async following({ before, limit, sources }) {
      const folders = (await listFolders()).filter(({ id }) => sources.folderIds.includes(id));
      const records = getChannels(true).filter(({ chat, isArchived }) => (
        !(isArchived && sources.excludesArchive)
        && (!folders.length || folders.some((folder) => isInFolder(folder, chat.ref)))
      ));
      const posts = records.flatMap(getPosts).sort(compareByDate);
      const start = before ? posts.findIndex((post) => comparePositions(getPosition(post), before) > 0) : 0;
      const messages = start < 0 ? [] : posts.slice(start, start + limit);
      const firstUnread = posts.find(({ date }) => date < getWorld(state).epoch - DAY);
      return {
        messages,
        chats: getChatsOf(state, messages),
        readUpTo: readUpTo ?? (firstUnread && getPosition(firstUnread)),
      };
    },

    markRead(upTo) {
      readUpTo = upTo;
      return Promise.resolve();
    },

    setFeedOnly(channel, isFeedOnly) {
      updateChat(state, requireChat(state, channel), { isFeedOnly: isFeedOnly ? true : undefined });
      return Promise.resolve();
    },

    recommended: {
      list({ search, limit, shouldRefresh }) {
        if (shouldRefresh) shownKeys.clear();
        const posts = search !== undefined ? getPicks(search).slice(0, limit)
          : getPicks().filter(([first]) => !shownKeys.has(getMessageKey(first.ref))).slice(0, limit);
        if (search === undefined) posts.forEach(([first]) => shownKeys.add(getMessageKey(first.ref)));
        return Promise.resolve({
          posts,
          chats: getChatsOf(state, posts.flat()),
          isMissingInterests: search === undefined && !selectedInterestIds.length ? true as const : undefined,
        });
      },

      rate(post, isLiked) {
        rated.set(getMessageKey(post), isLiked);
        return Promise.resolve();
      },

      hidden({ cursor, limit }) {
        const { chats } = getWorld(state);
        const all = [...hiddenKeys].map((key) => chats.get(key)!.chat);
        const start = Number(cursor ?? 0);
        const next = start + limit < all.length ? String(start + limit) : undefined;
        return Promise.resolve({ chats: all.slice(start, start + limit), total: all.length, next });
      },

      setHidden(channel, isHidden) {
        if (isHidden) {
          hiddenKeys.add(getPeerKey(channel));
        } else {
          hiddenKeys.delete(getPeerKey(channel));
        }
        return Promise.resolve();
      },
    },

    interests: {
      list: () => Promise.resolve({ categories: INTEREST_CATEGORIES, selectedIds: selectedInterestIds }),

      select(ids) {
        selectedInterestIds = ids;
        shownKeys.clear();
        return Promise.resolve();
      },
    },
  };
}

function getPosts(record: ChatRecord) {
  return getChatMessages(record).filter(({ event }) => !event);
}

function getChatsOf(state: MemoryState, messages: ProtocolMessage[]) {
  const keys = new Set(messages.map(({ ref }) => getPeerKey(ref.chat)));
  return [...keys].map((key) => getWorld(state).chats.get(key)!.chat);
}

function groupAlbums(messages: ProtocolMessage[]) {
  const posts = new Map<string, ProtocolMessage[]>();
  messages.forEach((message) => {
    const { ref, albumId } = message;
    const key = albumId ? `${getPeerKey(ref.chat)}/album-${albumId}` : getMessageKey(ref);
    posts.set(key, [message, ...posts.get(key) ?? []]);
  });
  return [...posts.values()];
}

function isInFolder({ includeKinds, includedChats, excludedChats }: ChatFolder, { kind, id }: PeerRef) {
  const isListed = (refs: PeerRef[] = []) => refs.some((ref) => ref.kind === kind && ref.id === id);
  return !isListed(excludedChats) && (isListed(includedChats) || Boolean(includeKinds?.includes('channels')));
}

function getPosition({ ref, date }: ProtocolMessage): FeedPosition {
  return { post: ref, date };
}

function compareByDate(first: ProtocolMessage, second: ProtocolMessage) {
  return comparePositions(getPosition(first), getPosition(second));
}

// The newest first
function comparePositions(first: FeedPosition, second: FeedPosition) {
  return second.date - first.date
    || getPeerKey(second.post.chat).localeCompare(getPeerKey(first.post.chat))
    || Number(second.post.id) - Number(first.post.id);
}

function getMessageKey({ chat, id }: MessageRef) {
  return `${getPeerKey(chat)}/${id}`;
}
