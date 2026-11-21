// SPDX-License-Identifier: GPL-3.0-only

import type {
  KeptStoriesPort, ProtocolStory, StoryArea, StoryAudience,
} from '@laleo/protocol';
import { isProtocolError } from '@laleo/protocol';

import type {
  ApiInputPrivacyRules, ApiInputStoryMediaArea, ApiMediaAreaTransform, ApiOnProgress, ApiPeer, ApiStoryMediaInput,
} from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { getIsMediaAreaVisible, transformMediaAreaCoordinates } from '../../util/storyMediaAreas';
import { getErrorMessage, withErrorReports } from '../errors';
import { learnReferences, uploadAttachment } from '../messages';
import { buildApiReaction, buildProtocolReaction } from '../normalize/messages';
import { buildApiChat, buildPeerLookup } from '../normalize/peers';
import {
  buildApiPeerStories, buildApiPostingCheck, buildApiStoriesById, buildApiStory, buildStoryArea,
} from '../normalize/stories';
import { buildFormattedText } from '../normalize/text';
import { parseSequenceId } from '../ordering';
import {
  buildDeliveredUsers, deliverPeers, requirePeerRef, requireUserRef,
} from '../runtime';

const STORIES_STATE = 'laleo-stories-1';
const STORY_VIEWERS_LIMIT = 50;
const KEPT_STORIES_LIMIT = 30;

type KeptStories = Awaited<ReturnType<KeptStoriesPort['list']>>;

export const STORY_METHODS = {
  async fetchAllStories(runtime, { isHidden }) {
    const result = await runtime.adapter.stories?.list({ isHidden });
    deliverPeers(runtime, result?.users, result?.chats);
    await Promise.all((result?.peers || []).map(({ stories }) => learnStoryMessages(runtime, stories)));

    return {
      peerStories: Object.fromEntries((result?.peers || []).map((peerStories) => [
        runtime.context.identity.toEngineId(peerStories.peer), buildApiPeerStories(runtime.context, peerStories),
      ])),
      state: STORIES_STATE,
      stealthMode: await runtime.adapter.stories?.stealth?.state() || {},
    };
  },

  fetchPeerProfileStories: (runtime, params) => fetchKeptStories(runtime, 'list', params),
  fetchStoriesArchive: (runtime, params) => fetchKeptStories(runtime, 'archive', params),

  async fetchPeerStories(runtime, { peer }) {
    const peerStories = await fetchPeerStories(runtime, peer);
    if (!peerStories) return { stories: {}, lastReadStoryId: undefined };

    const { byId, lastReadId } = buildApiPeerStories(runtime.context, peerStories);
    return { stories: byId, lastReadStoryId: lastReadId };
  },

  async fetchPeerStoriesByIds(runtime, { peer, ids }) {
    const { stories = [] } = await fetchPeerStories(runtime, peer) || {};
    return {
      stories: buildApiStoriesById(
        runtime.context, peer.id, stories.filter(({ id }) => ids.includes(parseSequenceId(id))),
      ),
    };
  },

  fetchStoryLink(runtime, { peer, storyId }) {
    const username = peer.usernames?.find(({ isActive }) => isActive)?.username;
    return Promise.resolve(username && `${runtime.manifest.links.webPrefix}${username}/s/${storyId}`);
  },

  async viewStory(runtime, { peer, storyId }) {
    await runtime.adapter.stories?.markViewed(buildStoryRef(runtime, peer, storyId));
    return true;
  },

  async markStoryRead(runtime, { peer, storyId }) {
    const ids = await runtime.adapter.stories?.markRead(requirePeerRef(runtime, peer.id), String(storyId)) || [];
    return ids.map(parseSequenceId);
  },

  async fetchStoryViewList(runtime, { peer, storyId }) {
    const { context } = runtime;
    const result = await runtime.adapter.stories?.viewers(buildStoryRef(runtime, peer, storyId), {
      limit: STORY_VIEWERS_LIMIT,
    });
    if (!result) return undefined;

    return {
      views: result.viewers.map(({ user, viewedAt, reaction }) => ({
        type: 'user' as const,
        peerId: context.identity.toEngineId(user),
        date: viewedAt,
        reaction: reaction && buildApiReaction(context, reaction),
        isUserBlocked: undefined,
        areStoriesBlocked: undefined,
      })),
      nextOffset: result.next,
      reactionsCount: result.reactionCount,
      viewsCount: result.total,
      users: buildDeliveredUsers(runtime, result.users),
    };
  },

  async fetchStoryWeather(runtime, { latitude, longitude }) {
    const weather = await runtime.adapter.stories?.weather?.({ latitude, longitude });
    return weather && { emoji: weather.emoji, temperatureC: weather.temperature };
  },

  async fetchCanPostStory(runtime, { peer }) {
    const check = await runtime.adapter.stories?.posting?.check(requirePeerRef(runtime, peer.id));
    return check && buildApiPostingCheck(check);
  },

  async fetchChatsToPostStories(runtime) {
    const result = await runtime.adapter.stories?.posting?.peers();
    if (!result) return undefined;

    const lookup = buildPeerLookup(result.users);
    return result.chats?.map((chat) => buildApiChat(runtime.context, chat, lookup));
  },

  async postStory(runtime, params, onProgress) {
    const { context } = runtime;
    const {
      peer, media, caption, privacy, period, isPinned, isNoForwards, mediaAreas, music, fwdFrom, randomId,
    } = params;
    const posting = runtime.adapter.stories?.posting;
    if (!posting) return undefined;

    const musicRef = music && context.media.toRef(music.id);
    try {
      const story = await posting.post(requirePeerRef(runtime, peer.id), {
        media: await buildStoryMedia(runtime, media, onProgress, fwdFrom),
        caption: caption && buildFormattedText(context, caption.text, caption.entities),
        areas: buildStoryAreas(runtime, mediaAreas),
        music: musicRef !== undefined ? {
          type: 'audio',
          ref: musicRef,
          duration: music!.duration,
          mimeType: music!.mimeType,
          size: music!.size,
          fileName: music!.fileName,
          title: music!.title,
          performer: music!.performer,
        } : undefined,
        audience: buildStoryAudience(runtime, privacy),
        lifetime: period,
        isKept: isPinned ? true : undefined,
        isProtected: isNoForwards ? true : undefined,
        origin: fwdFrom && buildStoryRef(runtime, fwdFrom.peer, fwdFrom.storyId),
      }, randomId);
      const apiStory = await buildDeliveredStory(runtime, peer.id, story);
      return { storyId: apiStory.id, story: apiStory };
    } catch (err) {
      return { error: getUploadError(err) };
    }
  },

  async editStory(runtime, {
    peer, storyId, media, mediaAreas, retainedAreasTransform, caption,
  }, onProgress) {
    const posting = runtime.adapter.stories?.posting;
    if (!posting) return undefined;

    try {
      const story = await posting.edit(buildStoryRef(runtime, peer, storyId), {
        media: media && await buildStoryMedia(runtime, media, onProgress),
        // New media brings new areas along with those of the story that are kept
        areas: media && [
          ...await fetchRetainedAreas(runtime, peer, storyId, retainedAreasTransform),
          ...buildStoryAreas(runtime, mediaAreas) || [],
        ],
        caption: caption && buildFormattedText(runtime.context, caption.text, caption.entities),
      });
      await emitStory(runtime, peer.id, story);
      return {};
    } catch (err) {
      return { error: getUploadError(err) };
    }
  },

  async deleteCanceledStory(runtime, { peer, storyId }) {
    const { stories } = runtime.adapter;
    if (!stories) return undefined;

    await stories.delete(buildStoryRef(runtime, peer, storyId));
    return { isDeleted: true };
  },

  ...withErrorReports({
    async editStoryPrivacy(runtime, { peer, id, privacy }) {
      await runtime.adapter.stories?.posting?.setAudience(
        buildStoryRef(runtime, peer, id), buildStoryAudience(runtime, privacy),
      );
      return true as const;
    },

    async toggleStoryInProfile(runtime, { peer, storyId, isInProfile }) {
      await runtime.adapter.stories?.kept?.setKept(buildStoryRef(runtime, peer, storyId), Boolean(isInProfile));
      return [storyId];
    },

    async saveCloseFriends(runtime, userIds) {
      await runtime.adapter.contacts?.setCloseFriends?.(userIds.map((id) => requireUserRef(runtime, id)));
      return true as const;
    },

    async toggleStoryPinnedToTop(runtime, { peer, storyIds }) {
      await runtime.adapter.stories?.kept?.setPinned(requirePeerRef(runtime, peer.id), storyIds.map(String));
      return true;
    },

    async activateStealthMode(runtime) {
      const stealthMode = await runtime.adapter.stories?.stealth?.activate();
      if (!stealthMode) return undefined;

      runtime.emitUpdate({ '@type': 'updateStealthMode', stealthMode });
      return true as const;
    },

    async sendStoryReaction(runtime, { peer, storyId, reaction }) {
      await runtime.adapter.stories?.react(
        buildStoryRef(runtime, peer, storyId), reaction && buildProtocolReaction(runtime.context, reaction),
      );
      return true as const;
    },

    async deleteStory(runtime, { peer, storyId }) {
      await runtime.adapter.stories?.delete(buildStoryRef(runtime, peer, storyId));
      return [storyId];
    },

    async toggleStoriesHidden(runtime, { peer, isHidden }) {
      await runtime.adapter.stories?.setHidden(requirePeerRef(runtime, peer.id), isHidden);
      return true;
    },
  } satisfies RuntimeMethods),
} satisfies RuntimeMethods;

export async function emitStory(runtime: Runtime, peerId: string, story: ProtocolStory) {
  runtime.emitUpdate({
    '@type': 'updateStory', peerId, story: await buildDeliveredStory(runtime, peerId, story),
  });
}

async function fetchKeptStories(
  runtime: Runtime, list: 'list' | 'archive', { peer, offsetId }: { peer: ApiPeer; offsetId?: number },
) {
  const ref = requirePeerRef(runtime, peer.id);
  const result: KeptStories | undefined = await runtime.adapter.stories?.kept?.[list](ref, {
    before: offsetId !== undefined ? String(offsetId) : undefined, limit: KEPT_STORIES_LIMIT,
  });
  if (!result) return { count: 0, stories: {}, pinnedIds: undefined };

  await learnStoryMessages(runtime, result.stories);
  return {
    count: result.total,
    stories: buildApiStoriesById(runtime.context, peer.id, result.stories),
    pinnedIds: result.pinnedIds?.map(parseSequenceId),
  };
}

async function fetchPeerStories(runtime: Runtime, peer: ApiPeer) {
  const peerStories = await runtime.adapter.stories?.peer(requirePeerRef(runtime, peer.id));
  await learnStoryMessages(runtime, peerStories?.stories || []);
  return peerStories;
}

async function buildDeliveredStory(runtime: Runtime, peerId: string, story: ProtocolStory) {
  await learnStoryMessages(runtime, [story]);
  return buildApiStory(runtime.context, peerId, story);
}

// Gives the messages that stories link to their engine ids
function learnStoryMessages(runtime: Runtime, stories: ProtocolStory[]) {
  const refs = stories.flatMap(({ areas = [] }) => areas)
    .map((area) => (area.type === 'message' ? area.ref : undefined)).filter(Boolean);
  return Promise.all(refs.map(({ chat, id }) => learnReferences(runtime, chat, [id])));
}

async function buildStoryMedia(
  runtime: Runtime, media: ApiStoryMediaInput, onProgress?: ApiOnProgress,
  source?: { peer: ApiPeer; storyId: number },
) {
  if (media.type === 'upload') {
    const uploaded = await uploadAttachment(runtime, media.attachment, onProgress);
    return uploaded.type === 'video' && media.isSilent ? { ...uploaded, isSilent: true as const } : uploaded;
  }

  const { stories = [] } = source ? await fetchPeerStories(runtime, source.peer) || {} : {};
  const story = stories.find(({ id }) => id === String(source?.storyId));
  if (!story) throw new Error('The story to repeat is gone');
  return story.media;
}

async function fetchRetainedAreas(
  runtime: Runtime, peer: ApiPeer, storyId: number, transform?: ApiMediaAreaTransform,
): Promise<StoryArea[]> {
  if (!transform) return [];

  const { stories = [] } = await fetchPeerStories(runtime, peer) || {};
  const { areas = [] } = stories.find(({ id }) => id === String(storyId)) || {};
  return areas.map((area) => ({ ...area, ...transformMediaAreaCoordinates(area, transform) }))
    .filter(getIsMediaAreaVisible);
}

function buildStoryAreas(runtime: Runtime, areas?: ApiInputStoryMediaArea[]) {
  return areas?.map((area) => buildStoryArea(runtime.context, area)).filter(Boolean);
}

function buildStoryAudience(runtime: Runtime, rules: ApiInputPrivacyRules): StoryAudience {
  const toRefs = (peers: { id: string }[] = []) => peers.map(({ id }) => requirePeerRef(runtime, id));
  return {
    audience: rules.visibility === 'everybody' ? 'everyone'
      : rules.visibility === 'closeFriends' || rules.visibility === 'nobody' ? rules.visibility : 'contacts',
    allowed: [...toRefs(rules.allowedUsers), ...toRefs(rules.allowedChats)],
    denied: [...toRefs(rules.blockedUsers), ...toRefs(rules.blockedChats)],
  };
}

function buildStoryRef(runtime: Runtime, peer: Pick<ApiPeer, 'id'>, storyId: number) {
  return { peer: requirePeerRef(runtime, peer.id), id: String(storyId) };
}

function getUploadError(err: unknown) {
  return isProtocolError(err) ? err.code : getErrorMessage(err);
}
