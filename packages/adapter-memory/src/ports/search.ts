// SPDX-License-Identifier: GPL-3.0-only

import type {
  ChatKind, Handle, ProtocolChat, ProtocolMessage, ProtocolUser, SearchPort, SearchQuery, SharedMediaKind,
} from '@laleo/protocol';

import type { MemoryState } from '../state';

import { getThreadMessages } from '../chatState';
import { collectPeers, collectSenders } from '../collect';
import { getWorld, requireChat } from '../state';
import { getChatMessages, getPeerKey } from '../world';
import { findPosition } from './messages';

const MAX_FOUND_PEERS = 20;

export function createSearchPort(state: MemoryState): SearchPort {
  return {
    messages(query) {
      const {
        chat, thread, anchor, direction, isAnchorIncluded, limit,
      } = query;
      const messages = getThreadMessages(requireChat(state, chat), thread);
      const position = anchor !== undefined
        ? findPosition(messages, anchor, (direction === 'older') === Boolean(isAnchorIncluded)) : undefined;

      const range = direction === 'older' ? messages.slice(0, position) : messages.slice(position);
      const found = range.filter((message) => matchesQuery(message, query));
      const window = direction === 'older' ? found.slice(Math.max(found.length - limit, 0)) : found.slice(0, limit);

      return Promise.resolve({
        items: window.reverse(),
        ...collectSenders(state, window),
        total: messages.filter((message) => matchesQuery(message, query)).length,
      });
    },

    global({
      chatKind, after = 0, before = Infinity, cursor, limit, ...query
    }) {
      const found = getListedRecords(state)
        .filter(({ chat }) => !chatKind || getChatKind(chat) === chatKind)
        .flatMap(getChatMessages)
        .filter((message) => message.date >= after && message.date <= before && matchesQuery(message, query))
        .sort((left, right) => right.date - left.date);
      const start = Number(cursor ?? 0);
      const end = start + limit;
      const items = found.slice(start, end);
      const { users, chats } = collectPeers(
        state, items.map(({ ref }) => requireChat(state, ref.chat)).filter(isFirst), items,
      );
      return Promise.resolve({
        items, users, chats, next: end < found.length ? String(end) : undefined, total: found.length,
      });
    },

    publicPosts({ text, cursor, limit }) {
      const found = [...getWorld(state).chats.values()]
        .filter(({ chat }) => chat.isBroadcast && chat.handles?.length)
        .flatMap(getChatMessages)
        .filter((message) => matchesQuery(message, { text }))
        .sort((left, right) => right.date - left.date);
      const start = Number(cursor ?? 0);
      const end = start + limit;
      const items = found.slice(start, end);
      return Promise.resolve({
        items,
        ...collectSenders(state, items),
        next: end < found.length ? String(end) : undefined,
        total: found.length,
      });
    },

    // Everybody has a name; only some have a handle. People come before groups and channels.
    peers(text) {
      const { users, chats } = getWorld(state);
      const value = text.replace(/^@/, '').toLocaleLowerCase();
      const isMatch = (name: string, handles?: Handle[]) => (
        ` ${name.toLocaleLowerCase()}`.includes(` ${value}`)
        || handles?.some((handle) => handle.value.toLowerCase().startsWith(value))
      );
      const foundUsers = [...users.values()].filter(({ firstName, lastName = '', handles }) => (
        isMatch(`${firstName} ${lastName}`, handles)
      ));
      const foundChats = [...chats.values()]
        .filter(({ chat }) => chat.ref.kind !== 'user' && isMatch(chat.title!, chat.handles));
      const isKnownUser = ({ ref, isContact }: ProtocolUser) => {
        const record = chats.get(getPeerKey(ref));
        return isContact || Boolean(record && !record.isUnlisted);
      };

      return Promise.resolve({
        known: [
          ...foundUsers.filter(isKnownUser).map(({ ref }) => ref),
          ...foundChats.filter(({ isUnlisted }) => !isUnlisted).map(({ chat }) => chat.ref),
        ].slice(0, MAX_FOUND_PEERS),
        others: [
          ...foundUsers.filter((user) => !isKnownUser(user)).map(({ ref }) => ref),
          ...foundChats.filter(({ isUnlisted, chat }) => isUnlisted && chat.handles).map(({ chat }) => chat.ref),
        ].slice(0, MAX_FOUND_PEERS),
        users: foundUsers,
        chats: foundChats.map(({ chat }) => chat),
      });
    },
  };
}

function getListedRecords(state: MemoryState) {
  return [...getWorld(state).chats.values()].filter(({ isUnlisted }) => !isUnlisted);
}

function getChatKind({ ref, isBroadcast }: ProtocolChat): ChatKind {
  if (ref.kind === 'user') return 'users';
  return isBroadcast ? 'channels' : 'groups';
}

function isFirst<T>(item: T, index: number, items: T[]) {
  return items.indexOf(item) === index;
}

function matchesQuery(message: ProtocolMessage, { text, kind, sender }: Pick<SearchQuery, 'text' | 'kind' | 'sender'>) {
  if (sender && (!message.sender || getPeerKey(message.sender) !== getPeerKey(sender))) return false;
  if (kind && !isOfKind(message, kind)) return false;

  return !text || Boolean(message.text?.text.toLocaleLowerCase().includes(text.toLocaleLowerCase()));
}

function isOfKind({ media, text }: ProtocolMessage, kind: SharedMediaKind) {
  const isLoop = media?.type === 'video' && Boolean(media.isGif);
  const isRound = media?.type === 'video' && Boolean(media.isRound);

  switch (kind) {
    case 'media':
      return media?.type === 'photo' || (media?.type === 'video' && !isLoop && !isRound);
    case 'gifs':
      return isLoop;
    case 'voice':
      return media?.type === 'voice' || isRound;
    case 'links':
      return Boolean(text?.entities?.some(({ type }) => type === 'url' || type === 'textUrl'));
    case 'audio':
      return media?.type === 'audio';
    case 'documents':
      return media?.type === 'document';
  }
}
