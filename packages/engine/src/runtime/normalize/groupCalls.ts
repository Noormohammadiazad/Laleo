// SPDX-License-Identifier: GPL-3.0-only

import type {
  DtlsFingerprint, GroupCall, GroupCallParticipant as ProtocolParticipant, RtcCandidate, RtcCodec, RtcConnection,
  RtcJoinRequest, VideoTrack,
} from '@laleo/protocol';

import type { ApiGroupCall } from '../../api/types';
import type {
  Candidate, GroupCallConnectionData, GroupCallParticipant, JoinGroupCallPayload, PayloadType,
} from '../../lib/vibecalls';
import type { NormalizeContext } from './context';

import { getPeerKey } from '../identity';

// The media library counts volume in hundredths of a percent
const VOLUME_UNIT = 100;
const DEFAULT_CHANNELS = 1;
const ICE_XMLNS = 'urn:xmpp:jingle:transports:ice-udp:1';

export function buildApiGroupCall(context: NormalizeContext, call: GroupCall): ApiGroupCall {
  return {
    id: call.id,
    chatId: context.identity.toEngineId(call.chat),
    isLoaded: true,
    title: call.title,
    version: call.version,
    participantsCount: call.isEnded ? 0 : call.participantCount,
    joinMuted: call.areNewMuted,
    canChangeJoinMuted: call.canManage,
    canStartVideo: context.capabilities.groupCalls?.isVideoSupported,
    scheduleDate: call.startsAt,
    connectionState: call.isEnded ? 'discarded' : 'disconnected',
    participants: {},
  };
}

export function buildApiCallParticipant(
  context: NormalizeContext, participant: ProtocolParticipant,
): GroupCallParticipant {
  const { peer, volume } = participant;
  return {
    id: context.identity.toEngineId(peer),
    isUser: peer.kind === 'user',
    isSelf: Boolean(context.selfRef) && getPeerKey(peer) === getPeerKey(context.selfRef),
    date: new Date(participant.joinedAt * 1000),
    source: participant.source,
    isLeft: participant.isLeft,
    isMuted: participant.isMuted || participant.isMutedByAdmin,
    canSelfUnmute: !participant.isMutedByAdmin,
    isMutedByMe: participant.isMutedByMe,
    isVersioned: true,
    volume: volume !== undefined ? volume * VOLUME_UNIT : undefined,
    raiseHandRating: participant.handRaisedRank,
    isVideoJoined: Boolean(participant.video),
    video: participant.video && buildVideo(participant.video),
    presentation: participant.screen && buildVideo(participant.screen),
  };
}

function buildVideo({
  endpoint, sourceGroups, audioSource, isPaused,
}: VideoTrack) {
  return {
    endpoint, audioSource, isPaused, sourceGroups: sourceGroups.map((group) => ({ ...group })),
  };
}

export function buildApiCallConnection({
  iceUfrag, icePwd, fingerprints, candidates, audio, video,
}: RtcConnection): GroupCallConnectionData {
  return {
    transport: {
      ufrag: iceUfrag,
      pwd: icePwd,
      fingerprints: fingerprints.map(({ algorithm, value, setup }) => ({ hash: algorithm, fingerprint: value, setup })),
      candidates: candidates.map(buildCandidate),
      'rtcp-mux': true,
      xmlns: ICE_XMLNS,
    },
    audio: audio && { 'payload-types': audio.codecs.map(buildPayloadType), 'rtp-hdrexts': audio.headerExtensions },
    video: {
      endpoint: video.endpoint,
      'payload-types': video.codecs.map(buildPayloadType),
      'rtp-hdrexts': video.headerExtensions,
      server_sources: video.serverSources,
    },
  };
}

function buildCandidate(candidate: RtcCandidate, index: number): Candidate {
  return {
    id: String(index),
    generation: '0',
    network: '0',
    foundation: candidate.foundation,
    component: String(candidate.component),
    protocol: candidate.protocol,
    priority: String(candidate.priority),
    ip: candidate.address,
    port: String(candidate.port),
    type: candidate.type,
    'rel-addr': candidate.relatedAddress ?? '',
    'rel-port': candidate.relatedPort !== undefined ? String(candidate.relatedPort) : '',
  };
}

function buildPayloadType(codec: RtcCodec): PayloadType {
  return {
    id: codec.payloadType,
    name: codec.name,
    clockrate: codec.clockRate,
    channels: codec.channels ?? DEFAULT_CHANNELS,
    parameters: codec.parameters,
    'rtcp-fbs': codec.feedback,
  };
}

export function buildRtcJoinRequest(params: JoinGroupCallPayload): RtcJoinRequest {
  return {
    iceUfrag: params.ufrag,
    icePwd: params.pwd,
    fingerprints: params.fingerprints.map(({ hash, fingerprint, setup }) => ({
      algorithm: hash, value: fingerprint, setup: setup as DtlsFingerprint['setup'],
    })),
    source: params.ssrc ?? 0,
    sourceGroups: params['ssrc-groups'],
  };
}

export function toPercent(volume: number) {
  return Math.round(volume / VOLUME_UNIT);
}
