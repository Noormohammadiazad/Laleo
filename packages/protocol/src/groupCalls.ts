// SPDX-License-Identifier: GPL-3.0-only

import type { ProtocolChat, ProtocolUser } from './entities';
import type { PeerRef } from './refs';

// A call in a group or channel, mixed or forwarded by a server of the backend (an SFU). The engine makes one WebRTC
// connection to that server for audio and camera, and a second one for a shared screen. The types below carry what
// SDP would: the engine sends its side with `join`, and the server's side comes back in a `groupCall.connection`
// update.

export type GroupCall = {
  id: string;
  chat: PeerRef;
  title?: string;
  participantCount: number;
  isEnded?: true;
  // New participants start muted
  areNewMuted?: true;
  // The current user may mute others and end the call
  canManage?: true;
  startsAt?: number;
  // Grows with every change of the participants, so that an engine that missed one loads them again
  version: number;
};

export type SourceGroup = { semantics?: string; sources: number[] };

export type VideoTrack = {
  // Names the track towards the server
  endpoint: string;
  sourceGroups: SourceGroup[];
  audioSource?: number;
  isPaused?: true;
};

export type GroupCallParticipant = {
  peer: PeerRef;
  joinedAt: number;
  // The SSRC of their audio
  source: number;
  isLeft?: true;
  isMuted?: true;
  // Muted by an admin: they may only raise their hand
  isMutedByAdmin?: true;
  // Not heard by the current user, who muted them for themself
  isMutedByMe?: true;
  // Percent, 100 by default
  volume?: number;
  // Set while the hand is up; higher came first
  handRaisedRank?: string;
  video?: VideoTrack;
  screen?: VideoTrack;
};

export type DtlsFingerprint = { algorithm: string; value: string; setup: 'active' | 'passive' | 'actpass' };

export type RtcJoinRequest = {
  iceUfrag: string;
  icePwd: string;
  fingerprints: DtlsFingerprint[];
  source: number;
  sourceGroups?: SourceGroup[];
};

export type RtcCandidate = {
  foundation: string;
  component: number;
  protocol: string;
  priority: number;
  address: string;
  port: number;
  type: string;
  relatedAddress?: string;
  relatedPort?: number;
};

export type RtcCodec = {
  payloadType: number;
  name: string;
  clockRate: number;
  channels?: number;
  parameters?: Record<string, string | number>;
  feedback?: { type: string; subtype?: string }[];
};

export type RtcHeaderExtension = { id: number; uri: string };

export type RtcConnection = {
  iceUfrag: string;
  icePwd: string;
  fingerprints: DtlsFingerprint[];
  candidates: RtcCandidate[];
  audio?: { codecs: RtcCodec[]; headerExtensions: RtcHeaderExtension[] };
  video: {
    // The current user's own video, in the names of the server
    endpoint: string;
    codecs: RtcCodec[];
    headerExtensions: RtcHeaderExtension[];
    // SSRCs of the server's probing streams
    serverSources: number[];
  };
};

export interface GroupCallsPort {
  // The running call of a chat, or one by its id
  get(query: { chat: PeerRef } | { id: string }): Promise<{
    call: GroupCall;
    participants: GroupCallParticipant[];
    next?: string;
    users?: ProtocolUser[];
    chats?: ProtocolChat[];
  } | undefined>;
  participants(id: string, cursor?: string): Promise<{
    items: GroupCallParticipant[]; next?: string; users?: ProtocolUser[]; chats?: ProtocolChat[];
  }>;
  create(chat: PeerRef): Promise<GroupCall>;
  // Joins, or replaces the current connection after a break
  join(id: string, request: RtcJoinRequest, options: { isMuted: boolean; as?: PeerRef }): Promise<GroupCall>;
  leave(id: string, source: number): Promise<void>;
  // Ends the call for everyone
  end(id: string): Promise<void>;
  // The current user changes their own state, or someone else's as far as they may
  editParticipant(id: string, peer: PeerRef, change: {
    isMuted?: boolean;
    isHandRaised?: boolean;
    volume?: number;
    isVideoStopped?: boolean;
    isVideoPaused?: boolean;
    isScreenPaused?: boolean;
  }): Promise<void>;
  joinScreen(id: string, request: RtcJoinRequest): Promise<void>;
  leaveScreen(id: string): Promise<void>;
  // A link that lets its holder join; with `canSpeak` they start unmuted
  invite?(id: string, options: { canSpeak: boolean }): Promise<string>;
}
