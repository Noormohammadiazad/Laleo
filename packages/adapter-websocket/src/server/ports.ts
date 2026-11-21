// SPDX-License-Identifier: GPL-3.0-only

import type {
  HistoryQuery, Page, ProtocolChat, ProtocolUpdate, SearchQuery, SharedMediaKind, TypingAction,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { RemotePorts } from '../wire';
import type {
  Store, StoredConversation, StoredMessage, StoredUser,
} from './store';

import { MAX_REACTIONS, REACTIONS } from '../limits';
import {
  readCursor, readDraft, readLimit, readList, readMessageId, readObject, readOptionalString, readPeer, readReaction,
  readString, readText, readUserRef,
} from './input';
import { getNow } from './store';
import {
  buildChat, buildEntry, buildMessage, buildMessagePage, buildPeers, buildPresence, buildReactions, buildSession,
  buildUser, buildUserRef, getPeerRef,
} from './views';

export type Caller = {
  store: Store;
  user: StoredUser;
  sessionId: string;
  endSessions: (ids: string[]) => void;
};

// How long someone counts as online after their app last said so
export const ONLINE_LIFETIME = 60;
const MAX_FOUND_PEERS = 20;
const TYPING_ACTIONS = new Set<TypingAction>(['typing', 'recordingVoice', 'recordingVideo', 'uploadingPhoto',
  'uploadingVideo', 'uploadingDocument', 'choosingSticker', 'cancel']);

// The ports of `@laleo/protocol` for one signed-in user. The adapter passes calls on as they are, so this is where a
// backend does what the contract says.
export function createPorts(caller: Caller): RemotePorts {
  const { store, user, sessionId } = caller;

  function requireMessage(conversation: StoredConversation, id: unknown) {
    const messageId = readMessageId(id);
    const message = conversation.messages.find((item) => item.id === messageId);
    if (!message) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown message ${messageId}` });
    return message;
  }

  function openMessage(ref: unknown) {
    const { chat, id } = readObject(ref);
    const conversation = store.getConversation(user, readPeer(chat));
    return { conversation, message: requireMessage(conversation, id) };
  }

  function publishToMembers(
    { memberIds }: StoredConversation, buildUpdates: (member: StoredUser) => ProtocolUpdate[], clientId?: string,
  ) {
    memberIds.forEach((id) => {
      const origin = clientId !== undefined && id === user.id ? { sessionId, clientId } : undefined;
      store.publish(id, buildUpdates(store.users.get(id)!), origin);
    });
  }

  function deleteMessages(conversation: StoredConversation, ids: Set<number>) {
    conversation.messages = conversation.messages.filter(({ id }) => !ids.has(id));
    publishToMembers(conversation, (member) => {
      const chat = getPeerRef(conversation, member);
      return [{ type: 'message.delete', refs: [...ids].map((id) => ({ chat, id: String(id) })) }];
    });
  }

  function getContacts() {
    return [...store.users.values()].filter(({ id }) => id !== user.id);
  }

  return {
    account: {
      self: () => resolve({ user: buildUser(user, user) }),

      sessions: () => resolve({
        sessions: [...store.sessions.values()].filter(({ userId }) => userId === user.id)
          .map((session) => buildSession(session, sessionId)),
      }),

      endSession(id) {
        if (store.sessions.get(readString(id))?.userId === user.id) caller.endSessions([id]);
        return resolve(undefined);
      },

      endOtherSessions() {
        caller.endSessions([...store.sessions.values()]
          .filter(({ id, userId }) => userId === user.id && id !== sessionId).map(({ id }) => id));
        return resolve(undefined);
      },

      setOnline(isOnline) {
        setPresence(store, user, Boolean(isOnline));
        return resolve(undefined);
      },
    },

    peers: {
      users: (refs) => resolve(readList(refs, readUserRef).map(({ id }) => store.users.get(id))
        .filter((item) => item !== undefined).map((item) => buildUser(item, user))),

      resolve(handle) {
        const value = readString(handle).toLowerCase();
        const found = [...store.users.values()].find((item) => item.handle === value);
        return resolve(found && { peer: buildUserRef(found.id), users: [buildUser(found, user)] });
      },

      full(ref) {
        const found = store.users.get(readUserRef(ref).id);
        return resolve(found && { user: buildUser(found, user), commonChatCount: getCommonGroups(found).length });
      },

      commonChats(ref) {
        const found = store.users.get(readUserRef(ref).id);
        return resolve(found ? getCommonGroups(found).map((group) => getPeerRef(group, user)) : []);
      },
    },

    chats: {
      list({ isArchived, cursor, limit }) {
        // Nothing can be archived yet, so the archive is empty
        const conversations = isArchived ? [] : store.listConversations(user.id)
          .sort((left, right) => getLastDate(right) - getLastDate(left) || (left.id < right.id ? -1 : 1));
        const { items, next } = getSlice(conversations, cursor, limit);
        const lastMessages = items.map(({ messages }) => messages.at(-1)).filter((message) => message !== undefined);
        return resolve({
          items: items.map((conversation) => buildEntry(conversation, store, user)),
          ...buildPeers(items, lastMessages, store, user),
          next,
          total: conversations.length,
        });
      },

      full(ref) {
        const { title, about, memberIds, createdAt } = store.getConversation(user, readPeer(ref));
        if (title === undefined) return resolve(undefined);
        return resolve({
          about,
          members: [...memberIds].map((id) => ({ user: buildUserRef(id), joinedAt: createdAt })),
          reactions: REACTIONS,
          users: [...memberIds].map((id) => buildUser(store.users.get(id)!, user)),
        });
      },

      entry(ref) {
        const conversation = store.getConversation(user, readPeer(ref));
        return resolve({
          items: [buildEntry(conversation, store, user)],
          ...buildPeers([conversation], conversation.messages.slice(-1), store, user),
        });
      },
    },

    messages: {
      history(query) {
        const conversation = store.getConversation(user, readPeer(query.chat));
        const window = getWindow(conversation.messages, query);
        return resolve(buildMessagePage(conversation, window, store, user, conversation.messages.length));
      },

      byIds(chat, ids) {
        const conversation = store.getConversation(user, readPeer(chat));
        const wanted = new Set(readList(ids, readMessageId));
        return resolve(buildMessagePage(
          conversation, conversation.messages.filter(({ id }) => wanted.has(id)).reverse(), store, user,
        ));
      },

      send(request) {
        const clientId = readString(request.clientId);
        let conversation = store.getConversation(user, readPeer(request.chat));
        const sent = user.sent.get(`${sessionId}:${clientId}`);
        if (sent) return resolve(buildMessage(conversation, sent, user));

        const { text, media, file } = readDraft(request.draft, (id) => store.findFile(user.id, id));
        if (!text?.text.trim() && !media) throw new ProtocolError({ code: 'INVALID', field: 'text' });
        const replyTo = request.replyTo === undefined ? undefined
          : String(requireMessage(conversation, request.replyTo).id);

        const isNew = !store.conversations.has(conversation.id);
        if (isNew) conversation = store.addConversation(conversation);
        file?.conversationIds.add(conversation.id);
        const message = store.addMessage(conversation, {
          senderId: user.id,
          text,
          media,
          replyTo,
          replyQuote: request.replyQuote && readText(request.replyQuote),
          albumId: readOptionalString(request.albumId),
          isSilent: request.isSilent === true || undefined,
        });
        store.rememberSend(user, `${sessionId}:${clientId}`, message);

        publishToMembers(conversation, (member) => {
          const update: ProtocolUpdate = {
            type: 'message.new',
            message: buildMessage(conversation, message, member),
            ...buildPeers([conversation], [message], store, member),
          };
          return isNew ? [buildAddedUpdate(conversation, store, member), update] : [update];
        }, clientId);
        return resolve(buildMessage(conversation, message, user));
      },

      markRead(chat, upTo) {
        const conversation = store.getConversation(user, readPeer(chat));
        const lastId = conversation.messages.at(-1)?.id ?? 0;
        const readId = Math.min(upTo === undefined ? lastId : readMessageId(upTo), lastId);
        if (readId <= (user.reads.get(conversation.id) ?? 0)) return resolve(undefined);

        user.reads.set(conversation.id, readId);
        publishToMembers(conversation, (member) => {
          const { read } = buildEntry(conversation, store, member);
          const isReader = member.id === user.id;
          return [{
            type: 'read',
            chat: getPeerRef(conversation, member),
            box: isReader ? 'inbox' : 'outbox',
            upTo: String(readId),
            unreadCount: isReader ? read.unreadCount : undefined,
          }];
        });
        return resolve(undefined);
      },

      edit(ref, draft) {
        const { conversation, message } = openMessage(ref);
        requireOwn(message, user);
        const { text, media, file } = readDraft(draft, (id) => store.findFile(user.id, id));
        if (!text?.text.trim() && !media && !message.media) throw new ProtocolError({ code: 'INVALID', field: 'text' });

        file?.conversationIds.add(conversation.id);
        message.text = text;
        message.media = media ?? message.media;
        message.editedAt = getNow();
        publishToMembers(conversation, (member) => [
          { type: 'message.edit', message: buildMessage(conversation, message, member) },
        ]);
        return resolve(buildMessage(conversation, message, user));
      },

      // In a conversation of two, both can delete everything; in a group, everyone deletes their own
      delete(chat, ids) {
        const conversation = store.getConversation(user, readPeer(chat));
        const wanted = new Set(readList(ids, readMessageId));
        const messages = conversation.messages.filter(({ id }) => wanted.has(id));
        if (conversation.title !== undefined) messages.forEach((message) => requireOwn(message, user));
        if (messages.length) deleteMessages(conversation, new Set(messages.map(({ id }) => id)));
        return resolve(undefined);
      },

      clear(chat, _scope, options) {
        const conversation = store.getConversation(user, readPeer(chat));
        if (conversation.title !== undefined) throw new ProtocolError({ code: 'FORBIDDEN' });

        const shouldLeave = readObject(options).shouldLeave === true;
        conversation.messages = [];
        if (shouldLeave) store.conversations.delete(conversation.id);
        publishToMembers(conversation, (member) => {
          const ref = getPeerRef(conversation, member);
          return [
            { type: 'chat.clear', chat: ref },
            ...(shouldLeave ? [{ type: 'chat.removed', chat: ref } satisfies ProtocolUpdate] : []),
          ];
        });
        return resolve(undefined);
      },
    },

    search: {
      messages(query) {
        const conversation = store.getConversation(user, readPeer(query.chat));
        const found = conversation.messages.filter(buildFilter(query));
        // The anchor counts even when it is no match itself, and `newer` starts from the oldest match without one
        const window = query.anchor === undefined && query.direction === 'newer'
          ? found.slice(0, readLimit(query.limit)).reverse() : getWindow(found, query);
        return resolve(buildMessagePage(conversation, window, store, user, found.length));
      },

      global({
        chatKind, after = 0, before = Infinity, cursor, limit, ...query
      }) {
        const isMatch = buildFilter(query);
        const found = store.listConversations(user.id)
          .filter(({ title }) => !chatKind || chatKind === (title === undefined ? 'users' : 'groups'))
          .flatMap((conversation) => conversation.messages.filter((message) => (
            message.date >= after && message.date <= before && isMatch(message)
          )).map((message) => ({ conversation, message })))
          .sort((left, right) => right.message.date - left.message.date);
        const { items, next } = getSlice(found, cursor, limit);
        const conversations = [...new Set(items.map(({ conversation }) => conversation))];
        return resolve({
          items: items.map(({ conversation, message }) => buildMessage(conversation, message, user)),
          ...buildPeers(conversations, items.map(({ message }) => message), store, user),
          next,
          total: found.length,
        });
      },

      peers(text) {
        const value = readString(text).replace(/^@/, '').trim().toLocaleLowerCase();
        const hasName = (name: string) => ` ${name.toLocaleLowerCase()}`.includes(` ${value}`);
        const users = getContacts().filter(({ handle, profile: { firstName, lastName = '' } }) => (
          hasName(`${firstName} ${lastName}`) || handle.startsWith(value)
        )).slice(0, MAX_FOUND_PEERS);
        const groups = store.listConversations(user.id).filter(({ title }) => title !== undefined && hasName(title));
        return resolve({
          known: [...users.map(({ id }) => buildUserRef(id)), ...groups.map((group) => getPeerRef(group, user))],
          others: [],
          users: users.map((item) => buildUser(item, user)),
          chats: groups.map((group) => buildChat(group, user)),
        });
      },
    },

    typing: {
      send(chat, action) {
        if (!TYPING_ACTIONS.has(action)) throw new ProtocolError({ code: 'INVALID' });
        const conversation = store.getConversation(user, readPeer(chat));
        conversation.memberIds.forEach((id) => {
          if (id === user.id) return;
          store.publishTransient(id, [{
            type: 'typing', chat: getPeerRef(conversation, store.users.get(id)!), user: buildUserRef(user.id), action,
          }]);
        });
        return resolve(undefined);
      },
    },

    reactions: {
      catalog: () => resolve(REACTIONS.map((emoji) => ({ reaction: { emoji }, title: emoji }))),
      suggested: (list) => resolve(list === 'top' ? REACTIONS.map((emoji) => ({ emoji })) : []),
      // The server keeps no list of recent reactions
      forgetRecent: () => Promise.resolve(),

      set(ref, reactions) {
        const { conversation, message } = openMessage(ref);
        const [reaction] = readList(reactions, readReaction, MAX_REACTIONS);
        if (reaction) {
          message.reactions.set(user.id, { reaction, date: getNow() });
        } else {
          message.reactions.delete(user.id);
        }
        publishToMembers(conversation, (member) => [{
          type: 'reactions',
          message: { chat: getPeerRef(conversation, member), id: String(message.id) },
          reactions: buildReactions(message, member),
        }]);
        return resolve(undefined);
      },

      reactors(ref, { reaction, cursor, limit }) {
        const { message } = openMessage(ref);
        const wanted = reaction && readReaction(reaction);
        const all = [...message.reactions].filter(([, item]) => (
          !wanted || ('emoji' in item.reaction && 'emoji' in wanted && item.reaction.emoji === wanted.emoji)
        ));
        const { items, next } = getSlice(all, cursor, limit);
        return resolve({
          items: items.map(([id, item]) => ({ peer: buildUserRef(id), reaction: item.reaction, reactedAt: item.date })),
          users: items.map(([id]) => buildUser(store.users.get(id)!, user)),
          next,
          total: all.length,
        });
      },
    },

    contacts: {
      list: () => resolve(getContacts().map((item) => buildUser(item, user))),
    },
  };

  function getCommonGroups({ id }: StoredUser) {
    return store.listConversations(user.id).filter(({ title, memberIds }) => title !== undefined && memberIds.has(id));
  }
}

export function setPresence(store: Store, user: StoredUser, isOnline: boolean) {
  user.isOnline = isOnline;
  user.seenAt = getNow() + (isOnline ? ONLINE_LIFETIME : 0);
  const update: ProtocolUpdate = { type: 'presence', user: buildUserRef(user.id), presence: buildPresence(user) };
  store.users.forEach(({ id }) => {
    if (id !== user.id) store.publishTransient(id, [update]);
  });
}

// Puts someone into a group, and tells the others
export function joinGroup(store: Store, group: StoredConversation, user: StoredUser) {
  group.memberIds.add(user.id);
  const message = store.addMessage(group, {
    senderId: user.id, event: { type: 'membersAdded', users: [buildUserRef(user.id)] },
  });
  group.memberIds.forEach((id) => {
    const member = store.users.get(id)!;
    const chat: ProtocolChat = buildChat(group, member);
    store.publish(id, [
      id === user.id ? buildAddedUpdate(group, store, member) : { type: 'chat.upsert', chat },
      {
        type: 'message.new',
        message: buildMessage(group, message, member),
        ...buildPeers([group], [message], store, member),
      },
    ]);
  });
}

function buildAddedUpdate(conversation: StoredConversation, store: Store, member: StoredUser): ProtocolUpdate {
  return {
    type: 'chat.added',
    entry: buildEntry(conversation, store, member),
    ...buildPeers([conversation], conversation.messages.slice(-1), store, member),
  };
}

// Newest first, on one side of the anchor
function getWindow(messages: StoredMessage[], {
  anchor, direction, isAnchorIncluded, limit: rawLimit,
}: HistoryQuery): StoredMessage[] {
  const limit = readLimit(rawLimit);
  const anchorId = anchor === undefined ? Infinity : readMessageId(anchor);
  const isOlder = direction === 'older';
  const side = messages.filter(({ id }) => (
    id === anchorId ? isAnchorIncluded : (id < anchorId) === isOlder
  ));
  return (isOlder ? side.slice(Math.max(side.length - limit, 0)) : side.slice(0, limit)).reverse();
}

function buildFilter({ text, kind, sender }: Pick<SearchQuery, 'text' | 'kind' | 'sender'>) {
  const value = readOptionalString(text)?.toLocaleLowerCase();
  const senderId = sender && readPeer(sender).id;
  return (message: StoredMessage) => (
    !message.event && (!senderId || message.senderId === senderId) && (!kind || isOfKind(message, kind))
    && (!value || Boolean(message.text?.text.toLocaleLowerCase().includes(value)))
  );
}

function isOfKind({ media, text }: StoredMessage, kind: SharedMediaKind) {
  switch (kind) {
    case 'media':
      return media?.type === 'photo' || (media?.type === 'video' && !media.isGif && !media.isRound);
    case 'gifs':
      return media?.type === 'video' && Boolean(media.isGif);
    case 'voice':
      return media?.type === 'voice' || (media?.type === 'video' && Boolean(media.isRound));
    case 'links':
      return Boolean(text?.entities?.some(({ type }) => type === 'url' || type === 'textUrl'));
    case 'audio':
      return media?.type === 'audio';
    case 'documents':
      return media?.type === 'document';
    default:
      return false;
  }
}

function getSlice<T>(items: T[], cursor: unknown, limit: unknown): Pick<Page<T>, 'items' | 'next'> {
  const start = readCursor(cursor);
  const end = start + readLimit(limit);
  return { items: items.slice(start, end), next: end < items.length ? String(end) : undefined };
}

function getLastDate({ messages, createdAt }: StoredConversation) {
  return messages.at(-1)?.date ?? createdAt;
}

function requireOwn({ senderId, event }: StoredMessage, user: StoredUser) {
  if (senderId !== user.id || event) throw new ProtocolError({ code: 'FORBIDDEN' });
}

// The ports are asynchronous, and this server has nothing to wait for
function resolve<T>(value: T) {
  return Promise.resolve(value);
}
