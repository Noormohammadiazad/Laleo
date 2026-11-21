// SPDX-License-Identifier: GPL-3.0-only

import type { InviteLink, MemberFilter, UserRef } from '@laleo/protocol';

import type { ChannelMembersFilter } from '../../api/engine/methods';
import type {
  ApiChat, ApiChatInviteImporter, ApiChatReactions, ApiExportedInvite,
} from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { getServerTime } from '../../util/serverTime';
import { withErrorReports } from '../errors';
import { uploadFile } from '../messages';
import { buildApiPhoto } from '../normalize/media';
import {
  buildApiChat, buildApiUserStatuses, buildEngineIds, buildPeerLookup,
} from '../normalize/peers';
import { buildAdminRights, buildApiChatMember, buildMemberPermissions } from '../normalize/rights';
import {
  buildDeliveredUsers, deliverPeers, markPeersDelivered, requirePeerRef, requireUserRef,
} from '../runtime';

const MEMBERS_LIMIT = 200;
const IMPORTERS_LIMIT = 100;
const AVATAR_DIMENSION = 640;
const INVITE_COLOR = 5;

const MEMBER_FILTERS: Record<ChannelMembersFilter, MemberFilter> = {
  recent: 'recent', search: 'recent', mentions: 'recent', admin: 'admins', kicked: 'banned',
};

// Making and running groups and channels. Changes of a chat and its members come back as updates.
export const MANAGEMENT_METHODS = {
  // The callers show failures of these themselves
  async createGroupChat(runtime, { title, users }) {
    const { chat, missingUsers } = await createChat(runtime, {
      kind: 'group', title, members: users.map(({ id }) => requireUserRef(runtime, id)),
    });
    return { chat, missingUsers: missingUsers || [] };
  },

  async createChannel(runtime, {
    title, about, users, isBroadcast,
  }) {
    const { chat, missingUsers } = await createChat(runtime, {
      kind: 'channel', isBroadcast, title, about, members: users?.map(({ id }) => requireUserRef(runtime, id)),
    });
    return { channel: chat, missingUsers };
  },

  async joinChannel(runtime, { channelId, isForNews }) {
    const ref = requirePeerRef(runtime, channelId);
    await runtime.adapter.management?.join(ref);
    if (isForNews) await runtime.adapter.feed?.setFeedOnly?.(ref, true);
    return { type: 'ok' as const };
  },

  async addChatMembers(runtime, chat, users) {
    const { missing } = await runtime.adapter.management?.addMembers(
      requirePeerRef(runtime, chat.id), users.map(({ id }) => requireUserRef(runtime, id)),
    ) || {};
    return buildMissingUsers(runtime, missing) || [];
  },

  // Groups of any size can do the same here, so none has to change its type first
  migrateChat: (_runtime, chat) => Promise.resolve(chat),

  async checkChatUsername(runtime, { chat, username }) {
    const isAvailable = await runtime.adapter.management?.isHandleAvailable(
      requirePeerRef(runtime, chat.id), username,
    );
    return { result: isAvailable, error: undefined };
  },

  async fetchMembers(runtime, {
    chat, memberFilter = 'recent', offset, query,
  }) {
    const { context, cursors } = runtime;
    const listKey = `members:${chat.id}:${memberFilter}:${query || ''}`;
    const cursor = offset ? cursors.get(`${listKey}:${offset}`) : undefined;
    const page = await runtime.adapter.management?.members(requirePeerRef(runtime, chat.id), {
      filter: MEMBER_FILTERS[memberFilter], text: query || undefined, cursor, limit: MEMBERS_LIMIT,
    });
    if (!page) return undefined;

    deliverPeers(runtime, page.users, page.chats);
    // The UI asks for the next page by how many members it has
    if (page.next) cursors.set(`${listKey}:${(cursor ? offset! : 0) + page.items.length}`, page.next);
    return {
      members: page.items.map((member) => buildApiChatMember(context, member)),
      userStatusesById: buildApiUserStatuses(context, page.users || []),
    };
  },

  async fetchExportedChatInvites(runtime, { peer, admin, isRevoked }) {
    const invites = await runtime.adapter.management?.invites?.list(requirePeerRef(runtime, peer.id), {
      creator: requireUserRef(runtime, admin.id), isRevoked,
    });
    return invites && { invites: invites.map((invite) => buildApiInvite(runtime, invite)) };
  },

  async fetchChatInviteImporters(runtime, {
    peer, link, offsetUser, limit = IMPORTERS_LIMIT, isRequested,
  }) {
    const { context, cursors } = runtime;
    const listKey = `importers:${peer.id}:${link || ''}:${Boolean(isRequested)}`;
    const page = await runtime.adapter.management?.invites?.users(requirePeerRef(runtime, peer.id), {
      hash: link && readInviteHash(link),
      isPending: isRequested,
      cursor: offsetUser ? cursors.get(`${listKey}:${offsetUser.id}`) : undefined,
      limit,
    });
    if (!page) return undefined;

    deliverPeers(runtime, page.users);
    const importers = page.items.map(({ user, requestedAt, about }): ApiChatInviteImporter => ({
      userId: context.identity.toEngineId(user), date: requestedAt, isRequested, about,
    }));
    const lastImporter = importers[importers.length - 1];
    if (page.next && lastImporter) cursors.set(`${listKey}:${lastImporter.userId}`, page.next);
    return { importers };
  },

  ...withErrorReports({
    async editChatParticipantRank(runtime, { chat, peer, rank }) {
      await runtime.adapter.management?.setMemberTitle?.(
        requirePeerRef(runtime, chat.id), requireUserRef(runtime, peer.id), rank,
      );
      return true as const;
    },

    async deleteChat(runtime, { chatId }) {
      await runtime.adapter.management?.delete(requirePeerRef(runtime, chatId));
      return true as const;
    },

    async deleteChannel(runtime, { channelId }) {
      await runtime.adapter.management?.delete(requirePeerRef(runtime, channelId));
      return true as const;
    },

    async leaveChannel(runtime, { chat }) {
      await runtime.adapter.management?.leave(requirePeerRef(runtime, chat.id));
      return true as const;
    },

    deleteChatUser: (runtime, { chat, user }) => removeMember(runtime, chat, user.id),
    deleteChatMember: (runtime, chat, user) => removeMember(runtime, chat, user.id),

    updateChatTitle: (runtime, chat, title) => editChat(runtime, chat, { title }).then(() => undefined),
    updateChatAbout: (runtime, chat, about) => editChat(runtime, chat, { about }).then(() => undefined),

    async editChatPhoto(runtime, { chat, photo }) {
      const avatar = photo && 'file' in photo ? await uploadFile(runtime, photo.file) : '';
      return editChat(runtime, chat, { avatar });
    },

    setChatUsername: (runtime, { chat, username }) => editChat(runtime, chat, { handle: username }),
    deactivateAllUsernames: (runtime, { chat }) => editChat(runtime, chat, { handle: '' }),
    toggleSignatures: (runtime, { chat, areSignaturesEnabled }) => (
      editChat(runtime, chat, { hasSignatures: areSignaturesEnabled })
    ),
    togglePreHistoryHidden: (runtime, { chat, isEnabled }) => editChat(runtime, chat, { isHistoryHidden: isEnabled }),
    toggleIsProtected: (runtime, { chat, isProtected }) => editChat(runtime, chat, { isProtected }),
    toggleParticipantsHidden: (runtime, { chat, isEnabled }) => (
      editChat(runtime, chat, { areMembersHidden: isEnabled })
    ),
    toggleJoinRequest: (runtime, { chat, isEnabled }) => editChat(runtime, chat, { isApprovalNeeded: isEnabled }),
    updateChatDefaultBannedRights: (runtime, { chat, bannedRights }) => (
      editChat(runtime, chat, { restrictions: buildMemberPermissions(bannedRights) })
    ),
    setChatEnabledReactions: (runtime, { chat, enabledReactions }) => (
      editChat(runtime, chat, { reactions: readReactions(enabledReactions) })
    ),

    async updateChatMemberBannedRights(runtime, {
      chat, peer, bannedRights, untilDate,
    }) {
      await runtime.adapter.management?.restrict(
        requirePeerRef(runtime, chat.id),
        requireUserRef(runtime, peer.id),
        buildMemberPermissions(bannedRights),
        untilDate || undefined,
      );
      return true as const;
    },

    async updateChatAdmin(runtime, {
      chat, user, adminRights, rank,
    }) {
      await runtime.adapter.management?.setAdmin(
        requirePeerRef(runtime, chat.id), requireUserRef(runtime, user.id), buildAdminRights(adminRights),
        rank || undefined,
      );
      return true as const;
    },

    async exportChatInvite(runtime, {
      peer, expireDate, usageLimit, isRequestNeeded, title,
    }) {
      const invite = await runtime.adapter.management?.invites?.create(requirePeerRef(runtime, peer.id), {
        title, expiresAt: expireDate || undefined, maxUses: usageLimit || undefined, isApprovalNeeded: isRequestNeeded,
      });
      return invite && buildApiInvite(runtime, invite);
    },

    // The primary link is replaced by revoking it
    async updatePrivateLink(runtime, { chat }) {
      const { invites } = runtime.adapter.management || {};
      if (!invites) return undefined;

      const ref = requirePeerRef(runtime, chat.id);
      const primary = (await invites.list(ref, {})).find(({ isPrimary }) => isPrimary);
      const link = primary ? (await invites.revoke(ref, primary.hash)).replacement : await invites.create(ref, {});
      const url = link && buildInviteUrl(runtime, link.hash);
      if (url) {
        runtime.emitUpdate({ '@type': 'updateChatFullInfo', id: chat.id, fullInfo: { inviteLink: url } });
      }
      return url;
    },

    async editExportedChatInvite(runtime, {
      peer, isRevoked, link, expireDate, usageLimit, isRequestNeeded, title,
    }) {
      const { invites } = runtime.adapter.management || {};
      if (!invites) return undefined;

      const ref = requirePeerRef(runtime, peer.id);
      const hash = readInviteHash(link);
      if (isRevoked) {
        const { revoked, replacement } = await invites.revoke(ref, hash);
        const oldInvite = buildApiInvite(runtime, revoked);
        return { oldInvite, newInvite: replacement ? buildApiInvite(runtime, replacement) : oldInvite };
      }

      const newInvite = buildApiInvite(runtime, await invites.edit(ref, hash, {
        title, expiresAt: expireDate || undefined, maxUses: usageLimit || undefined, isApprovalNeeded: isRequestNeeded,
      }));
      return { oldInvite: newInvite, newInvite };
    },

    async deleteExportedChatInvite(runtime, { peer, link }) {
      await runtime.adapter.management?.invites?.delete(requirePeerRef(runtime, peer.id), readInviteHash(link));
      return true;
    },

    async deleteRevokedExportedChatInvites(runtime, { peer, admin }) {
      const { invites } = runtime.adapter.management || {};
      const ref = requirePeerRef(runtime, peer.id);
      const revoked = await invites?.list(ref, { creator: requireUserRef(runtime, admin.id), isRevoked: true }) || [];
      await Promise.all(revoked.map(({ hash }) => invites!.delete(ref, hash)));
      return true;
    },

    async hideChatJoinRequest(runtime, { peer, user, isApproved }) {
      await runtime.adapter.management?.invites?.answerRequest(
        requirePeerRef(runtime, peer.id), requireUserRef(runtime, user.id), isApproved,
      );
      return true as const;
    },

    async hideAllChatJoinRequests(runtime, { peer, isApproved }) {
      await runtime.adapter.management?.invites?.answerRequest(requirePeerRef(runtime, peer.id), 'all', isApproved);
      return true as const;
    },

    async checkChatInvite(runtime, hash) {
      const { context } = runtime;
      const preview = await runtime.adapter.management?.invites?.preview(hash);
      if (!preview) return undefined;

      const users = buildDeliveredUsers(runtime, preview.users);
      if (preview.chat) {
        markPeersDelivered(runtime, [context.identity.toEngineId(preview.chat.ref)]);
        const chat = buildApiChat(context, preview.chat, buildPeerLookup(preview.users));
        return { chat, invite: undefined, users: undefined };
      }

      return {
        chat: undefined,
        invite: {
          title: preview.title,
          about: preview.about,
          photo: preview.avatar !== undefined ? buildApiPhoto(
            context, preview.avatar, AVATAR_DIMENSION, AVATAR_DIMENSION, getServerTime(),
          ) : undefined,
          isChannel: true,
          isBroadcast: preview.isBroadcast,
          isSuperGroup: !preview.isBroadcast,
          participantsCount: preview.memberCount,
          participantIds: preview.members && buildEngineIds(context, preview.members),
          isRequestNeeded: preview.isApprovalNeeded,
          color: INVITE_COLOR,
        },
        users,
      };
    },

    async importChatInvite(runtime, { hash }) {
      const result = await runtime.adapter.management?.invites?.accept(hash);
      // The caller of a link that needs approval has told the user so
      if (!result || result === 'pending') return undefined;

      buildDeliveredUsers(runtime, result.users);
      markPeersDelivered(runtime, [runtime.context.identity.toEngineId(result.chat.ref)]);
      return {
        type: 'ok' as const, chat: buildApiChat(runtime.context, result.chat, buildPeerLookup(result.users)),
      };
    },

    async fetchGroupsForDiscussion(runtime) {
      const page = await runtime.adapter.comments?.candidates?.();
      if (!page) return undefined;

      const lookup = buildPeerLookup(page.users);
      return page.chats?.map((chat) => buildApiChat(runtime.context, chat, lookup)) || [];
    },

    async setDiscussionGroup(runtime, { channel, chat }) {
      await runtime.adapter.comments?.link?.(
        requirePeerRef(runtime, channel.id), chat && requirePeerRef(runtime, chat.id),
      );
      return true as const;
    },
  } satisfies RuntimeMethods),

  // The caller shows the error next to the password field
  async editChatCreator(runtime, { chat, user, password }) {
    await runtime.adapter.management?.transfer?.(
      requirePeerRef(runtime, chat.id), requireUserRef(runtime, user.id), password,
    );
    return true as const;
  },

  verifyTransferOwnership: (runtime) => (
    Promise.resolve({ canTransfer: Boolean(runtime.adapter.management?.transfer) })
  ),
} satisfies RuntimeMethods;

export function buildInviteUrl(runtime: Runtime, hash: string) {
  return `${runtime.manifest.links.webPrefix}+${hash}`;
}

async function createChat(
  runtime: Runtime, newChat: Parameters<NonNullable<Runtime['adapter']['management']>['create']>[0],
) {
  const { chat, missing, users } = await runtime.adapter.management!.create(newChat);
  deliverPeers(runtime, users);
  markPeersDelivered(runtime, [runtime.context.identity.toEngineId(chat.ref)]);
  return {
    chat: buildApiChat(runtime.context, chat, buildPeerLookup(users)),
    missingUsers: buildMissingUsers(runtime, missing),
  };
}

function buildMissingUsers(runtime: Runtime, users?: UserRef[]) {
  return users?.length ? buildEngineIds(runtime.context, users).map((id) => ({ id })) : undefined;
}

async function removeMember(runtime: Runtime, chat: ApiChat, userId: string) {
  const { management } = runtime.adapter;
  const ref = requirePeerRef(runtime, chat.id);
  const user = requireUserRef(runtime, userId);
  await (user.id === runtime.context.selfRef?.id ? management?.leave(ref) : management?.removeMember(ref, user));
  return true as const;
}

async function editChat(
  runtime: Runtime, chat: ApiChat, settings: Parameters<NonNullable<Runtime['adapter']['management']>['edit']>[1],
) {
  await runtime.adapter.management?.edit(requirePeerRef(runtime, chat.id), settings);
  return true as const;
}

function readReactions(reactions?: ApiChatReactions) {
  if (!reactions) return [];
  if (reactions.type === 'all') return 'all' as const;
  return reactions.allowed.map((reaction) => (reaction.type === 'emoji' ? reaction.emoticon : undefined))
    .filter(Boolean);
}

function readInviteHash(link: string) {
  return link.slice(link.lastIndexOf('/') + 1).replace('+', '');
}

function buildApiInvite(runtime: Runtime, invite: InviteLink): ApiExportedInvite {
  return {
    link: buildInviteUrl(runtime, invite.hash),
    title: invite.title,
    date: invite.createdAt,
    adminId: invite.creator ? runtime.context.identity.toEngineId(invite.creator) : '',
    isPermanent: invite.isPrimary,
    isRevoked: invite.isRevoked,
    expireDate: invite.expiresAt,
    usageLimit: invite.maxUses,
    usage: invite.useCount,
    isRequestNeeded: invite.isApprovalNeeded,
    requested: invite.pendingRequests,
  };
}
