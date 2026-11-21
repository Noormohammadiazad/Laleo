// SPDX-License-Identifier: GPL-3.0-only

import type {
  ProtocolCall, ProtocolSession, ProtocolStickerSet, ReactionDescriptor,
} from '@laleo/protocol';

import type {
  ApiAvailableReaction, ApiPhoneCall, ApiSession, ApiStickerSet,
} from '../../api/types';
import type { NormalizeContext } from './context';

import { buildApiMediaContent } from './media';

export function buildApiPhoneCall(context: NormalizeContext, call: ProtocolCall): ApiPhoneCall {
  const peerId = context.identity.toEngineId(call.peer);
  const selfId = context.selfRef && context.identity.toEngineId(context.selfRef);
  const isEnded = call.state === 'ended';

  return {
    id: call.id,
    adminId: call.isOutgoing ? selfId : peerId,
    participantId: call.isOutgoing ? peerId : selfId,
    state: CALL_STATES[call.state],
    isVideo: call.isVideo,
    date: call.startedAt,
    iceServers: call.iceServers,
    isP2pAllowed: call.isPeerToPeerAllowed,
    emojis: call.verificationEmojis,
    reason: isEnded ? call.endReason : undefined,
    needRating: isEnded ? false : undefined,
  };
}

const CALL_STATES: Record<ProtocolCall['state'], ApiPhoneCall['state']> = {
  ringing: 'waiting',
  incoming: 'requested',
  accepted: 'accepted',
  active: 'active',
  ended: 'discarded',
};

export function buildApiSession(session: ProtocolSession): ApiSession {
  return {
    hash: session.id,
    isCurrent: Boolean(session.isCurrent),
    isOfficialApp: true,
    isPasswordPending: false,
    deviceModel: session.device,
    platform: session.platform,
    systemVersion: session.systemVersion,
    appName: session.appName,
    appVersion: session.appVersion,
    dateCreated: session.createdAt,
    dateActive: session.activeAt,
    ip: session.ip ?? '',
    country: session.country ?? '',
    region: session.region ?? '',
    areCallsEnabled: session.acceptsCalls ?? true,
    areSecretChatsEnabled: Boolean(session.acceptsEncryptedChats),
    isUnconfirmed: undefined,
  };
}

export function buildApiStickerSet(set: ProtocolStickerSet): ApiStickerSet {
  return {
    id: set.id,
    title: set.title,
    shortName: set.shortName,
    count: set.count,
    installedDate: set.installedAt,
    isEmoji: set.isEmoji,
  };
}

export function buildApiAvailableReaction(
  context: NormalizeContext, { reaction, title, icon }: ReactionDescriptor,
): ApiAvailableReaction {
  return {
    reaction: { type: 'emoji', emoticon: reaction.emoji },
    title,
    staticIcon: icon && buildApiMediaContent(context, icon, 0).document,
  };
}
