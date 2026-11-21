// SPDX-License-Identifier: GPL-3.0-only

import type { Draft, PeerRef, ProtocolMessage } from '@laleo/protocol';

import type { ApiAttachment, ApiOnProgress } from '../api/types';
import type { SendMessageParams } from '../types';
import type { Placement } from './ordering';
import type { Runtime } from './runtime';

import { getServerTime } from '../util/serverTime';
import { buildArticle } from './normalize/articles';
import { buildContactMedia } from './normalize/media';
import { buildApiMessage, buildApiMessageEntities } from './normalize/messages';
import { buildNewPoll, buildTodoList } from './normalize/polls';
import { buildFormattedText } from './normalize/text';
import { getPeerKey } from './identity';
import { buildAttachmentMedia, buildExistingMedia, buildUploadProgress } from './outbox';

// The way every message leaves the runtime: first the order index learns where the messages, and the ones they
// reply to, sit in their chats, and then they are converted. `messages` come newest first, as in history pages.
export async function buildApiMessages(runtime: Runtime, messages: ProtocolMessage[], placement?: Placement) {
  await learnMessages(runtime, messages, placement);
  deliverMessageEntities(runtime, messages);
  return messages.map((message) => buildApiMessage(runtime.context, message));
}

// Messages of the scheduled list, whose ids are of another space
export async function buildApiScheduledMessages(runtime: Runtime, messages: ProtocolMessage[]) {
  const { scheduledOrdering } = runtime.context;
  messages.forEach(({ ref, date }) => scheduledOrdering.place(ref.chat, [{ id: ref.id, date }]));
  await Promise.all(messages.map(({ ref, replyTo }) => learnReferences(runtime, ref.chat, [replyTo])));
  deliverMessageEntities(runtime, messages);
  return messages.map((message) => buildApiMessage(runtime.context, message, true));
}

// Sends the polls, link previews and comment counts of messages, which the UI finds by an id in the message
export function deliverMessageEntities(runtime: Runtime, messages: ProtocolMessage[]) {
  const entities = messages.map((message) => buildApiMessageEntities(runtime.context, message));
  const polls = entities.map(({ poll }) => poll).filter(Boolean);
  const webPages = entities.map(({ webPage }) => webPage).filter(Boolean);
  const threadInfos = entities.map(({ threadInfo }) => threadInfo).filter(Boolean);
  if (!polls.length && !webPages.length && !threadInfos.length) return;

  runtime.emitUpdate({
    '@type': 'updateEntities', polls, webPages, threadInfos,
  });
}

export async function learnMessages(runtime: Runtime, messages: ProtocolMessage[], placement?: Placement) {
  const { ordering } = runtime.context;
  if (ordering.isSequence) return;

  const byChat = new Map<string, ProtocolMessage[]>();
  messages.forEach((message) => {
    const key = getPeerKey(message.ref.chat);
    byChat.set(key, [message, ...(byChat.get(key) || [])]);
  });

  await Promise.all([...byChat.values()].map((run) => {
    const { chat } = run[0].ref;
    ordering.place(chat, run.map(({ ref, date }) => ({ id: ref.id, date })), placement);

    const hasTopics = runtime.context.threads.hasTopics(chat);
    return learnReferences(runtime, chat, run.flatMap(({ replyTo, thread }) => (
      [replyTo, hasTopics ? undefined : thread]
    )));
  }));
}

// A backend refers to a message by its id alone, while its place takes its date. A message the backend no longer has
// stays unknown.
export async function learnReferences(runtime: Runtime, chat: PeerRef, ids: (string | undefined)[]) {
  const { adapter, context: { ordering } } = runtime;
  if (ordering.isSequence) return;

  const unknownIds = [...new Set(ids)].filter((id): id is string => (
    id !== undefined && ordering.toOrdinal(chat, id) === undefined
  ));
  if (!unknownIds.length) return;

  const page = await adapter.messages.byIds(chat, unknownIds).catch(() => undefined);
  page?.items.forEach(({ ref, date }) => ordering.place(chat, [{ id: ref.id, date }]));
}

// What the composer holds, in the protocol's terms. Uploads the attachment first.
export async function buildDraft(
  runtime: Runtime,
  params: Pick<SendMessageParams, 'text' | 'entities' | 'richMessage' | 'attachment' | 'sticker' | 'gif' | 'poll'
  | 'todo' | 'contact' | 'dice' | 'noWebPage'>,
  onProgress?: ApiOnProgress,
): Promise<Draft> {
  const { context } = runtime;
  const {
    entities, richMessage, attachment, poll, todo, contact, noWebPage,
  } = params;
  const text = params.dice ?? params.text;

  return {
    text: text ? buildFormattedText(context, text, entities) : undefined,
    media: attachment ? await uploadAttachment(runtime, attachment, onProgress)
      : contact ? buildContactMedia(context, contact) : buildExistingMedia(context.media, params),
    poll: poll && buildNewPoll(context, poll, getServerTime()),
    todo: todo && buildTodoList(context, todo.todo),
    article: richMessage && buildArticle(context, richMessage),
    hasNoLinkPreview: noWebPage ? true : undefined,
  };
}

export async function uploadAttachment(runtime: Runtime, attachment: ApiAttachment, onProgress?: ApiOnProgress) {
  const file: Blob = attachment.blob || await fetch(attachment.blobUrl).then((response) => response.blob());
  return buildAttachmentMedia(attachment, await uploadFile(runtime, file, attachment.filename, onProgress));
}

export function uploadFile(runtime: Runtime, file: Blob, fileName?: string, onProgress?: ApiOnProgress) {
  const { media } = runtime.adapter;
  if (!media.upload) throw new Error('The adapter does not accept uploads');

  return media.upload(file, { fileName, onProgress: buildUploadProgress(onProgress) });
}
