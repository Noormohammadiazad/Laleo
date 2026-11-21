// SPDX-License-Identifier: GPL-3.0-only

import type {
  Draft, LinkPreview, MessagesPort, PeerRef, Poll, ProtocolMessage, SendRequest,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';
import type { ChatRecord } from '../world';

import {
  addEvent, addMessage, countUnread, deleteMessages, editMessage, getThreadMessages, isSamePeer, MAX_TIMEOUT_MS,
  patchMessage, requireMessage, updateChat,
} from '../chatState';
import { collectSenders } from '../collect';
import { answerInDemo } from '../demo';
import {
  buildUserRef, emit, getNow, getWorld, pause, requireChat,
} from '../state';
import {
  getChatMessages, getPeerKey, SELF_ID, SELF_REF,
} from '../world';
import { ARTICLE_URL, LINK_PREVIEW } from '../world/showcase';
import { addCommentsRoot, updateComments } from './topics';

// Long enough for the pending state to render, short enough for tests
const SEND_DELAY_MS = 400;
const READ_STEP_SECONDS = 90;
const SCHEDULED_ID_BASE = 1_000_000;
const MS_IN_SECOND = 1000;

// Message ids are per-chat sequence numbers
export function createMessagesPort(state: MemoryState): MessagesPort {
  let lastScheduledId = SCHEDULED_ID_BASE;
  let defaultAutoDelete = 0;

  function buildPage(messages: ProtocolMessage[], total: number) {
    return { items: messages, ...collectSenders(state, messages), total };
  }

  function requireScheduled(chat: PeerRef, id: string) {
    const record = requireChat(state, chat);
    const message = record.scheduled?.find(({ ref }) => ref.id === id);
    if (!message) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown scheduled message ${id}` });
    return { record, message };
  }

  function dropScheduled(chat: PeerRef, ids: string[]) {
    const record = requireChat(state, chat);
    const dropped = record.scheduled?.filter(({ ref }) => ids.includes(ref.id)) ?? [];
    record.scheduled = record.scheduled?.filter((message) => !dropped.includes(message));
    emit(state, { type: 'scheduled.delete', chat, ids: dropped.map(({ ref }) => ref.id) });
    return dropped;
  }

  function saveScheduled(record: ChatRecord, message: ProtocolMessage, clientId?: string) {
    record.scheduled = [...(record.scheduled ?? []).filter(({ ref }) => ref.id !== message.ref.id), message];
    emit(state, { type: 'scheduled.upsert', message, clientId });
    sendWhenDue(message);
    return message;
  }

  function sendWhenDue(message: ProtocolMessage) {
    const delay = Math.max(message.date - getNow(), 0) * MS_IN_SECOND;
    if (delay > MAX_TIMEOUT_MS) return;

    setTimeout(() => {
      const { chat, id } = message.ref;
      if (state.context && requireChat(state, chat).scheduled?.includes(message)) sendScheduled(chat, [id]);
    }, delay);
  }

  function sendScheduled(chat: PeerRef, ids: string[]) {
    dropScheduled(chat, ids).forEach(({ ref, date, repeatSeconds, ...content }) => {
      const record = requireChat(state, chat);
      addMessage(state, record, content);
      if (repeatSeconds) saveScheduled(record, { ...content, ref, date: date + repeatSeconds, repeatSeconds });
    });
  }

  return {
    history({
      chat, thread, anchor, direction, isAnchorIncluded, limit,
    }) {
      const messages = getThreadMessages(requireChat(state, chat), thread);
      if (limit <= 0) return Promise.resolve(buildPage([], messages.length));

      let window: ProtocolMessage[];
      if (direction === 'older') {
        const end = anchor !== undefined ? findPosition(messages, anchor, isAnchorIncluded) : messages.length;
        window = messages.slice(Math.max(end - limit, 0), end);
      } else {
        const start = anchor !== undefined ? findPosition(messages, anchor, !isAnchorIncluded) : messages.length;
        window = messages.slice(start, start + limit);
      }

      return Promise.resolve(buildPage([...window].reverse(), messages.length));
    },

    byIds(chat, ids) {
      const wanted = new Set(ids);
      const messages = getChatMessages(requireChat(state, chat));
      return Promise.resolve(buildPage(messages.filter(({ ref }) => wanted.has(ref.id)), messages.length));
    },

    // Plays the server: after a short delay the message gets the next id and is echoed with the client id
    async send(request) {
      const {
        chat, clientId, thread, sendAt, repeatSeconds,
      } = request;
      const record = requireChat(state, chat);
      await pause(SEND_DELAY_MS);

      const content = buildContent(request);
      if (sendAt) {
        return saveScheduled(record, {
          ref: { chat, id: String(++lastScheduledId) },
          date: sendAt,
          sender: buildUserRef(SELF_ID),
          isOutgoing: true,
          repeatSeconds,
          ...content,
        }, clientId);
      }

      const message = addMessage(state, record, content, clientId);
      if (record.chat.isBroadcast && record.linkedChat) addCommentsRoot(state, record, message);
      if (thread) updateComments(state, record, thread);
      if (state.demo) void answerInDemo(state, record, message);
      return message;
    },

    markRead(chat, upTo, thread) {
      const record = requireChat(state, chat);
      const messages = getThreadMessages(record, thread);
      const lastReadId = upTo ?? messages[messages.length - 1]?.ref.id;
      const change = {
        lastReadInboxId: lastReadId, unreadCount: lastReadId ? countUnread(messages, lastReadId) : 0,
      };

      if (!thread) {
        record.read = { ...record.read, ...change, unreadMentionIds: undefined };
        return Promise.resolve();
      }

      record.topics = record.topics?.map((topic) => (
        topic.id === thread ? { ...topic, read: { ...topic.read, ...change } } : topic
      ));
      record.threadReads = new Map(record.threadReads).set(thread, change);
      return Promise.resolve();
    },

    markSeen(chat, what) {
      const record = requireChat(state, chat);
      const field = what === 'mentions' ? 'unreadMentionIds' : 'unreadReactionIds';
      record.read = { unreadCount: 0, ...record.read, [field]: undefined };
      return Promise.resolve();
    },

    pinned(chat, thread) {
      const messages = getThreadMessages(requireChat(state, chat), thread);
      return Promise.resolve(buildPage(messages.filter(({ isPinned }) => isPinned).reverse(), messages.length));
    },

    setPinned(ref, isPinned, { isSilent }) {
      const message = patchMessage(state, ref, { isPinned: isPinned || undefined });
      emit(state, {
        type: 'message.pin', chat: ref.chat, ids: [ref.id], isPinned,
      });
      const record = requireChat(state, ref.chat);
      if (isPinned && !isSilent && !record.chat.isBroadcast) {
        addEvent(state, record, { type: 'messagePinned' }, { replyTo: ref.id, thread: message.thread });
      }
      return Promise.resolve();
    },

    unpinAll(chat, thread) {
      const pinned = getThreadMessages(requireChat(state, chat), thread).filter(({ isPinned }) => isPinned);
      pinned.forEach(({ ref }) => patchMessage(state, ref, { isPinned: undefined }));
      emit(state, {
        type: 'message.pin', chat, ids: pinned.map(({ ref }) => ref.id), isPinned: false,
      });
      return Promise.resolve();
    },

    edit(ref, draft) {
      const { media } = requireMessage(state, ref);
      return Promise.resolve(editMessage(state, ref, {
        ...buildDraftContent(draft), media: draft.media ?? media, editedAt: getNow(),
      }));
    },

    delete(chat, ids) {
      const record = requireChat(state, chat);
      const removed = new Set(ids);
      const threads = new Set(getChatMessages(record)
        .filter(({ ref, thread }) => removed.has(ref.id) && thread).map(({ thread }) => thread!));
      deleteMessages(state, record, ids);
      threads.forEach((thread) => updateComments(state, record, thread));
      return Promise.resolve();
    },

    deleteFrom(chat, sender) {
      const record = requireChat(state, chat);
      const sent = getChatMessages(record).filter((message) => isSamePeer(message.sender, sender));
      deleteMessages(state, record, sent.map(({ ref }) => ref.id));
      return Promise.resolve();
    },

    clear(chat, _scope, { shouldLeave }) {
      const record = requireChat(state, chat);
      record.messages = [];
      record.read = { unreadCount: 0 };
      emit(state, { type: 'chat.clear', chat });
      if (shouldLeave) {
        getWorld(state).chats.delete(getPeerKey(chat));
        emit(state, { type: 'chat.removed', chat });
      }
      return Promise.resolve();
    },

    async forward({
      from, ids, to, thread, clientIds, isAnonymous, hasNoCaptions, isSilent, sendAt, sendAs,
    }) {
      const source = requireChat(state, from);
      const target = requireChat(state, to);
      if (source.chat.isProtected) throw new ProtocolError({ code: 'FORBIDDEN', message: 'The chat is protected' });
      await pause(SEND_DELAY_MS);

      return ids.map((id, index) => {
        const {
          text, media, poll, todo, article, linkPreview, sender, date, forward, ref,
        } = requireMessage(state, { chat: from, id });
        const isPublic = source.chat.ref.kind === 'channel';
        const content: Partial<ProtocolMessage> = {
          text: media && hasNoCaptions ? undefined : text,
          media,
          poll,
          todo,
          article,
          linkPreview,
          thread,
          isSilent,
          forward: isAnonymous ? undefined : forward ?? { date, sender, message: isPublic ? ref : undefined },
          ...(sendAs && { sender: sendAs, isOutgoing: true as const }),
        };
        return sendAt ? saveScheduled(target, {
          ref: { chat: to, id: String(++lastScheduledId) },
          date: sendAt,
          sender: buildUserRef(SELF_ID),
          isOutgoing: true,
          ...content,
        }, clientIds[index]) : addMessage(state, target, content, clientIds[index]);
      });
    },

    saveDraft(chat, draft, thread) {
      const record = requireChat(state, chat);
      const saved = draft && { ...draft, date: getNow() };
      record.drafts ||= new Map();
      if (saved) {
        record.drafts.set(thread ?? '', saved);
      } else {
        record.drafts.delete(thread ?? '');
      }
      emit(state, {
        type: 'draft', chat, thread, draft: saved,
      });
      return Promise.resolve();
    },

    // The other members read a message one after another; in a direct chat, once the other side saw it
    readers(ref) {
      const record = requireChat(state, ref.chat);
      const { date } = requireMessage(state, ref);
      const isRead = Number(record.read?.lastReadOutboxId ?? 0) >= Number(ref.id);
      const ids = record.memberIds?.filter((id) => id !== SELF_ID) ?? (isRead ? [ref.chat.id] : []);
      return Promise.resolve(ids.map((id, index) => ({
        user: buildUserRef(id), readAt: date + (index + 1) * READ_STEP_SECONDS,
      })));
    },

    link(ref) {
      const { chat } = requireChat(state, ref.chat);
      const handle = chat.handles?.find(({ kind }) => kind !== 'domain')?.value;
      return Promise.resolve(handle ? `${state.webPrefix}${handle}/${ref.id}` : undefined);
    },

    linkPreview: (text) => Promise.resolve(findLinkPreview(text.text)),

    atDate(chat, date) {
      const messages = getChatMessages(requireChat(state, chat));
      return Promise.resolve((messages.find((message) => message.date >= date) ?? messages[messages.length - 1])?.ref);
    },

    autoDelete: {
      default: () => Promise.resolve(defaultAutoDelete),

      setDefault(seconds) {
        defaultAutoDelete = seconds;
        return Promise.resolve();
      },

      set(chat, seconds) {
        const record = requireChat(state, chat);
        updateChat(state, record, { autoDeleteSeconds: seconds || undefined });
        addEvent(state, record, { type: 'autoDeleteChanged', seconds });
        return Promise.resolve();
      },
    },

    // In a group of their own, the user can also write as one of their channels
    senders: {
      list(chat) {
        const { users, chats } = getWorld(state);
        const { membership, isBroadcast } = requireChat(state, chat).chat;
        const channels = membership?.role === 'owner' && !isBroadcast
          ? [...chats.values()].map((record) => record.chat)
            .filter((item) => item.isBroadcast && item.membership?.role === 'owner') : [];
        return Promise.resolve({
          peers: [SELF_REF, ...channels.map(({ ref }) => ref)], users: [users.get(SELF_ID)!], chats: channels,
        });
      },

      setDefault(chat, sender) {
        const record = requireChat(state, chat);
        record.details = { ...record.details, sender: sender.id === SELF_ID ? undefined : sender };
        return Promise.resolve();
      },
    },

    scheduled: {
      list(chat) {
        const messages = [...requireChat(state, chat).scheduled ?? []].sort((a, b) => b.date - a.date);
        return Promise.resolve(buildPage(messages, messages.length));
      },

      edit({ chat, id }, draft) {
        const { record, message } = requireScheduled(chat, id);
        return Promise.resolve(saveScheduled(record, {
          ...message, ...buildDraftContent(draft), media: draft.media ?? message.media, editedAt: getNow(),
        }));
      },

      sendNow(chat, ids) {
        sendScheduled(chat, ids);
        return Promise.resolve();
      },

      reschedule({ chat, id }, sendAt, repeatSeconds) {
        const { record, message } = requireScheduled(chat, id);
        saveScheduled(record, { ...message, date: sendAt, repeatSeconds });
        return Promise.resolve();
      },

      delete(chat, ids) {
        dropScheduled(chat, ids);
        return Promise.resolve();
      },
    },
  };
}

function buildContent({
  draft, replyTo, replyQuote, replyToStory, thread, albumId, isSilent, sendAs,
}: SendRequest): Partial<ProtocolMessage> {
  return {
    ...(sendAs && { sender: sendAs, isOutgoing: true as const }),
    ...buildDraftContent(draft), media: draft.media, replyTo, replyQuote, replyToStory, thread, albumId, isSilent,
  };
}

function buildDraftContent({
  text, poll, todo, article, hasNoLinkPreview,
}: Draft): Partial<ProtocolMessage> {
  return {
    text,
    todo,
    article,
    poll: poll && buildPoll(poll),
    linkPreview: hasNoLinkPreview || !text ? undefined : findLinkPreview(text.text),
  };
}

let lastPollId = 0;

function buildPoll({ options, correctOptions, ...poll }: NonNullable<Draft['poll']>): Poll {
  return {
    ...poll,
    id: `poll-own-${++lastPollId}`,
    options: options.map((text, index) => ({
      id: String(index), text, voteCount: 0, isCorrect: correctOptions?.includes(index) ? true : undefined,
    })),
    isOwn: true,
    totalVoters: 0,
  };
}

function findLinkPreview(text: string): LinkPreview | undefined {
  return text.includes(ARTICLE_URL) ? LINK_PREVIEW : undefined;
}

// The index of a message, or right after it. An anchor that is gone points at where it was.
export function findPosition(messages: ProtocolMessage[], id: string, isAfter?: boolean) {
  const index = messages.findIndex(({ ref }) => ref.id === id);
  if (index !== -1) return isAfter ? index + 1 : index;

  const nextIndex = messages.findIndex(({ ref }) => Number(ref.id) > Number(id));
  return nextIndex !== -1 ? nextIndex : messages.length;
}
