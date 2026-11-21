// SPDX-License-Identifier: GPL-3.0-only

import type {
  PeerStories, ProtocolStory, StoryArea, StoryAudience, StoryPostingCheck,
} from '@laleo/protocol';

import type {
  ApiInputStoryMediaArea, ApiMediaArea, ApiMediaAreaCoordinates, ApiPeerStories, ApiPrivacySettings, ApiStory,
  ApiStoryPostingCheck,
} from '../../api/types';
import type { NormalizeContext } from './context';

import { parseSequenceId } from '../ordering';
import { buildApiMediaContent } from './media';
import { buildApiReaction, buildProtocolReaction } from './messages';
import { buildEngineIds } from './peers';
import { buildApiFormattedText } from './text';

const VISIBILITIES: Record<StoryAudience['audience'], ApiPrivacySettings['visibility']> = {
  everyone: 'everybody',
  contacts: 'contacts',
  closeFriends: 'closeFriends',
  nobody: 'nobody',
};

const POSTING_REFUSALS = {
  tier: 'premiumRequired',
  activeLimit: 'countLimit',
  weeklyLimit: 'weeklyLimit',
  monthlyLimit: 'monthlyLimit',
  other: 'error',
} as const;

export function buildApiPeerStories(context: NormalizeContext, { peer, stories, lastReadId }: PeerStories) {
  const peerId = context.identity.toEngineId(peer);
  const byId = buildApiStoriesById(context, peerId, stories);
  return {
    byId,
    orderedIds: stories.map(({ id }) => parseSequenceId(id)),
    profileIds: [],
    lastReadId: lastReadId !== undefined ? parseSequenceId(lastReadId) : undefined,
  } satisfies ApiPeerStories & { lastReadId?: number };
}

export function buildApiStoriesById(context: NormalizeContext, peerId: string, stories: ProtocolStory[]) {
  return Object.fromEntries(stories.map((story) => [parseSequenceId(story.id), buildApiStory(context, peerId, story)]));
}

export function buildApiStory(context: NormalizeContext, peerId: string, story: ProtocolStory): ApiStory {
  const { audience, origin } = story;
  return {
    '@type': 'story',
    id: parseSequenceId(story.id),
    peerId,
    date: story.date,
    expireDate: story.expiresAt,
    content: {
      ...buildApiMediaContent(context, story.media, story.date),
      text: story.caption && buildApiFormattedText(context, story.caption),
    },
    isOut: story.isOutgoing,
    isPublic: story.isPublic,
    isForContacts: audience?.audience === 'contacts' ? true : undefined,
    isForCloseFriends: audience?.audience === 'closeFriends' ? true : undefined,
    isForSelectedContacts: audience?.audience === 'nobody' ? true : undefined,
    visibility: audience && buildApiAudience(context, audience),
    isInProfile: story.isKept,
    isEdited: story.isEdited,
    noForwards: story.isProtected,
    sentReaction: story.reaction && buildApiReaction(context, story.reaction),
    mediaAreas: story.areas?.map((area) => buildApiMediaArea(context, area)).filter(Boolean),
    music: story.music && buildApiMediaContent(context, story.music, story.date).audio,
    forwardInfo: origin && {
      fromPeerId: context.identity.toEngineId(origin.peer), storyId: parseSequenceId(origin.id),
    },
    views: story.views && {
      viewsCount: story.views.count,
      reactionsCount: story.views.reactionCount,
      recentViewerIds: story.views.recentViewers.map((user) => context.identity.toEngineId(user)),
      hasViewers: story.views.count > 0 ? true : undefined,
    },
  };
}

export function buildApiPostingCheck(check: StoryPostingCheck): ApiStoryPostingCheck {
  if (check.isAllowed) return { type: 'allowed' };

  const { until, text } = check;
  const type = POSTING_REFUSALS[check.reason];
  switch (type) {
    case 'weeklyLimit':
    case 'monthlyLimit':
      return { type, until };
    case 'error':
      return { type, error: text };
    default:
      return { type };
  }
}

export function buildStoryArea(
  context: NormalizeContext, area: ApiInputStoryMediaArea | ApiMediaArea,
): StoryArea | undefined {
  const { coordinates } = area;
  switch (area.type) {
    case 'url':
      return { ...coordinates, type: 'link', url: area.url };
    case 'suggestedReaction': {
      const reaction = buildProtocolReaction(context, area.reaction);
      return reaction && {
        ...coordinates,
        type: 'reaction',
        reaction,
        isDark: area.isDark ? true : undefined,
        isFlipped: area.isFlipped ? true : undefined,
      };
    }
    case 'weather':
      return {
        ...coordinates, type: 'weather', emoji: area.emoji, temperature: area.temperatureC, color: area.color,
      };
    case 'channelPost': {
      const chat = context.identity.toPeerRef('channel' in area ? area.channel.id : area.channelId);
      const id = chat && context.ordering.toNativeId(chat, area.messageId);
      return id !== undefined ? { ...coordinates, type: 'message', ref: { chat: chat!, id } } : undefined;
    }
    case 'venue':
    case 'geoPoint':
      return {
        ...coordinates,
        type: 'place',
        latitude: area.geo.lat,
        longitude: area.geo.long,
        title: area.type === 'venue' ? area.title : undefined,
      };
    default:
      return undefined;
  }
}

function buildApiMediaArea(context: NormalizeContext, area: StoryArea): ApiMediaArea | undefined {
  const coordinates: ApiMediaAreaCoordinates = {
    x: area.x, y: area.y, width: area.width, height: area.height, rotation: area.rotation, radius: area.radius,
  };
  switch (area.type) {
    case 'link':
      return { type: 'url', coordinates, url: area.url };
    case 'reaction':
      return {
        type: 'suggestedReaction',
        coordinates,
        reaction: buildApiReaction(context, area.reaction),
        isDark: area.isDark,
        isFlipped: area.isFlipped,
      };
    case 'weather':
      return {
        type: 'weather', coordinates, emoji: area.emoji, temperatureC: area.temperature, color: area.color,
      };
    case 'message': {
      const messageId = context.ordering.toOrdinal(area.ref.chat, area.ref.id);
      return messageId !== undefined ? {
        type: 'channelPost', coordinates, channelId: context.identity.toEngineId(area.ref.chat), messageId,
      } : undefined;
    }
    case 'place': {
      const geo = { lat: area.latitude, long: area.longitude };
      return area.title ? {
        type: 'venue', coordinates, geo, title: area.title,
      } : { type: 'geoPoint', coordinates, geo };
    }
  }
}

function buildApiAudience(
  context: NormalizeContext, { audience, allowed = [], denied = [] }: StoryAudience,
): ApiPrivacySettings {
  const toIds = (refs: typeof allowed, isUser: boolean) => (
    buildEngineIds(context, refs.filter(({ kind }) => (kind === 'user') === isUser))
  );
  return {
    visibility: VISIBILITIES[audience],
    allowUserIds: toIds(allowed, true),
    allowChatIds: toIds(allowed, false),
    blockUserIds: toIds(denied, true),
    blockChatIds: toIds(denied, false),
    botsPrivacy: 'none',
  };
}
