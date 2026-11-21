// SPDX-License-Identifier: GPL-3.0-only

import type { PeerRef, Topic } from '@laleo/protocol';

import type { ApiTopic, ApiTopicWithState } from '../../api/types';
import type { NormalizeContext } from './context';

import { GENERAL_TOPIC_ID } from '../../config';
import { buildThreadReadState } from './messages';
import { buildApiNotifySettings } from './peers';

const DEFAULT_TOPIC_COLOR = 0x6fb9f0;

export function buildApiTopicWithState(context: NormalizeContext, chat: PeerRef, topic: Topic): ApiTopicWithState {
  const { lastMessage, read } = topic;
  return {
    topic: buildApiTopic(context, chat, topic),
    readState: buildThreadReadState(context, chat, read, lastMessage),
    lastMessageId: lastMessage && context.ordering.toOrdinal(chat, lastMessage.ref.id),
  };
}

function buildApiTopic(context: NormalizeContext, chat: PeerRef, topic: Topic): ApiTopic {
  const { creator } = topic;
  const id = context.threads.toThreadId(chat, topic.id)!;
  return {
    id,
    title: topic.title,
    date: topic.createdAt,
    iconColor: topic.iconColor ?? DEFAULT_TOPIC_COLOR,
    iconEmojiId: topic.icon !== undefined ? context.media.toEngineId(topic.icon) : undefined,
    fromId: creator ? context.identity.toEngineId(creator) : '',
    isOwner: creator?.kind === 'user' && creator.id === context.selfRef?.id ? true : undefined,
    isPinned: topic.isPinned,
    isClosed: topic.isClosed,
    isHidden: id === GENERAL_TOPIC_ID ? topic.isHidden : undefined,
    notifySettings: topic.notify ? buildApiNotifySettings(topic.notify) : {},
  };
}
