// SPDX-License-Identifier: GPL-3.0-only

import type { PeerStories, ProtocolStory, UserRef } from '@laleo/protocol';

import type { MediaSpec } from './conversations';

import { buildMedia } from './media';
import { PERSON_IDS } from './people';
import { parseFormattedText } from './text';

const HOUR = 3600;
const STORY_LIFETIME = 24 * HOUR;
const STORY_WIDTH = 1080;
const STORY_HEIGHT = 1920;

type StorySeed = {
  hoursAgo: number;
  caption: string;
  media: MediaSpec;
  viewerIds?: string[];
};

const STORY_SEEDS: Record<string, { seeds: StorySeed[]; lastReadId?: number }> = {
  [PERSON_IDS.leila]: {
    seeds: [
      { hoursAgo: 5, caption: 'طلوع آفتاب از پنجره‌ی دفتر ☀️', media: storyPhoto('5501') },
      {
        hoursAgo: 2,
        caption: 'دموی اسکرول RTL — scroll demo',
        media: {
          kind: 'video', id: '5502', width: 640, height: 360, duration: 6,
        },
      },
    ],
  },
  [PERSON_IDS.omar]: {
    seeds: [{ hoursAgo: 8, caption: 'صباح الخير من عمّان ☕', media: storyPhoto('5503') }],
    lastReadId: 1,
  },
  [PERSON_IDS.hana]: {
    seeds: [{ hoursAgo: 1, caption: 'Sketching bubble tails ✏️', media: storyPhoto('5504') }],
  },
};

const OWN_STORY_SEED: StorySeed = {
  hoursAgo: 3,
  caption: 'Garden day 🌱',
  media: storyPhoto('5505'),
  viewerIds: [PERSON_IDS.leila, PERSON_IDS.omar, PERSON_IDS.hana],
};

// Whose profiles show stories; those are the ones of `STORY_SEEDS` too
export const KEPT_STORY_PEER_IDS = new Set<string>([PERSON_IDS.omar]);

export function getStoryPeerIds() {
  return Object.keys(STORY_SEEDS);
}

export function buildPeerStories(userId: string, selfId: string, epoch: number): PeerStories | undefined {
  const isOwn = userId === selfId;
  const entry = isOwn ? { seeds: [OWN_STORY_SEED] } : STORY_SEEDS[userId];
  if (!entry) return undefined;

  const isKept = isOwn || KEPT_STORY_PEER_IDS.has(userId);
  const stories = entry.seeds.map((seed, index) => ({
    ...buildStory(index + 1, seed, isOwn, epoch), isKept: isKept ? true as const : undefined,
  }));
  const lastReadId = isOwn ? stories.length : 'lastReadId' in entry ? entry.lastReadId : undefined;
  return {
    peer: buildUserRef(userId),
    stories,
    lastReadId: lastReadId !== undefined ? String(lastReadId) : undefined,
  };
}

function buildStory(id: number, seed: StorySeed, isOwn: boolean, epoch: number): ProtocolStory {
  const date = epoch - seed.hoursAgo * HOUR;
  return {
    id: String(id),
    date,
    expiresAt: date + STORY_LIFETIME,
    media: buildMedia(seed.media),
    caption: parseFormattedText(seed.caption),
    isOutgoing: isOwn ? true : undefined,
    isPublic: true,
    views: seed.viewerIds ? {
      count: seed.viewerIds.length,
      reactionCount: 1,
      recentViewers: seed.viewerIds.map(buildUserRef),
    } : undefined,
  };
}

function buildUserRef(id: string): UserRef {
  return { kind: 'user', id };
}

function storyPhoto(id: string): MediaSpec {
  return {
    kind: 'photo', id, width: STORY_WIDTH, height: STORY_HEIGHT,
  };
}
