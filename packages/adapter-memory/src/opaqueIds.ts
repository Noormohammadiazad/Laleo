// SPDX-License-Identifier: GPL-3.0-only

import type { AdapterContext } from '@laleo/protocol';

import type { ChatRecord } from './world';

// Ids that say nothing about the order of messages, like the ones of backends with the `timestamp` and `timeline`
// orderings. Inside the adapter messages keep their numbers; ids change where they cross the ports.
const PREFIX = 'msg-';
const ENCODED_REGEX = /^msg-[0-9a-z]+$/;
const NUMBER_REGEX = /^\d+$/;
const RADIX = 36;
const MULTIPLIER = 0x5bd1e995;
const INVERSE = invert(MULTIPLIER);
// Fields that name messages. A `thread` is a message only when it is a number; topics have ids of another form.
const ID_FIELDS = new Set(['replyTo', 'upTo', 'anchor', 'thread', 'lastReadInboxId', 'lastReadOutboxId']);
const ID_LIST_FIELDS = new Set(['ids', 'unreadMentionIds', 'unreadReactionIds']);
// What the user writes stays as it is
const TEXT_FIELD = 'text';

export function encodeMessageId(id: string) {
  return `${PREFIX}${(Math.imul(Number(id), MULTIPLIER) >>> 0).toString(RADIX)}`;
}

function decodeMessageId(id: string) {
  return ENCODED_REGEX.test(id)
    ? String(Math.imul(parseInt(id.slice(PREFIX.length), RADIX), INVERSE) >>> 0) : id;
}

export function wrapContext(context: AdapterContext): AdapterContext {
  return { ...context, emit: (update) => context.emit(encodeIds(update)) };
}

// Also wraps the parts of a port, such as `messages.scheduled`
export function wrapPort<T extends object>(port: T): T {
  return Object.fromEntries(Object.entries(port).map(([name, member]) => {
    if (typeof member !== 'function') return [name, member && wrapPort(member as object)];

    const method = member as (...args: unknown[]) => Promise<unknown>;
    return [name, (...args: unknown[]) => method(...args.map(decodeIds)).then(encodeIds)];
  })) as T;
}

// Orders a chat the way a `timestamp` backend does, by date and then by id
export function sortByDateAndId(record: ChatRecord) {
  const { buildMessages } = record;
  record.buildMessages = () => buildMessages().sort((first, second) => (
    first.date - second.date || (encodeMessageId(first.ref.id) < encodeMessageId(second.ref.id) ? -1 : 1)
  ));
}

function decodeIds<T>(value: T): T {
  if (typeof value === 'string') return decodeMessageId(value) as T;
  if (Array.isArray(value)) return value.map(decodeIds) as T;
  if (!isPlainObject(value)) return value;

  return mapFields(value, (item, key) => (key === TEXT_FIELD && typeof item === 'string' ? item : decodeIds(item)));
}

function encodeIds<T>(value: T): T {
  if (Array.isArray(value)) return value.map(encodeIds) as T;
  if (!isPlainObject(value)) return value;

  // A message reference is a chat and an id, and nothing else
  const isMessageRef = 'chat' in value && 'id' in value && Object.keys(value).length === 2;
  return mapFields(value, (item, key) => {
    if (typeof item === 'string' && (ID_FIELDS.has(key) || (isMessageRef && key === 'id'))) return encodeNumber(item);
    if (ID_LIST_FIELDS.has(key) && Array.isArray(item)) return item.map(encodeNumber);
    return encodeIds(item);
  });
}

function encodeNumber(id: string) {
  return NUMBER_REGEX.test(id) ? encodeMessageId(id) : id;
}

function mapFields<T extends object>(value: T, cb: (item: unknown, key: string) => unknown): T {
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cb(item, key)])) as T;
}

function isPlainObject<T>(value: T): value is T & object {
  return Boolean(value) && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
}

// The multiplicative inverse modulo 2^32, by Newton's method; each step doubles the number of correct bits
function invert(value: number) {
  let inverse = value;
  for (let bits = 3; bits < 32; bits *= 2) {
    inverse = Math.imul(inverse, 2 - Math.imul(value, inverse));
  }

  return inverse;
}
