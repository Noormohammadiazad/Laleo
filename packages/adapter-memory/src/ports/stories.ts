// SPDX-License-Identifier: GPL-3.0-only

import type {
  PeerRef, PeerStories, ProtocolReaction, ProtocolStory, StealthState, StoriesPort, StoryListQuery, StoryRef,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';

import {
  emit, getNow, getWorld, requireChat,
} from '../state';
import { getPeerKey, SELF_ID } from '../world';
import { buildPeerStories, getStoryPeerIds } from '../world/stories';
import { respond } from './money';

const VIEWER_STEP_SECONDS = 600;
const MAX_ACTIVE_STORIES = 100;
const TROPIC_LATITUDE = 23;
const STEALTH_SECONDS = 1500;
const STEALTH_COOLDOWN_SECONDS = 10800;

export function createStoriesPort(state: MemoryState): StoriesPort {
  const reactions = new Map<string, ProtocolReaction | undefined>();
  const hiddenPeerKeys = new Set<string>();
  // Of the peers whose stories the user changed, by peer
  const changed = new Map<string, ProtocolStory[]>();
  const postedIds = new Map<string, string>();
  const pinnedIds = new Map<string, string[]>();
  let stealth: StealthState = {};

  function getAllStories(peer: PeerRef): ProtocolStory[] {
    return changed.get(getPeerKey(peer))
      || (peer.kind === 'user' && buildPeerStories(peer.id, SELF_ID, getWorld(state).epoch)?.stories) || [];
  }

  function getPeerStories(peer: PeerRef): PeerStories | undefined {
    const stories = getAllStories(peer).filter(({ expiresAt }) => expiresAt > getWorld(state).epoch);
    const seed = peer.kind === 'user' ? buildPeerStories(peer.id, SELF_ID, getWorld(state).epoch) : undefined;
    if (!stories.length) return undefined;

    return {
      peer,
      stories: stories.map((story) => ({ ...story, reaction: reactions.get(getStoryKey({ peer, id: story.id })) })),
      lastReadId: canPostFor(peer) ? stories[stories.length - 1].id : seed?.lastReadId,
    };
  }

  function canPostFor(peer: PeerRef) {
    return peer.kind === 'user' ? peer.id === SELF_ID : requireChat(state, peer).chat.membership?.role === 'owner';
  }

  function changeStory({ peer, id }: StoryRef, change: Partial<ProtocolStory>) {
    const stories = getAllStories(peer);
    const story = stories.find((item) => item.id === id);
    if (!story || !canPostFor(peer)) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown story ${id}` });

    const next = { ...story, ...change };
    changed.set(getPeerKey(peer), stories.map((item) => (item === story ? next : item)));
    emit(state, { type: 'story.upsert', peer, story: next });
    return next;
  }

  function listStories(peer: PeerRef, { before, limit }: StoryListQuery, isKept?: true) {
    const stories = getAllStories(peer).filter((story) => !isKept || story.isKept).reverse();
    const older = before !== undefined ? stories.filter(({ id }) => Number(id) < Number(before)) : stories;
    return Promise.resolve({
      stories: older.slice(0, limit),
      total: stories.length,
      pinnedIds: isKept ? pinnedIds.get(getPeerKey(peer)) : undefined,
    });
  }

  return {
    list({ isHidden }) {
      const { users, chats } = getWorld(state);
      const refs: PeerRef[] = [SELF_ID, ...getStoryPeerIds()].map((id) => ({ kind: 'user', id }));
      const channels = [...chats.values()].map(({ chat }) => chat)
        .filter(({ ref }) => ref.kind !== 'user' && changed.has(getPeerKey(ref)));
      const peers = [...refs, ...channels.map(({ ref }) => ref)]
        .filter((ref) => hiddenPeerKeys.has(getPeerKey(ref)) === Boolean(isHidden))
        .map(getPeerStories).filter((entry) => entry !== undefined);
      return Promise.resolve({
        peers,
        users: peers.filter(({ peer }) => peer.kind === 'user').map(({ peer }) => users.get(peer.id)!),
        chats: channels,
      });
    },

    peer: (ref) => Promise.resolve(getPeerStories(ref)),
    markViewed: () => Promise.resolve(),
    markRead: (_peer, upTo) => Promise.resolve([upTo]),

    react(ref, reaction) {
      reactions.set(getStoryKey(ref), reaction);
      return Promise.resolve();
    },

    delete({ peer, id }) {
      changed.set(getPeerKey(peer), getAllStories(peer).filter((story) => story.id !== id));
      return Promise.resolve();
    },

    setHidden(ref, isHidden) {
      if (isHidden) {
        hiddenPeerKeys.add(getPeerKey(ref));
      } else {
        hiddenPeerKeys.delete(getPeerKey(ref));
      }
      return Promise.resolve();
    },

    // The current user's story lists its viewers, the most recent first
    viewers(ref) {
      const world = getWorld(state);
      const viewers = getAllStories(ref.peer).find(({ id }) => id === ref.id)?.views?.recentViewers || [];
      return Promise.resolve({
        viewers: viewers.map((user, index) => ({
          user,
          viewedAt: world.epoch - (index + 1) * VIEWER_STEP_SECONDS,
          reaction: index === 0 ? { emoji: '❤' } : undefined,
        })),
        total: viewers.length,
        reactionCount: viewers.length ? 1 : 0,
        users: viewers.map(({ id }) => world.users.get(id)!),
      });
    },

    weather: ({ latitude }) => Promise.resolve(Math.abs(latitude) < TROPIC_LATITUDE
      ? { emoji: '☀️', temperature: 31 } : { emoji: '⛅️', temperature: 18 }),

    posting: {
      check: (peer) => Promise.resolve((getPeerStories(peer)?.stories.length ?? 0) < MAX_ACTIVE_STORIES
        ? { isAllowed: true } : { isAllowed: false, reason: 'activeLimit' }),

      peers() {
        const chats = [...getWorld(state).chats.values()].map(({ chat }) => chat)
          .filter(({ ref }) => ref.kind !== 'user' && canPostFor(ref));
        return Promise.resolve({ peers: chats.map(({ ref }) => ref), chats });
      },

      post(peer, { lifetime, ...content }, clientId) {
        const stories = getAllStories(peer);
        const known = stories.find(({ id }) => id === postedIds.get(clientId));
        if (known) return Promise.resolve(known);
        if (!canPostFor(peer)) {
          return Promise.reject(new ProtocolError({ code: 'FORBIDDEN', message: 'Only owners post stories' }));
        }

        // The world can be set in a time ahead of the clock
        const now = Math.max(getNow(), getWorld(state).epoch);
        const story: ProtocolStory = {
          ...content,
          id: String(Math.max(0, ...stories.map(({ id }) => Number(id))) + 1),
          date: now,
          expiresAt: now + lifetime,
          isOutgoing: true,
          isPublic: content.audience.audience === 'everyone' ? true : undefined,
          views: { count: 0, reactionCount: 0, recentViewers: [] },
        };
        postedIds.set(clientId, story.id);
        changed.set(getPeerKey(peer), [...stories, story]);
        return Promise.resolve(story);
      },

      edit: (ref, { media, caption, areas }) => respond(() => changeStory(ref, {
        ...media && { media, areas },
        ...caption && { caption: caption.text ? caption : undefined },
        isEdited: true,
      })),

      setAudience: (ref, audience) => respond(() => {
        changeStory(ref, { audience, isPublic: audience.audience === 'everyone' ? true : undefined });
      }),
    },

    kept: {
      list: (peer, query) => listStories(peer, query, true),
      archive: (peer, query) => listStories(peer, query),
      setKept: (ref, isKept) => respond(() => {
        changeStory(ref, { isKept: isKept ? true : undefined });
      }),
      setPinned: (peer, ids) => respond(() => {
        pinnedIds.set(getPeerKey(peer), ids);
      }),
    },

    stealth: {
      state: () => Promise.resolve(stealth),

      activate() {
        const now = getNow();
        stealth = { activeUntil: now + STEALTH_SECONDS, cooldownUntil: now + STEALTH_COOLDOWN_SECONDS };
        return Promise.resolve(stealth);
      },
    },
  };
}

function getStoryKey({ peer, id }: StoryRef) {
  return `${getPeerKey(peer)}/${id}`;
}
