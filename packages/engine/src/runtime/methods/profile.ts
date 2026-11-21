// SPDX-License-Identifier: GPL-3.0-only

import type { AudioMedia } from '@laleo/protocol';

import type { ApiAudio } from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { withErrorReports } from '../errors';
import { buildApiAudio } from '../normalize/media';
import {
  buildApiChat, buildApiUsernames, buildEngineIds, buildPeerLookup,
} from '../normalize/peers';
import { buildFormattedText } from '../normalize/text';
import {
  buildDeliveredUsers, deliverPeers, requirePeerRef, requireUserRef,
} from '../runtime';

const SAVED_MUSIC_LIMIT = 1000;

// What people put on their profiles besides the fields of the edit screen, and the peers shown next to a profile
export const PROFILE_METHODS = {
  async fetchAdminedPersonalChannelIds(runtime) {
    const result = await runtime.adapter.profile?.channels?.list();
    if (!result) return undefined;

    deliverPeers(runtime, result.users, result.chats);
    return buildEngineIds(runtime.context, result.peers);
  },

  async fetchSavedMusic(runtime, { user, offset, limit }) {
    const result = await runtime.adapter.profile?.music?.list(requireUserRef(runtime, user.id), { offset, limit });
    return result && {
      audios: result.tracks.map((track) => buildApiAudio(runtime.context, track)), count: result.total,
    };
  },

  async fetchSavedMusicIds(runtime) {
    const { adapter, context } = runtime;
    const result = await adapter.profile?.music?.list(context.selfRef!, { offset: 0, limit: SAVED_MUSIC_LIMIT });
    return result?.tracks.map(({ ref }: AudioMedia) => context.media.toEngineId(ref));
  },

  async fetchChannelRecommendations(runtime, { chat }) {
    const result = await runtime.adapter.peers.similar?.(chat && requirePeerRef(runtime, chat.id));
    if (!result) return undefined;

    deliverPeers(runtime, result.users, result.chats);
    const lookup = buildPeerLookup(result.users);
    const similarChannels = result.chats?.map((item) => buildApiChat(runtime.context, item, lookup)) || [];
    return { similarChannels, count: result.total ?? similarChannels.length };
  },

  async fetchBotsRecommendations(runtime, { user }) {
    const result = await runtime.adapter.peers.similar?.(requireUserRef(runtime, user.id));
    const similarBots = result && buildDeliveredUsers(runtime, result.users);
    return similarBots && { similarBots, count: result.total ?? similarBots.length };
  },

  ...withErrorReports({
    async updateBirthday(runtime, birthday) {
      await runtime.adapter.profile?.setBirthday?.(birthday);
      return true as const;
    },

    async updatePersonalChannel(runtime, channel) {
      await runtime.adapter.profile?.channels?.set(channel && requirePeerRef(runtime, channel.id));
      return true as const;
    },

    async saveMusic(runtime, { audio, shouldRemove, afterAudio }) {
      const music = runtime.adapter.profile?.music;
      const ref = requireTrackRef(runtime, audio);
      if (shouldRemove) {
        await music?.remove(ref);
      } else {
        await music?.save(ref, afterAudio && requireTrackRef(runtime, afterAudio));
      }
      return true as const;
    },

    async updateContactNote(runtime, user, { text, entities }) {
      await runtime.adapter.contacts?.setNote?.(
        requireUserRef(runtime, user.id), buildFormattedText(runtime.context, text, entities),
      );
      return true as const;
    },

    // The UI sends the inactive names too, which have no place in the order
    async reorderUsernames(runtime, { usernames, chatId }) {
      const activeNames = await fetchActiveUsernames(runtime, chatId);
      await setActiveUsernames(runtime, usernames.filter((username) => activeNames.includes(username)), chatId);
      return true;
    },

    async toggleUsername(runtime, { username, isActive, chatId }) {
      const others = (await fetchActiveUsernames(runtime, chatId)).filter((name) => name !== username);
      await setActiveUsernames(runtime, isActive ? [...others, username] : others, chatId);
      return true;
    },
  } satisfies RuntimeMethods),
} satisfies RuntimeMethods;

function requireTrackRef({ context }: Runtime, { id }: ApiAudio) {
  return context.media.toRef(id)!;
}

async function fetchActiveUsernames(runtime: Runtime, chatId?: string) {
  const handles = chatId !== undefined ? (await fetchOwnChat(runtime, chatId))?.handles
    : (await runtime.adapter.account.self()).user.handles;
  return (buildApiUsernames(handles) || []).filter(({ isActive }) => isActive).map(({ username }) => username);
}

async function fetchOwnChat(runtime: Runtime, chatId: string) {
  const ref = requirePeerRef(runtime, chatId);
  const page = await runtime.adapter.chats.entry?.(ref);
  return page?.chats?.find((chat) => chat.ref.kind === ref.kind && chat.ref.id === ref.id);
}

async function setActiveUsernames(runtime: Runtime, usernames: string[], chatId?: string) {
  await runtime.adapter.profile?.setActiveHandles?.(
    usernames, chatId !== undefined ? requirePeerRef(runtime, chatId) : undefined,
  );
}
