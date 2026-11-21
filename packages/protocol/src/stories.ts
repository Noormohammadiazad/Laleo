// SPDX-License-Identifier: GPL-3.0-only

import type { Page, ProtocolReaction, ProtocolStory } from './entities';
import type { ProtocolMedia } from './media';
import type { MessageRef, PeerRef, StoryRef } from './refs';
import type { PrivacyRule } from './settings';
import type { FormattedText } from './text';

// Who sees a story. `nobody` with `allowed` users stands for a selection.
export type StoryAudience = Omit<PrivacyRule, 'audience'> & {
  audience: PrivacyRule['audience'] | 'closeFriends';
};

// A part of the picture that does something. The center and the size are in percent of the frame, the rotation in
// degrees.
export type StoryArea = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  // Of the corners, in percent of the width
  radius?: number;
} & (
  | { type: 'link'; url: string }
  // A tap sends the reaction
  | { type: 'reaction'; reaction: ProtocolReaction; isDark?: true; isFlipped?: true }
  | { type: 'message'; ref: MessageRef }
  // `color` is the background, as a signed ARGB integer
  | { type: 'weather'; emoji: string; temperature: number; color: number }
  | { type: 'place'; latitude: number; longitude: number; title?: string }
);

type WithPeers<T> = T & Pick<Page<never>, 'users' | 'chats'>;

export type StoryPostingCheck = { isAllowed: true } | {
  isAllowed: false;
  // `tier`: only subscribers may post. The limits are those of the manifest.
  reason: 'tier' | 'activeLimit' | 'weeklyLimit' | 'monthlyLimit' | 'other';
  // When the next story may be posted
  until?: number;
  text?: string;
};

export type NewStory = {
  // Uploaded through `MediaPort.upload`, or the media of a story that is posted again
  media: ProtocolMedia;
  caption?: FormattedText;
  areas?: StoryArea[];
  music?: ProtocolMedia;
  audience: StoryAudience;
  // For how many seconds it shows
  lifetime: number;
  // Stays on the profile after it expires
  isKept?: true;
  // Can be neither forwarded nor saved
  isProtected?: true;
  // The story this one repeats
  origin?: StoryRef;
};

// With `stories.posting`
export interface StoryPostingPort {
  check(peer: PeerRef): Promise<StoryPostingCheck>;
  // Groups and channels the user may post for besides themselves
  peers(): Promise<WithPeers<{ peers: PeerRef[] }>>;
  // `clientId` stays the same when a request is repeated, so that the story is posted once
  post(peer: PeerRef, story: NewStory, clientId: string): Promise<ProtocolStory>;
  // Fields left out stay as they are; an empty caption removes it
  edit(ref: StoryRef, change: {
    media?: ProtocolMedia; caption?: FormattedText; areas?: StoryArea[];
  }): Promise<ProtocolStory>;
  setAudience(ref: StoryRef, audience: StoryAudience): Promise<void>;
}

export type StoryListQuery = {
  // The id of the oldest story known so far; the list goes on with older ones
  before?: string;
  limit: number;
};

// With `stories.kept`. Both lists run from the newest story to the oldest.
export interface KeptStoriesPort {
  // The stories that stay on a profile. `pinnedIds` lead the list whatever their age.
  list(peer: PeerRef, query: StoryListQuery): Promise<{
    stories: ProtocolStory[]; total: number; pinnedIds?: string[];
  }>;
  // All stories of a peer the user may post for, the expired ones too
  archive(peer: PeerRef, query: StoryListQuery): Promise<{ stories: ProtocolStory[]; total: number }>;
  setKept(ref: StoryRef, isKept: boolean): Promise<void>;
  // Replaces the pinned stories of a profile
  setPinned(peer: PeerRef, ids: string[]): Promise<void>;
}
