// SPDX-License-Identifier: GPL-3.0-only

import type {
  ChatFolder, ChatMembership, EmojiStatus, FolderEdit, Handle, NotifySettings, PeerRef, Presence, ProtocolChat,
  ProtocolUser,
} from '@laleo/protocol';

import type {
  ApiChat, ApiChatFolder, ApiEmojiStatusType, ApiPeerNotifySettings, ApiUser, ApiUsername, ApiUserStatus,
} from '../../api/types';
import type { NormalizeContext } from './context';

import { omitUndefined } from '../../util/iteratees';
import { getPeerKey } from '../identity';
import { parseSequenceId } from '../ordering';
import { buildApiAdminRights, buildApiBannedRights, buildApiOwnerRights } from './rights';
import { buildApiFormattedText } from './text';

const FOLDER_KINDS = ['contacts', 'nonContacts', 'groups', 'channels', 'bots'] as const;
const FOLDER_EXCLUSIONS = [
  ['excludeMuted', 'muted'], ['excludeRead', 'read'], ['excludeArchived', 'archived'],
] as const;

export type PeerLookup = Map<string, ProtocolUser>;

export function buildPeerLookup(users: ProtocolUser[] | undefined): PeerLookup {
  return new Map(users?.map((user) => [getPeerKey(user.ref), user]));
}

export function buildApiUser(context: NormalizeContext, user: ProtocolUser): ApiUser {
  const isSelf = context.selfRef?.id === user.ref.id;
  const stories = context.capabilities.stories ? user.stories : undefined;
  return {
    id: context.identity.toEngineId(user.ref),
    isSelf: isSelf ? true : undefined,
    isSupport: context.supportRef?.id === user.ref.id ? true : undefined,
    type: user.isBot ? 'userTypeBot' : 'userTypeRegular',
    firstName: user.firstName,
    lastName: user.lastName,
    phoneNumber: user.phone ?? '',
    isPhoneCollectible: user.isPhoneCollectible,
    usernames: buildApiUsernames(user.handles),
    hasUsername: user.handles?.length ? true : undefined,
    isContact: user.isContact,
    isCloseFriend: user.isCloseFriend,
    isVerified: user.isVerified,
    isPremium: context.capabilities.tiers && user.tierId !== undefined ? true : undefined,
    tierId: context.capabilities.tiers ? user.tierId : undefined,
    avatarPhotoId: user.avatar !== undefined ? context.media.toEngineId(user.avatar) : undefined,
    hasStories: stories ? true : undefined,
    maxStoryId: stories ? parseSequenceId(stories.latestId) : undefined,
    hasUnreadStories: stories?.hasUnread,
    emojiStatus: buildApiEmojiStatus(context, user.emojiStatus),
    canBotBeInvitedToGroup: user.bot?.canJoinGroups,
    botPlaceholder: context.capabilities.bots?.inline ? user.bot?.inlinePlaceholder : undefined,
    hasMainMiniApp: context.capabilities.miniApps ? user.bot?.hasMainApp : undefined,
  };
}

function buildApiEmojiStatus(
  { capabilities, media }: NormalizeContext, status: EmojiStatus | undefined,
): ApiEmojiStatusType | undefined {
  return status && capabilities.emojiStatus
    ? { type: 'regular', documentId: media.toEngineId(status.emoji), until: status.expiresAt } : undefined;
}

export function buildApiUserStatus(presence: Presence): ApiUserStatus {
  switch (presence.state) {
    case 'online':
      return { type: 'userStatusOnline', expires: presence.expiresAt };
    case 'offline':
      return { type: 'userStatusOffline', wasOnline: presence.lastSeenAt };
    case 'recently':
      return { type: 'userStatusRecently' };
    case 'lastWeek':
      return { type: 'userStatusLastWeek' };
    case 'lastMonth':
      return { type: 'userStatusLastMonth' };
    case 'hidden':
      return { type: 'userStatusEmpty' };
  }
}

export function buildApiUserStatuses(context: NormalizeContext, users: ProtocolUser[]) {
  if (!context.capabilities.presence) return {};

  return Object.fromEntries(users.filter(({ presence }) => presence).map((user) => [
    context.identity.toEngineId(user.ref), buildApiUserStatus(user.presence!),
  ])) as Record<string, ApiUserStatus>;
}

// A direct chat is named and pictured after its user, which the lookup must hold
export function buildApiChat(context: NormalizeContext, chat: ProtocolChat, users: PeerLookup): ApiChat {
  const id = context.identity.toEngineId(chat.ref);
  if (chat.ref.kind === 'user') {
    const user = users.get(getPeerKey(chat.ref));
    return {
      id,
      type: 'chatTypePrivate',
      title: user ? [user.firstName, user.lastName].filter(Boolean).join(' ') : chat.title ?? '',
      avatarPhotoId: user?.avatar !== undefined ? context.media.toEngineId(user.avatar) : undefined,
      isVerified: user?.isVerified,
      ...buildSharedChatFields(context, chat),
    };
  }

  const { capabilities } = context;
  const { membership, restrictions } = chat;
  const isForum = Boolean(chat.topics && capabilities.topics);
  const isInNews = capabilities.feed?.feedOnly ? chat.isFeedOnly : undefined;
  context.threads.learnChat(isForum ? chat : { ref: chat.ref });

  return {
    id,
    // Only a large group can have topics in the UI
    type: chat.ref.kind === 'group' && !isForum
      ? 'chatTypeBasicGroup'
      : chat.isBroadcast ? 'chatTypeChannel' : 'chatTypeSuperGroup',
    title: chat.title ?? '',
    membersCount: chat.memberCount,
    avatarPhotoId: chat.avatar !== undefined ? context.media.toEngineId(chat.avatar) : undefined,
    usernames: buildApiUsernames(chat.handles),
    hasUsername: chat.handles?.length ? true : undefined,
    isVerified: chat.isVerified,
    emojiStatus: buildApiEmojiStatus(context, chat.emojiStatus),
    isForum: isForum ? true : undefined,
    ...buildSharedChatFields(context, chat),
    areSignaturesShown: chat.hasSignatures,
    isJoinRequest: chat.isApprovalNeeded,
    isCallActive: capabilities.groupCalls ? chat.hasCall : undefined,
    isCallNotEmpty: capabilities.groupCalls ? chat.hasCall : undefined,
    // Channels of the feed count as not joined, which keeps them out of the chat list
    isNotJoined: isInNews || membership?.role === 'none' || membership?.role === 'banned' ? true : undefined,
    isInNews,
    isForbidden: membership?.role === 'banned' ? true : undefined,
    isOwner: membership?.role === 'owner' ? true : undefined,
    adminRights: membership && buildMembershipRights(membership),
    currentUserBannedRights: membership?.restrictions && buildApiBannedRights(membership.restrictions),
    defaultBannedRights: restrictions && buildApiBannedRights(restrictions),
  };
}

// What a direct chat has as well, while everything else of it comes from the user
export function buildSharedChatFields(
  { capabilities }: NormalizeContext, { isProtected, autoDeleteSeconds }: ProtocolChat,
) {
  return { isProtected, ttlPeriod: capabilities.messaging.autoDelete ? autoDeleteSeconds : undefined };
}

function buildMembershipRights({ role, rights }: ChatMembership) {
  if (role === 'owner') return buildApiOwnerRights(rights);
  return role === 'admin' ? buildApiAdminRights(rights || []) : undefined;
}

export function buildApiNotifySettings(settings: NotifySettings): ApiPeerNotifySettings {
  return {
    mutedUntil: settings.mutedUntil,
    hasSound: settings.hasSound,
    isSilentPosting: settings.isSilentPosting,
    shouldShowPreviews: settings.hidesPreviews !== undefined ? !settings.hidesPreviews : undefined,
  };
}

// What applies to every chat of a kind: sound and previews are on until the backend says otherwise
export function buildApiDefaultNotifySettings(settings: NotifySettings): ApiPeerNotifySettings {
  return buildApiNotifySettings({ hidesPreviews: false, hasSound: true, ...omitUndefined(settings) });
}

export function buildApiChatFolder(context: NormalizeContext, folderId: number, folder: ChatFolder): ApiChatFolder {
  const kinds = new Set(folder.includeKinds);
  return {
    id: folderId,
    title: buildApiFormattedText(context, folder.title),
    emoticon: folder.emoji,
    contacts: kinds.has('contacts') ? true : undefined,
    nonContacts: kinds.has('nonContacts') ? true : undefined,
    groups: kinds.has('groups') ? true : undefined,
    channels: kinds.has('channels') ? true : undefined,
    bots: kinds.has('bots') ? true : undefined,
    includedChatIds: buildEngineIds(context, folder.includedChats),
    excludedChatIds: buildEngineIds(context, folder.excludedChats),
    pinnedChatIds: folder.pinnedChats && buildEngineIds(context, folder.pinnedChats),
    excludeMuted: folder.excludeKinds?.includes('muted') ? true : undefined,
    excludeRead: folder.excludeKinds?.includes('read') ? true : undefined,
    excludeArchived: folder.excludeKinds?.includes('archived') ? true : undefined,
  };
}

// Everything but the kinds is required, because an edit replaces the whole folder
export function buildFolderEdit({ identity }: NormalizeContext, folder: ApiChatFolder): FolderEdit {
  const toRefs = (ids: string[] = []) => ids.map((id) => identity.toPeerRef(id)).filter(Boolean);
  return {
    title: { text: folder.title.text },
    emoji: folder.emoticon,
    includeKinds: FOLDER_KINDS.filter((kind) => folder[kind]),
    excludeKinds: FOLDER_EXCLUSIONS.filter(([flag]) => folder[flag]).map(([, kind]) => kind),
    includedChats: toRefs(folder.includedChatIds),
    excludedChats: toRefs(folder.excludedChatIds),
    pinnedChats: toRefs(folder.pinnedChatIds),
  };
}

export function buildEngineIds(context: NormalizeContext, refs: PeerRef[] = []) {
  return refs.map((ref) => context.identity.toEngineId(ref));
}

export function buildApiUsernames(handles: Handle[] | undefined): ApiUsername[] | undefined {
  return handles?.map(({
    value, kind, verification, isInactive, isEditable, isCollectible,
  }) => ({
    username: value,
    isActive: !isInactive,
    isEditable,
    isCollectible,
    kind,
    verification,
  }));
}
