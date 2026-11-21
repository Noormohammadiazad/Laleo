// SPDX-License-Identifier: GPL-3.0-only

import type {
  ChatEvent, FileMedia, FormattedText, PeerRef, ProtocolReaction, ProtocolUpdate, RegistrationProfile,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';
import { createHash, randomBytes, randomInt } from 'node:crypto';

import type { EventFrame } from '../wire';

import { CODE_LENGTH, MAX_HANDLE_LENGTH, MIN_HANDLE_LENGTH } from '../limits';

// Everything the server knows, in memory. A real backend keeps it in a database; what it does with it is the same.

export type StoredUser = {
  id: string;
  phone: string;
  handle: string;
  profile: RegistrationProfile;
  isOnline: boolean;
  // When they were last here, or until when they are
  seenAt: number;
  // The last message read in each conversation
  reads: Map<string, number>;
  // Messages by the id their sender's app chose, to recognize a send that is repeated after a reconnect
  sent: Map<string, StoredMessage>;
  seq: number;
  // The last events, for apps that reconnect
  events: LoggedEvent[];
};

export type LoggedEvent = EventFrame & {
  seq: number;
  // The app a send came from gets its client id back
  origin?: SendOrigin;
};

export type SendOrigin = { sessionId: string; clientId: string };

export type StoredMessage = {
  id: number;
  date: number;
  senderId: string;
  text?: FormattedText;
  media?: FileMedia;
  replyTo?: string;
  replyQuote?: FormattedText;
  albumId?: string;
  isSilent?: true;
  editedAt?: number;
  event?: ChatEvent;
  reactions: Map<string, { reaction: ProtocolReaction; date: number }>;
};

export type StoredConversation = {
  id: string;
  // A group has one; a conversation of two is named after the other
  title?: string;
  about?: string;
  memberIds: Set<string>;
  createdAt: number;
  // Oldest first
  messages: StoredMessage[];
  lastMessageId: number;
};

export type StoredSession = {
  id: string;
  userId: string;
  tokenHash: string;
  userAgent: string;
  ip?: string;
  createdAt: number;
  activeAt: number;
};

export type StoredFile = {
  id: string;
  ownerId: string;
  mimeType: string;
  name: string;
  size: number;
  parts: Buffer[];
  receivedSize: number;
  // Whose members may load it
  conversationIds: Set<string>;
};

type LoginCode = { code: string; expiresAt: number; attemptsLeft: number };

const MAX_EVENTS = 1000;
const MAX_REMEMBERED_SENDS = 1000;
const TOKEN_BYTES = 32;
const ID_BYTES = 16;
const CODE_LIFETIME = 300;
const CODE_ATTEMPTS = 5;
const CODE_REQUEST_WINDOW = 600;
const HANDLE_SUFFIX_MAX = 10_000;
const MS_IN_SECOND = 1000;
const RE_NOT_IN_PHONE = /\D/g;
const RE_PHONE = /^\d{5,15}$/;

export class Store {
  readonly users = new Map<string, StoredUser>();

  readonly conversations = new Map<string, StoredConversation>();

  readonly sessions = new Map<string, StoredSession>();

  readonly files = new Map<string, StoredFile>();

  private readonly codes = new Map<string, LoginCode>();

  private readonly codeRequests = new Map<string, number[]>();

  constructor(
    private readonly codeRequestLimit: number,
    // Hands an event to the sockets of a user
    private readonly deliver: (userId: string, event: EventFrame | LoggedEvent) => void,
  ) {}

  // Stores an event for a user's apps that are away, and sends it to those that are not
  publish(userId: string, updates: ProtocolUpdate[], origin?: SendOrigin) {
    const user = this.users.get(userId)!;
    const event = { seq: ++user.seq, updates, origin };
    user.events.push(event);
    if (user.events.length > MAX_EVENTS) user.events.shift();
    this.deliver(userId, event);
  }

  // For what does not matter later, such as typing
  publishTransient(userId: string, updates: ProtocolUpdate[]) {
    this.deliver(userId, { updates });
  }

  createLoginCode(phone: string) {
    const now = getNow();
    const requests = (this.codeRequests.get(phone) || []).filter((date) => date > now - CODE_REQUEST_WINDOW);
    if (requests.length >= this.codeRequestLimit) {
      throw new ProtocolError({ code: 'RATE_LIMITED', retryAfter: requests[0] + CODE_REQUEST_WINDOW - now });
    }
    this.codeRequests.set(phone, [...requests, now]);

    const code = String(randomInt(10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');
    this.codes.set(phone, { code, expiresAt: now + CODE_LIFETIME, attemptsLeft: CODE_ATTEMPTS });
    return code;
  }

  checkLoginCode(phone: string, code: string) {
    const expected = this.codes.get(phone);
    if (!expected || expected.expiresAt < getNow()) throw new ProtocolError({ code: 'EXPIRED', field: 'code' });
    if (expected.code === code) return;

    expected.attemptsLeft--;
    if (!expected.attemptsLeft) this.codes.delete(phone);
    throw new ProtocolError({ code: 'INVALID', field: 'code' });
  }

  createSession(user: StoredUser, client: { userAgent: string; ip?: string }) {
    this.codes.delete(user.phone);
    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    const now = getNow();
    const session: StoredSession = {
      id: createId(), userId: user.id, tokenHash: hashToken(token), ...client, createdAt: now, activeAt: now,
    };
    this.sessions.set(session.id, session);
    return { token, session };
  }

  // Only hashes of tokens are kept: whoever reads the store cannot sign in with it
  findSession(token: string) {
    const tokenHash = hashToken(token);
    return [...this.sessions.values()].find((session) => session.tokenHash === tokenHash);
  }

  findUserByPhone(phone: string) {
    return [...this.users.values()].find((user) => user.phone === phone);
  }

  createUser(phone: string, profile: RegistrationProfile) {
    const user: StoredUser = {
      id: createId(),
      phone,
      handle: this.createHandle(profile.firstName),
      profile,
      isOnline: false,
      seenAt: getNow(),
      reads: new Map(),
      sent: new Map(),
      seq: 0,
      events: [],
    };
    this.users.set(user.id, user);
    return user;
  }

  createGroup(id: string, title: string, about?: string) {
    return this.addConversation({ id, title, about, memberIds: new Set() });
  }

  // The conversation a user means by a peer. One of two people exists from its first message on; until then, it is
  // empty and not stored.
  getConversation(user: StoredUser, { kind, id }: PeerRef) {
    const conversation = this.conversations.get(kind === 'user' ? buildDirectId(user.id, id) : id);
    if (conversation?.memberIds.has(user.id)) return conversation;
    if (kind === 'user' && this.users.has(id)) {
      return buildConversation({ id: buildDirectId(user.id, id), memberIds: new Set([user.id, id]) });
    }
    throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown chat ${id}` });
  }

  addConversation(conversation: Pick<StoredConversation, 'id' | 'memberIds'> & Partial<StoredConversation>) {
    const stored = buildConversation(conversation);
    this.conversations.set(stored.id, stored);
    return stored;
  }

  listConversations(userId: string) {
    return [...this.conversations.values()].filter(({ memberIds }) => memberIds.has(userId));
  }

  addMessage(conversation: StoredConversation, content: Omit<StoredMessage, 'id' | 'date' | 'reactions'>) {
    const message: StoredMessage = {
      ...content, id: ++conversation.lastMessageId, date: getNow(), reactions: new Map(),
    };
    conversation.messages.push(message);
    this.users.get(content.senderId)!.reads.set(conversation.id, message.id);
    return message;
  }

  rememberSend(user: StoredUser, clientId: string, message: StoredMessage) {
    user.sent.set(clientId, message);
    if (user.sent.size > MAX_REMEMBERED_SENDS) user.sent.delete(user.sent.keys().next().value!);
  }

  // The bytes of a file the user sent or can see in a conversation
  findFile(userId: string, id: string) {
    const file = this.files.get(id);
    if (!file) return undefined;
    const isMember = (conversationId: string) => this.conversations.get(conversationId)?.memberIds.has(userId);
    return file.ownerId === userId || [...file.conversationIds].some(isMember) ? file : undefined;
  }

  // From the first name when it is written in Latin letters
  private createHandle(firstName: string) {
    const name = firstName.normalize('NFKD').toLowerCase().replace(/[^a-z]/g, '').slice(0, MAX_HANDLE_LENGTH / 2);
    const base = name.length >= MIN_HANDLE_LENGTH ? name : `user${name}`;
    const taken = new Set([...this.users.values()].map(({ handle }) => handle));
    let handle = base;
    while (taken.has(handle)) handle = `${base}${randomInt(HANDLE_SUFFIX_MAX)}`;
    return handle;
  }
}

export function normalizePhone(phone: string) {
  const digits = phone.replace(RE_NOT_IN_PHONE, '');
  if (!RE_PHONE.test(digits)) throw new ProtocolError({ code: 'INVALID', field: 'phone' });
  return digits;
}

export function getNow() {
  return Math.floor(Date.now() / MS_IN_SECOND);
}

export function createId() {
  return randomBytes(ID_BYTES).toString('hex');
}

function buildConversation(
  conversation: Pick<StoredConversation, 'id' | 'memberIds'> & Partial<StoredConversation>,
): StoredConversation {
  return {
    createdAt: getNow(), messages: [], lastMessageId: 0, ...conversation,
  };
}

function buildDirectId(firstId: string, secondId: string) {
  return `direct:${[firstId, secondId].sort().join(':')}`;
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}
