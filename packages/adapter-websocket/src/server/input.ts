// SPDX-License-Identifier: GPL-3.0-only

import type {
  Draft, FileMedia, FormattedText, PeerRef, ProtocolReaction, RegistrationProfile, TextEntity, UserRef,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { StoredFile } from './store';

import { MAX_TEXT_LENGTH, REACTIONS } from '../limits';

// Requests come from the network, so nothing about them is taken for granted: what these functions return holds only
// known fields of the right types

const MAX_ID_LENGTH = 200;
const MAX_NAME_LENGTH = 64;
const MAX_ENTITIES = 100;
const MAX_LIMIT = 100;
const MAX_ITEMS = 100;
const MAX_DIMENSION = 100_000;
const MAX_WAVEFORM = 1000;
const PLAIN_ENTITIES = new Set(['bold', 'italic', 'underline', 'strike', 'spoiler', 'code']);
const LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);
const RE_URL = /https?:\/\/[^\s<>"]+[^\s<>".,;:!?)'\]]/g;
const RE_MENTION = /(?<![\w@])@[a-z][a-z0-9_]{2,31}\b/gi;
const RE_HASHTAG = /(?<![\p{L}\p{N}_#])#[\p{L}\p{N}_]+/gu;

type JsonObject = Record<string, unknown>;

export function readObject(value: unknown): JsonObject {
  return typeof value === 'object' && value && !Array.isArray(value) ? value as JsonObject : refuse();
}

export function readString(value: unknown, field?: string, maxLength = MAX_ID_LENGTH) {
  return typeof value === 'string' && value.length <= maxLength ? value : refuse(field);
}

export function readOptionalString(value: unknown, maxLength?: number) {
  return value === undefined ? undefined : readString(value, undefined, maxLength);
}

export function readList<T>(value: unknown, readItem: (item: unknown) => T, maxLength = MAX_ITEMS) {
  return Array.isArray(value) && value.length <= maxLength ? value.map((item) => readItem(item)) : refuse();
}

export function readLimit(value: unknown) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? Math.min(value, MAX_LIMIT) : refuse();
}

// A cursor is the place where the next page starts
export function readCursor(value: unknown) {
  const start = value === undefined ? 0 : Number(readString(value));
  return Number.isInteger(start) && start >= 0 ? start : refuse();
}

export function readMessageId(value: unknown) {
  const id = Number(readString(value));
  return Number.isInteger(id) && id > 0 ? id : refuse();
}

export function readPeer(value: unknown): PeerRef {
  const { kind, id } = readObject(value);
  return kind === 'user' || kind === 'group' || kind === 'channel' ? { kind, id: readString(id) } : refuse();
}

export function readUserRef(value: unknown): UserRef {
  const { kind, id } = readPeer(value);
  return kind === 'user' ? { kind, id } : refuse();
}

export function readProfile(value: unknown): RegistrationProfile {
  const { firstName, lastName } = readObject(value);
  return {
    firstName: readString(firstName, 'firstName', MAX_NAME_LENGTH).trim() || refuse('firstName'),
    lastName: readOptionalString(lastName, MAX_NAME_LENGTH)?.trim() || undefined,
  };
}

export function readReaction(value: unknown): ProtocolReaction {
  const { emoji } = readObject(value);
  return REACTIONS.includes(emoji as string) ? { emoji: emoji as string } : refuse();
}

export function readText(value: unknown): FormattedText {
  const { text: rawText, entities } = readObject(value);
  const text = readString(rawText, 'text', MAX_TEXT_LENGTH);
  const formatting = entities === undefined ? []
    : readList(entities, (entity) => readEntity(entity, text), MAX_ENTITIES).filter((entity) => entity !== undefined);
  const all = [...formatting, ...findEntities(text)].sort((left, right) => left.offset - right.offset);
  return { text, entities: all.length ? all : undefined };
}

// A draft with content of a kind that the manifest declares
export function readDraft(value: unknown, findFile: (id: string) => StoredFile | undefined): Pick<Draft, 'text'> & {
  media?: FileMedia; file?: StoredFile;
} {
  const { text, media } = readObject(value);
  if (media === undefined) return { text: text === undefined ? undefined : readText(text) };

  const id = readString(readObject(media).ref);
  const file = findFile(id);
  if (!file || file.receivedSize !== file.size) {
    throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown file ${id}` });
  }
  return { text: text === undefined ? undefined : readText(text), media: readMedia(readObject(media), file), file };
}

function readEntity(value: unknown, text: string): TextEntity | undefined {
  const {
    type, offset, length, url, language, user, isCollapsed,
  } = readObject(value);
  if (!isCount(offset) || !isCount(length) || !length || offset + length > text.length) return undefined;

  const range = { offset, length };
  switch (type) {
    case 'textUrl':
      return typeof url === 'string' && isSafeLink(url) ? { type, url, ...range } : undefined;
    case 'pre':
      return { type, language: readOptionalString(language), ...range };
    case 'mentionName':
      return { type, user: readUserRef(user), ...range };
    case 'blockquote':
      return { type, isCollapsed: isCollapsed === true || undefined, ...range };
    default:
      return PLAIN_ENTITIES.has(type as string) ? { type, ...range } as TextEntity : undefined;
  }
}

function findEntities(text: string): TextEntity[] {
  const find = (pattern: RegExp, type: 'url' | 'mention' | 'hashtag') => [...text.matchAll(pattern)]
    .map((match) => ({ type, offset: match.index, length: match[0].length }));
  const urls = find(RE_URL, 'url');
  const isOutsideUrls = ({ offset }: TextEntity) => (
    !urls.some((url) => offset >= url.offset && offset < url.offset + url.length)
  );
  return [...urls, ...[...find(RE_MENTION, 'mention'), ...find(RE_HASHTAG, 'hashtag')].filter(isOutsideUrls)];
}

// How a file looks or sounds comes from the app that sends it; its size and type come from the upload
function readMedia(media: JsonObject, { id: ref, size, mimeType, name }: StoredFile): FileMedia {
  const {
    type, width, height, duration, waveform, title, performer, isSpoiler, isGif, isRound, isSilent,
  } = media;
  const flag = (value: unknown) => value === true || undefined;
  const readArea = () => ({ width: readNumber(width), height: readNumber(height) });

  switch (type) {
    case 'photo':
      return {
        type, ref, ...readArea(), isSpoiler: flag(isSpoiler),
      };
    case 'video':
      return {
        type,
        ref,
        ...readArea(),
        duration: readNumber(duration),
        mimeType,
        size,
        fileName: name,
        isGif: flag(isGif),
        isRound: flag(isRound),
        isSpoiler: flag(isSpoiler),
        isSilent: flag(isSilent),
        isStreamable: true,
      };
    case 'voice':
      return {
        type,
        ref,
        duration: readNumber(duration),
        size,
        mimeType,
        waveform: waveform === undefined ? undefined : readList(waveform, readNumber, MAX_WAVEFORM),
      };
    case 'audio':
      return {
        type,
        ref,
        duration: readNumber(duration),
        size,
        mimeType,
        fileName: name,
        title: readOptionalString(title),
        performer: readOptionalString(performer),
      };
    case 'document':
      return {
        type, ref, fileName: name, size, mimeType,
      };
    default:
      throw new ProtocolError({ code: 'UNSUPPORTED', message: 'The server cannot store this kind of media' });
  }
}

function readNumber(value: unknown) {
  return typeof value === 'number' && value >= 0 && value <= MAX_DIMENSION ? value : refuse();
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isSafeLink(url: string) {
  return URL.canParse(url) && LINK_PROTOCOLS.has(new URL(url).protocol);
}

function refuse(field?: string): never {
  throw new ProtocolError({ code: 'INVALID', field });
}
