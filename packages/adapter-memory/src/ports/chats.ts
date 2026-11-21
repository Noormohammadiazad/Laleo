// SPDX-License-Identifier: GPL-3.0-only

import type {
  ChatFolder, ChatsPort, FoldersPort, PeerRef,
} from '@laleo/protocol';

import type { MemoryState } from '../state';
import type { ChatRecord } from '../world';

import {
  addEvent, buildEntry, getMembers, getReadState, updateChat, updateProfileDetails,
} from '../chatState';
import { collectPeers, isDefined } from '../collect';
import { emit, getWorld, requireChat } from '../state';
import { getLastMessage, getPeerKey, PEERS } from '../world';
import { parseFormattedText } from '../world/text';
import { findCallId } from './groupCalls';
import { createSwitch } from './settings';

const FOLDER_COUNT = 2;

export function createChatsPort(state: MemoryState): ChatsPort {
  return {
    // Pinned chats lead the first page; the rest follow by their last message, newest first
    list({ isArchived, cursor, limit }) {
      const records = [...getWorld(state).chats.values()]
        .filter(({ chat, isUnlisted, ...record }) => (
          !isUnlisted && !chat.isFeedOnly && Boolean(record.isArchived) === Boolean(isArchived)
        ));
      const pinned = records.filter((record) => record.isPinned);
      const byDate = records.filter((record) => !record.isPinned).sort(compareByLastMessage);

      const start = cursor ? Number(cursor) : 0;
      const page = byDate.slice(start, start + limit);
      const pageRecords = cursor ? page : [...pinned, ...page];
      const { users, chats } = collectPeers(state, pageRecords, pageRecords.map(getLastMessage).filter(isDefined));

      return Promise.resolve({
        pinned: cursor ? undefined : pinned.map(buildEntry),
        items: page.map(buildEntry),
        users,
        chats,
        next: start + limit < byDate.length ? String(start + limit) : undefined,
        total: records.length,
      });
    },

    full(ref) {
      const { chats, users } = getWorld(state);
      const record = chats.get(getPeerKey(ref));
      if (!record) return Promise.resolve(undefined);

      const members = record.memberIds && !record.isUnlisted ? getMembers(state, record) : undefined;
      return Promise.resolve({
        ...record.details,
        about: record.about,
        members,
        inviteHash: record.invites?.find(({ isPrimary }) => isPrimary)?.hash,
        pendingRequests: record.requests?.length,
        linkedChat: record.linkedChat,
        callId: record.chat.hasCall ? findCallId(state, ref) : undefined,
        users: members?.map(({ user }) => users.get(user.id)!).filter(Boolean),
        chats: [record.linkedChat, record.details?.sender].filter(isDefined)
          .map((peer) => chats.get(getPeerKey(peer))?.chat).filter(isDefined),
      });
    },

    entry(ref) {
      const record = getWorld(state).chats.get(getPeerKey(ref));
      if (!record) return Promise.resolve(undefined);

      const { users, chats } = collectPeers(state, [record], [getLastMessage(record)].filter(isDefined));
      return Promise.resolve({ items: [buildEntry(record)], users, chats });
    },

    setPinned(chat, isPinned) {
      requireChat(state, chat).isPinned = isPinned || undefined;
      emit(state, { type: 'chat.pin', chat, isPinned });
      return Promise.resolve();
    },

    setArchived(chat, isArchived) {
      requireChat(state, chat).isArchived = isArchived || undefined;
      emit(state, { type: 'chat.archive', chat, isArchived });
      return Promise.resolve();
    },

    setNotify(chat, settings) {
      const record = requireChat(state, chat);
      record.notify = { ...record.notify, ...settings };
      emit(state, { type: 'chat.notify', chat, settings: record.notify });
      return Promise.resolve();
    },

    setUnreadMark(chat, isMarked) {
      const record = requireChat(state, chat);
      record.read = { ...getReadState(record), hasUnreadMark: isMarked || undefined };
      emit(state, { type: 'chat.unreadMark', chat, isMarked });
      return Promise.resolve();
    },

    setProtected(user, isProtected) {
      const { protectedBy = [] } = getWorld(state).userDetails.get(user.id) ?? {};
      const others = protectedBy.filter((side) => side !== 'self');
      const record = requireChat(state, user);
      updateProfileDetails(state, user.id, { protectedBy: isProtected ? [...others, 'self'] : others });
      updateChat(state, record, { isProtected: isProtected || others.length ? true : undefined });
      addEvent(state, record, { type: 'protectionChanged', isProtected });
      return Promise.resolve();
    },
  };
}

export function createFoldersPort(state: MemoryState): FoldersPort {
  let lastFolderId = FOLDER_COUNT + 1;
  let folders: ChatFolder[] = [
    {
      id: '2',
      title: { text: 'Work' },
      emoji: '💼',
      includeKinds: ['groups', 'channels'],
      includedChats: [],
      excludedChats: [],
    },
    {
      id: '3',
      title: parseFormattedText('فارسی'),
      includedChats: [PEERS.leila, PEERS.persianGroup] as PeerRef[],
      excludedChats: [],
    },
  ];

  function saveFolders(changed: ChatFolder[]) {
    folders = changed;
    emit(state, { type: 'folders', folders });
    return Promise.resolve();
  }

  return {
    list: () => Promise.resolve(folders),

    create(change) {
      const folder = { ...change, id: String(++lastFolderId) };
      return saveFolders([...folders, folder]).then(() => folder);
    },

    edit: (id, change) => saveFolders(folders.map((folder) => (folder.id === id ? { ...change, id } : folder))),
    delete: (id) => saveFolders(folders.filter((folder) => folder.id !== id)),
    reorder: (ids) => saveFolders([...folders].sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))),
    tags: createSwitch(),
  };
}

function compareByLastMessage(left: ChatRecord, right: ChatRecord) {
  const dateDifference = (getLastMessage(right)?.date ?? 0) - (getLastMessage(left)?.date ?? 0);
  return dateDifference || (getPeerKey(left.chat.ref) < getPeerKey(right.chat.ref) ? -1 : 1);
}
