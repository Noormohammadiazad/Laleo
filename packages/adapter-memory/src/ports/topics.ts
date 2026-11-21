// SPDX-License-Identifier: GPL-3.0-only

import type {
  CommentsPort, CommentsSummary, PeerRef, ProtocolMessage, Topic, TopicsPort,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';
import type { ChatRecord } from '../world';

import {
  addEvent, addMessage, findRecordOf, getThreadMessages, isSamePeer, patchMessage, requireMessage, updateChat,
} from '../chatState';
import { collectSenders, isDefined } from '../collect';
import {
  emit, getNow, getWorld, requireChat,
} from '../state';
import { getChatMessages, SELF_REF } from '../world';
import { COMMENTS_ROOT_ID, getDiscussedPostId } from '../world/showcase';

const RECENT_COMMENTER_COUNT = 3;
const GENERAL_ID = 'topic-general';

export function createTopicsPort(state: MemoryState): TopicsPort {
  let lastTopicId = 0;

  function buildPage(record: ChatRecord, topics: Topic[]) {
    const items = topics.map((topic) => withLastMessage(record, topic));
    return { items, ...collectSenders(state, items.map(({ lastMessage }) => lastMessage).filter(isDefined)) };
  }

  function saveTopic(record: ChatRecord, topic: Topic) {
    record.topics = [...record.topics!.filter(({ id }) => id !== topic.id), topic];
    emit(state, { type: 'topic.upsert', chat: record.chat.ref, topic: withLastMessage(record, topic) });
  }

  function requireTopic(chat: PeerRef, topicId: string) {
    const record = requireChat(state, chat);
    const topic = record.topics?.find(({ id }) => id === topicId);
    if (!topic) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown topic ${topicId}` });
    return { record, topic };
  }

  return {
    list(chat, { text, cursor, limit }) {
      const record = requireChat(state, chat);
      const topics = (record.topics ?? [])
        .filter(({ title }) => !text || title.toLocaleLowerCase().includes(text.toLocaleLowerCase()))
        .map((topic) => withLastMessage(record, topic))
        .sort((left, right) => (
          Number(right.isPinned ?? false) - Number(left.isPinned ?? false) || getTopicDate(right) - getTopicDate(left)
        ));
      const start = Number(cursor ?? 0);
      const end = start + limit;
      return Promise.resolve({
        ...buildPage(record, topics.slice(start, end)),
        next: end < topics.length ? String(end) : undefined,
        total: topics.length,
      });
    },

    byIds(chat, ids) {
      const record = requireChat(state, chat);
      return Promise.resolve(buildPage(record, (record.topics ?? []).filter(({ id }) => ids.includes(id))));
    },

    create(chat, { title, iconColor, icon }) {
      const record = requireChat(state, chat);
      const topic: Topic = {
        id: `topic-own-${++lastTopicId}`,
        title,
        iconColor,
        icon,
        createdAt: getNow(),
        creator: SELF_REF,
        read: { unreadCount: 0 },
      };
      saveTopic(record, topic);
      addEvent(state, record, {
        type: 'topicCreated', title, iconColor, icon,
      }, { thread: topic.id });
      return Promise.resolve(withLastMessage(record, topic));
    },

    edit(chat, id, { title, icon, isClosed, isHidden }) {
      const { record, topic } = requireTopic(chat, id);
      saveTopic(record, {
        ...topic,
        title: title ?? topic.title,
        icon: icon ?? topic.icon,
        isClosed: (isClosed ?? topic.isClosed) || undefined,
        isHidden: (isHidden ?? topic.isHidden) || undefined,
      });
      if (title || isClosed !== undefined) {
        addEvent(state, record, { type: 'topicEdited', title, isClosed }, { thread: id });
      }
      return Promise.resolve();
    },

    delete(chat, id) {
      const { record } = requireTopic(chat, id);
      const refs = getThreadMessages(record, id).map(({ ref }) => ref);
      record.messages = getChatMessages(record).filter(({ thread }) => thread !== id);
      record.topics = record.topics!.filter((topic) => topic.id !== id);
      emit(state, [{ type: 'message.delete', refs }, { type: 'topic.delete', chat, id }]);
      return Promise.resolve();
    },

    setPinned(chat, id, isPinned) {
      const { record, topic } = requireTopic(chat, id);
      saveTopic(record, { ...topic, isPinned: isPinned || undefined });
      return Promise.resolve();
    },

    setNotify(chat, id, settings) {
      const { record, topic } = requireTopic(chat, id);
      const notify = { ...topic.notify, ...settings };
      record.topics = record.topics!.map((item) => (item.id === id ? { ...topic, notify } : item));
      emit(state, {
        type: 'chat.notify', chat, thread: id, settings: notify,
      });
      return Promise.resolve();
    },

    setEnabled(chat, isEnabled) {
      const record = requireChat(state, chat);
      record.topics = isEnabled ? record.topics ?? [{
        id: GENERAL_ID, title: 'General', createdAt: getNow(), read: { unreadCount: 0 },
      }] : undefined;
      updateChat(state, record, { topics: isEnabled ? { generalId: GENERAL_ID } : undefined });
      return Promise.resolve();
    },
  };
}

export function createCommentsPort(state: MemoryState): CommentsPort {
  return {
    open(ref) {
      const post = requireChat(state, ref.chat);
      const hasLinkedGroup = Boolean(post.chat.isBroadcast);
      const rootId = hasLinkedGroup ? getRootId(post, ref.id) : ref.id;
      if (!rootId) throw new ProtocolError({ code: 'NOT_FOUND', message: 'The post has no comments' });

      const group = hasLinkedGroup ? requireChat(state, post.linkedChat!) : post;
      const root = requireMessage(state, { chat: group.chat.ref, id: rootId });
      const messages = getThreadMessages(group, rootId);
      const lastMessage = messages[messages.length - 1];
      const { users, chats } = collectSenders(state, [root, ...messages]);
      return Promise.resolve({
        chat: group.chat.ref,
        root: [root],
        read: group.threadReads?.get(rootId) ?? { unreadCount: 0, lastReadInboxId: lastMessage?.ref.id ?? rootId },
        lastMessage,
        total: messages.length,
        users,
        chats: [...chats.filter(({ ref: { id } }) => id !== group.chat.ref.id), group.chat],
      });
    },

    candidates() {
      const records = [...getWorld(state).chats.values()].filter(({ chat }) => (
        chat.ref.kind === 'channel' && !chat.isBroadcast && chat.membership?.role === 'owner'
      ));
      return Promise.resolve({ items: records.map(({ chat }) => chat.ref), chats: records.map(({ chat }) => chat) });
    },

    link(channel, group) {
      const record = requireChat(state, channel);
      if (record.linkedChat) requireChat(state, record.linkedChat).linkedChat = undefined;
      record.linkedChat = group;
      if (group) requireChat(state, group).linkedChat = channel;
      return Promise.resolve();
    },
  };
}

// The group gets a copy of every post of its channel, which the comments hang from
export function addCommentsRoot(state: MemoryState, channel: ChatRecord, post: ProtocolMessage) {
  const group = requireChat(state, channel.linkedChat!);
  const root = addMessage(state, group, {
    sender: channel.chat.ref,
    text: post.text,
    media: post.media,
    poll: post.poll,
    article: post.article,
    linkPreview: post.linkPreview,
    forward: { date: post.date, sender: channel.chat.ref, message: post.ref },
  });
  channel.commentRoots = new Map(getCommentRoots(channel)).set(post.ref.id, root.ref.id);
  updateComments(state, group, root.ref.id);
}

// Counts the comments under a post again, after one came or went
export function updateComments(state: MemoryState, group: ChatRecord, rootId: string) {
  const channel = group.linkedChat && findRecordOf(state, ({ chat }) => isSamePeer(chat.ref, group.linkedChat));
  const postId = channel && [...getCommentRoots(channel)].find(([, id]) => id === rootId)?.[0];
  if (!postId) return;

  const message = { chat: channel.chat.ref, id: postId };
  const comments = summarizeComments(group, rootId);
  patchMessage(state, message, { comments });
  emit(state, { type: 'comments', message, comments });
}

export function summarizeComments(group: ChatRecord, rootId: string): CommentsSummary {
  const messages = getThreadMessages(group, rootId);
  const senders = messages.map(({ sender }) => sender).filter(isDefined).reverse();
  return {
    chat: group.chat.ref,
    count: messages.length,
    recent: senders.filter((sender, index) => senders.findIndex((item) => isSamePeer(item, sender)) === index)
      .slice(0, RECENT_COMMENTER_COUNT),
  };
}

function getRootId(channel: ChatRecord, postId: string) {
  return getCommentRoots(channel).get(postId);
}

function getCommentRoots(channel: ChatRecord) {
  return channel.commentRoots ?? new Map([[getDiscussedPostId(), COMMENTS_ROOT_ID]]);
}

function withLastMessage(record: ChatRecord, topic: Topic): Topic {
  const messages = getThreadMessages(record, topic.id);
  return { ...topic, lastMessage: messages[messages.length - 1] };
}

function getTopicDate({ lastMessage, createdAt }: Topic) {
  return lastMessage?.date ?? createdAt;
}
