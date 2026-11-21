import type { P2pVideoSource } from '../../lib/calls/p2p/mediaController';
import type { P2pVideoRotation, P2pVideoState } from '../../lib/calls/p2p/messages';
import type {
  ApiIceServer,
  GroupCallConnectionState,
  GroupCallParticipant,
} from '../../lib/vibecalls';

export interface ApiGroupCall {
  chatId?: string;
  isLoaded?: boolean;
  id: string;
  joinMuted?: true;
  canChangeJoinMuted?: true;
  canStartVideo?: true;
  joinDateAsc?: true;
  scheduleStartSubscribed?: true;
  participantsCount: number;
  params?: any;
  title?: string;
  recordStartDate?: number;
  scheduleDate?: number;
  version: number;
  inviteHash?: string;

  nextOffset?: string;
  localSource?: number;
  localJoinAsId?: string;
  participants: Record<string, GroupCallParticipant>;
  connectionState: GroupCallConnectionState;
  isSpeakerDisabled?: boolean;
}

export type ApiPhoneCallLocalMedia = {
  isMuted: boolean;
  videoSource: P2pVideoSource;
};

export interface ApiPhoneCall {
  state?: 'active' | 'waiting' | 'discarded' | 'requested' | 'accepted' | 'requesting';
  isConnected?: boolean;
  isReconnecting?: boolean;
  id: string;
  adminId?: string;
  participantId?: string;
  isVideo?: boolean;
  isP2pAllowed?: boolean;
  date?: number;
  receiveDate?: number;
  connectedDate?: number;
  p2pAllowed?: boolean;
  iceServers?: ApiIceServer[];
  needRating?: boolean;
  needDebug?: boolean;
  reason?: 'missed' | 'disconnect' | 'hangup' | 'busy';
  duration?: number;
  // The tab of this session that requested or accepted the call and therefore runs its media
  ownerTabId?: number;

  // Emoji both parties compare, when the backend provides them
  emojis?: string;

  // The peer's media
  isMuted?: boolean;
  videoState?: P2pVideoState;
  videoRotation?: P2pVideoRotation;
  screencastState?: P2pVideoState;
  isBatteryLow?: boolean;

  localMedia?: ApiPhoneCallLocalMedia;
}

export type ApiPhoneCallDiscardReason = 'missed' | 'disconnect' | 'hangup' | 'busy';
