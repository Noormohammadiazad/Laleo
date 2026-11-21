// SPDX-License-Identifier: GPL-3.0-only

import type { ChatEvent, ProtocolMessage } from '@laleo/protocol';

import type { ApiMessageAction } from '../../api/types/messageActions';
import type { NormalizeContext } from './context';

import { getServerTime } from '../../util/serverTime';
import { buildApiPhoto } from './media';
import { buildEngineIds } from './peers';

const AVATAR_DIMENSION = 640;
const DEFAULT_TOPIC_COLOR = 0x6FB9F0;

// A service message as the UI words it. A call event has no id of its own.
export function buildApiMessageAction(
  context: NormalizeContext, { event, media, ref, sender }: ProtocolMessage & { event: ChatEvent },
): ApiMessageAction {
  const mediaType = 'action' as const;
  const { identity } = context;

  switch (event.type) {
    case 'chatCreated':
      return ref.chat.kind === 'group'
        ? { mediaType, type: 'chatCreate', title: event.title, userIds: [] }
        : { mediaType, type: 'channelCreate', title: event.title };
    case 'titleChanged':
      return { mediaType, type: 'chatEditTitle', title: event.title };
    case 'avatarChanged':
      return {
        mediaType,
        type: 'chatEditPhoto',
        photo: media?.type === 'photo'
          ? buildApiPhoto(context, media.ref, AVATAR_DIMENSION, AVATAR_DIMENSION, getServerTime()) : undefined,
      };
    case 'avatarRemoved':
      return { mediaType, type: 'chatDeletePhoto' };
    case 'membersAdded':
      return { mediaType, type: 'chatAddUser', userIds: buildEngineIds(context, event.users) };
    case 'memberRemoved':
      return { mediaType, type: 'chatDeleteUser', userId: identity.toEngineId(event.user) };
    case 'joinedByLink':
      return { mediaType, type: 'chatJoinedByLink', inviterId: sender ? identity.toEngineId(sender) : '' };
    case 'joinedByRequest':
      return { mediaType, type: 'chatJoinedByRequest' };
    case 'messagePinned':
      return { mediaType, type: 'pinMessage' };
    case 'protectionChanged':
      return {
        mediaType, type: 'noForwardsToggle', prevValue: !event.isProtected, newValue: event.isProtected,
      };
    case 'autoDeleteChanged':
      return { mediaType, type: 'setMessagesTtl', period: event.seconds };
    case 'topicCreated':
      return {
        mediaType,
        type: 'topicCreate',
        title: event.title,
        iconColor: event.iconColor ?? DEFAULT_TOPIC_COLOR,
        iconEmojiId: event.icon !== undefined ? context.media.toEngineId(event.icon) : undefined,
      };
    case 'topicEdited':
      return {
        mediaType, type: 'topicEdit', title: event.title, isClosed: event.isClosed, isHidden: event.isHidden,
      };
    case 'call':
      return {
        mediaType,
        type: 'phoneCall',
        callId: ref.id,
        isVideo: event.isVideo,
        reason: event.isMissed ? 'missed' : undefined,
        duration: event.durationSeconds,
      };
    case 'groupCallStarted':
      return { mediaType, type: 'groupCall', call: { id: '' } };
    case 'groupCallEnded':
      return {
        mediaType, type: 'groupCall', call: { id: '' }, duration: event.durationSeconds,
      };
    case 'contactJoined':
      return { mediaType, type: 'contactSignUp' };
    case 'notice':
      return { mediaType, type: 'customAction', message: event.text };
  }
}
