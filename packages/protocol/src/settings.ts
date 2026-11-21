// SPDX-License-Identifier: GPL-3.0-only

import type {
  Birthday, NotifySettings, Page, ProtocolReaction,
} from './entities';
import type { AudioMedia } from './media';
import type { MediaRef, PeerRef, UserRef } from './refs';

type WithPeers<T> = T & Pick<Page<never>, 'users' | 'chats'>;

// A setting that is on or off
export interface Switch {
  isOn(): Promise<boolean>;
  set(isOn: boolean): Promise<void>;
}

export type ProfileField = 'name' | 'about' | 'avatar' | 'handle';

// The current user's own profile
export interface ProfilePort {
  // An empty string clears `lastName`, `about`, `avatar` or `handle`
  edit(change: {
    firstName?: string;
    lastName?: string;
    about?: string;
    avatar?: MediaRef;
    handle?: string;
  }): Promise<void>;
  isHandleAvailable(handle: string): Promise<boolean>;
  // With `profile.birthday`; without one, it is no longer shown
  setBirthday?(birthday?: Birthday): Promise<void>;
  // With `profile.channel`: the channels the user can show, and the one they do
  channels?: {
    list(): Promise<WithPeers<{ peers: PeerRef[] }>>;
    set(channel?: PeerRef): Promise<void>;
  };
  // With `profile.music`: audio files people show on their profiles, in their order
  music?: {
    list(user: UserRef, query: { offset: number; limit: number }): Promise<{ tracks: AudioMedia[]; total: number }>;
    // Adds a track of a message, or moves one of the list: right after `after`, or to the top
    save(track: MediaRef, after?: MediaRef): Promise<void>;
    remove(track: MediaRef): Promise<void>;
  };
  // With `profile.handleOrder`: which handles of the user, or of a group or channel they run, are shown and in
  // which order. The rest become inactive.
  setActiveHandles?(handles: string[], chat?: PeerRef): Promise<void>;
}

export type PrivacyKey = 'phone' | 'findByPhone' | 'presence' | 'avatar' | 'about' | 'forwards' | 'invites' | 'calls'
  | 'peerToPeerCalls' | 'voiceMessages' | 'birthday' | 'gifts' | 'music';

export type PrivacyRule = {
  audience: 'everyone' | 'contacts' | 'nobody';
  // Exceptions: users, and groups for all of their members
  allowed?: PeerRef[];
  denied?: PeerRef[];
};

export interface PrivacyPort {
  get(key: PrivacyKey): Promise<PrivacyRule>;
  set(key: PrivacyKey, rule: PrivacyRule): Promise<PrivacyRule>;
  // With `privacy.autoArchive`: new chats with people who are not contacts start archived and muted
  autoArchive?: Switch;
  // With `privacy.readTime`: nobody sees when the user read their messages, and the user does not see it of others
  hiddenReadTime?: Switch;
}

export interface BlockingPort {
  list(query: { cursor?: string; limit: number }): Promise<{ peers: PeerRef[]; total: number; next?: string }>;
  setBlocked(peer: PeerRef, isBlocked: boolean): Promise<void>;
}

export type Report = {
  peer: PeerRef;
  // What is reported: messages, a story, the picture or a reaction of the peer; without any, the peer itself
  messageIds?: string[];
  storyId?: string;
  isAvatar?: true;
  reaction?: ProtocolReaction;
  // The answers so far
  option?: string;
  comment?: string;
};

// The backend asks what is wrong step by step, until it has what it needs
export type ReportStep =
  | { type: 'done' }
  | { type: 'choose'; title: string; options: { id: string; text: string }[] }
  | { type: 'comment'; option: string; isOptional?: true };

export interface ReportingPort {
  report(report: Report): Promise<ReportStep>;
}

export type ChatKind = 'users' | 'groups' | 'channels';

// How chats notify unless they have settings of their own
export interface NotificationsPort {
  defaults(): Promise<Record<ChatKind, NotifySettings>>;
  setDefault(kind: ChatKind, settings: NotifySettings): Promise<void>;
  // With `notifications.contactJoined`: whether the user hears that a contact made an account
  contactJoined?: Switch;
}
