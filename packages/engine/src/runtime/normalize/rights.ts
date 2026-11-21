// SPDX-License-Identifier: GPL-3.0-only

import type { AdminRight, ChatMember, MemberPermission } from '@laleo/protocol';

import type { ApiChatAdminRights, ApiChatBannedRights, ApiChatMember } from '../../api/types';
import type { NormalizeContext } from './context';

type BannedFlag = Exclude<keyof ApiChatBannedRights, 'untilDate'>;

// The UI keeps rights as flags, some of which stand for one right of the protocol together
const ADMIN_RIGHT_FLAGS: Record<AdminRight, (keyof ApiChatAdminRights)[]> = {
  changeInfo: ['changeInfo'],
  postMessages: ['postMessages'],
  editMessages: ['editMessages'],
  deleteMessages: ['deleteMessages'],
  restrictMembers: ['banUsers'],
  addMembers: ['inviteUsers'],
  pinMessages: ['pinMessages'],
  manageTopics: ['manageTopics'],
  manageCalls: ['manageCall'],
  manageStories: ['postStories', 'editStories', 'deleteStories'],
  addAdmins: ['addAdmins'],
  stayAnonymous: ['anonymous'],
};

const PERMISSION_FLAGS: Record<MemberPermission, BannedFlag[]> = {
  viewMessages: ['viewMessages'],
  sendMessages: ['sendMessages', 'sendPlain'],
  sendPhotos: ['sendPhotos'],
  sendVideos: ['sendVideos'],
  sendRoundVideos: ['sendRoundvideos'],
  sendAudio: ['sendAudios'],
  sendVoice: ['sendVoices'],
  sendDocuments: ['sendDocs'],
  sendStickers: ['sendStickers', 'sendGifs', 'sendGames', 'sendInline'],
  embedLinks: ['embedLinks'],
  sendPolls: ['sendPolls'],
  react: ['sendReactions'],
  addMembers: ['inviteUsers'],
  pinMessages: ['pinMessages'],
  manageTopics: ['manageTopics'],
  changeInfo: ['changeInfo'],
};

// Anonymity is a choice, so an owner who has made it lists `stayAnonymous` among their rights
const OWNER_RIGHTS = (Object.keys(ADMIN_RIGHT_FLAGS) as AdminRight[]).filter((right) => right !== 'stayAnonymous');

export function buildApiAdminRights(rights: AdminRight[]): ApiChatAdminRights {
  return buildFlags(rights, ADMIN_RIGHT_FLAGS);
}

export function buildApiOwnerRights(rights: AdminRight[] = []): ApiChatAdminRights {
  return buildFlags([...OWNER_RIGHTS, ...rights], ADMIN_RIGHT_FLAGS);
}

export function buildAdminRights(flags: ApiChatAdminRights): AdminRight[] {
  return readFlags(flags, ADMIN_RIGHT_FLAGS);
}

export function buildApiBannedRights(permissions: MemberPermission[]): ApiChatBannedRights {
  return buildFlags(permissions, PERMISSION_FLAGS);
}

export function buildMemberPermissions(flags: ApiChatBannedRights): MemberPermission[] {
  return readFlags(flags, PERMISSION_FLAGS);
}

export function buildApiChatMember(context: NormalizeContext, member: ChatMember): ApiChatMember {
  const {
    user, joinedAt, role, rights, title, restrictions, restrictedUntil,
  } = member;
  return {
    userId: context.identity.toEngineId(user),
    joinedDate: joinedAt,
    isOwner: role === 'owner' ? true : undefined,
    isAdmin: role ? true : undefined,
    adminRights: role && (role === 'owner' ? buildApiOwnerRights(rights) : buildApiAdminRights(rights || [])),
    rank: title,
    bannedRights: restrictions?.length
      ? { ...buildApiBannedRights(restrictions), untilDate: restrictedUntil } : undefined,
  };
}

function buildFlags<K extends string, F extends string>(keys: K[], flagsByKey: Record<K, F[]>) {
  return Object.fromEntries(keys.flatMap((key) => flagsByKey[key]).map((flag) => [flag, true])) as Record<F, true>;
}

function readFlags<K extends string, F extends string>(flags: Partial<Record<F, unknown>>, flagsByKey: Record<K, F[]>) {
  return (Object.keys(flagsByKey) as K[]).filter((key) => flagsByKey[key].some((flag) => flags[flag]));
}
