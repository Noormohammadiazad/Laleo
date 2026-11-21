// SPDX-License-Identifier: GPL-3.0-only

import type {
  ChatMember, ChatSettings, InviteLink, InviteLinkOptions, JoinRequest, ManagementPort, PeerRef, ProtocolUser, UserRef,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';
import type { ChatRecord } from '../world';

import {
  addEvent, emitChatAdded, findRecordOf, getMembers, updateChat,
} from '../chatState';
import { isDefined } from '../collect';
import {
  buildUserRef, emit, getNow, getWorld, requireChat,
} from '../state';
import {
  getPeerKey, SELF_ID, SELF_REF,
} from '../world';
import { isRightPassword } from './settings';

const NEW_CHAT_ID_BASE = 9000;
const INVITE_JOIN_STEP_SECONDS = 7200;

export function createManagementPort(state: MemoryState): ManagementPort {
  let lastChatId = NEW_CHAT_ID_BASE;
  let lastInviteId = 0;

  function getUsers(refs: UserRef[]): ProtocolUser[] {
    const { users } = getWorld(state);
    return refs.map(({ id }) => users.get(id)).filter(isDefined);
  }

  function saveMember(record: ChatRecord, member: ChatMember) {
    const members = getMembers(state, record).filter(({ user }) => user.id !== member.user.id);
    record.members = [...members, member];
    record.memberIds = record.members.map(({ user }) => user.id);
    emit(state, {
      type: 'chat.member', chat: record.chat.ref, member, users: getUsers([member.user]),
    });
  }

  function addMember(record: ChatRecord, user: UserRef) {
    if (getMembers(state, record).some((member) => member.user.id === user.id)) return;
    saveMember(record, { user, joinedAt: getNow() });
    updateChat(state, record, { memberCount: (record.chat.memberCount ?? 0) + 1 });
  }

  function dropMember(record: ChatRecord, user: UserRef) {
    record.members = getMembers(state, record).filter((member) => member.user.id !== user.id);
    record.memberIds = record.members.map((member) => member.user.id);
    emit(state, { type: 'chat.memberLeft', chat: record.chat.ref, user });
    updateChat(state, record, { memberCount: Math.max((record.chat.memberCount ?? 1) - 1, 0) });
  }

  function editMember(record: ChatRecord, user: UserRef, change: Partial<ChatMember>) {
    const member = getMembers(state, record).find((item) => item.user.id === user.id) ?? { user };
    saveMember(record, { ...member, ...change });
  }

  function dropChat(chat: PeerRef) {
    getWorld(state).chats.delete(getPeerKey(chat));
    emit(state, { type: 'chat.removed', chat });
  }

  function joinChat(record: ChatRecord) {
    record.isUnlisted = undefined;
    record.memberIds = [...record.memberIds ?? [], SELF_ID];
    record.members = undefined;
    record.chat = {
      ...record.chat,
      memberCount: (record.chat.memberCount ?? 0) + 1,
      membership: { role: 'member' },
    };
    emitChatAdded(state, record);
    if (!record.chat.isBroadcast) addEvent(state, record, { type: 'joinedByLink' });
  }

  function requestToJoin(record: ChatRecord) {
    record.hasOwnRequest = true;
    return 'pending' as const;
  }

  function requireInvite(chat: PeerRef, hash: string) {
    const record = requireChat(state, chat);
    const invite = record.invites?.find((item) => item.hash === hash);
    if (!invite) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown invite ${hash}` });
    return { record, invite };
  }

  function createInvite(options: InviteLinkOptions): InviteLink {
    return {
      ...options,
      hash: `invite-${++lastInviteId}`,
      creator: SELF_REF,
      createdAt: getNow(),
      useCount: 0,
      isApprovalNeeded: options.isApprovalNeeded || undefined,
    };
  }

  function saveInvite(record: ChatRecord, invite: InviteLink, formerHash = invite.hash) {
    record.invites = [...(record.invites ?? []).filter(({ hash }) => hash !== formerHash), invite];
    return invite;
  }

  function emitRequests(record: ChatRecord) {
    const requests = record.requests ?? [];
    emit(state, {
      type: 'chat.requests', chat: record.chat.ref, users: requests.map(({ user }) => user), total: requests.length,
    });
  }

  return {
    create({
      kind, isBroadcast, title, about, members = [],
    }) {
      const ref: PeerRef = { kind, id: String(++lastChatId) };
      const record: ChatRecord = {
        chat: {
          ref, title, isBroadcast, memberCount: members.length + 1, membership: { role: 'owner' },
        },
        buildMessages: () => [],
        about,
        memberIds: [SELF_ID, ...members.map(({ id }) => id)],
        invites: [{
          hash: `invite-${++lastInviteId}`, isPrimary: true, creator: SELF_REF, createdAt: getNow(), useCount: 0,
        }],
      };
      getWorld(state).chats.set(getPeerKey(ref), record);
      emitChatAdded(state, record);
      addEvent(state, record, { type: 'chatCreated', title });

      return Promise.resolve({ chat: record.chat, users: getUsers(members) });
    },

    edit(chat, settings) {
      const record = requireChat(state, chat);
      const { title, avatar, about } = settings;
      const isRenamed = title !== undefined && title !== record.chat.title;
      record.about = about ?? record.about;
      record.details = { ...record.details, ...pickDetails(settings) };
      updateChat(state, record, pickChatFields(record, settings));

      if (record.chat.isBroadcast) return Promise.resolve();

      if (isRenamed) addEvent(state, record, { type: 'titleChanged', title });
      if (avatar !== undefined) addEvent(state, record, { type: avatar ? 'avatarChanged' : 'avatarRemoved' });
      return Promise.resolve();
    },

    delete(chat) {
      requireChat(state, chat);
      dropChat(chat);
      return Promise.resolve();
    },

    join(chat) {
      const record = requireChat(state, chat);
      if (record.chat.isApprovalNeeded) return Promise.resolve(requestToJoin(record));

      joinChat(record);
      return Promise.resolve('joined');
    },

    leave(chat) {
      const record = requireChat(state, chat);
      if (!record.chat.handles?.length) {
        dropChat(chat);
        return Promise.resolve();
      }

      // A public chat stays findable
      record.isUnlisted = true;
      record.memberIds = record.memberIds?.filter((id) => id !== SELF_ID);
      record.members = undefined;
      record.chat = { ...record.chat, membership: { role: 'none' } };
      emit(state, { type: 'chat.removed', chat });
      return Promise.resolve();
    },

    isHandleAvailable: (chat, handle) => Promise.resolve(isHandleFree(state, handle, chat)),

    members(chat, {
      filter, text, cursor, limit,
    }) {
      const record = requireChat(state, chat);
      const { users } = getWorld(state);
      const members = getMembers(state, record).filter((member) => {
        const isBanned = member.restrictions?.includes('viewMessages');
        const user = users.get(member.user.id);
        const name = `${user?.firstName} ${user?.lastName ?? ''}`.toLocaleLowerCase();
        if (text && !name.includes(text.toLocaleLowerCase())) return false;
        switch (filter) {
          case 'recent': return !isBanned;
          case 'admins': return Boolean(member.role);
          case 'restricted': return Boolean(member.restrictions?.length) && !isBanned;
          case 'banned': return isBanned;
        }
      });
      const start = Number(cursor ?? 0);
      const items = members.slice(start, start + limit);
      return Promise.resolve({
        items,
        users: getUsers(items.map(({ user }) => user)),
        next: start + limit < members.length ? String(start + limit) : undefined,
        total: members.length,
      });
    },

    addMembers(chat, users) {
      const record = requireChat(state, chat);
      users.forEach((user) => addMember(record, user));
      if (!record.chat.isBroadcast) addEvent(state, record, { type: 'membersAdded', users });
      return Promise.resolve({});
    },

    removeMember(chat, user) {
      const record = requireChat(state, chat);
      dropMember(record, user);
      if (!record.chat.isBroadcast) addEvent(state, record, { type: 'memberRemoved', user });
      return Promise.resolve();
    },

    setAdmin(chat, user, rights, title) {
      editMember(requireChat(state, chat), user, {
        role: rights.length ? 'admin' : undefined, rights: rights.length ? rights : undefined, title,
      });
      return Promise.resolve();
    },

    setMemberTitle(chat, user, title) {
      editMember(requireChat(state, chat), user, { title: title || undefined });
      return Promise.resolve();
    },

    restrict(chat, user, permissions, until) {
      editMember(requireChat(state, chat), user, {
        role: undefined, rights: undefined, restrictions: permissions, restrictedUntil: until,
      });
      return Promise.resolve();
    },

    transfer(chat, user, password) {
      if (!isRightPassword(state, password)) {
        return Promise.reject(new ProtocolError({ code: 'INVALID', message: 'Wrong password', field: 'password' }));
      }

      const record = requireChat(state, chat);
      editMember(record, SELF_REF, { role: undefined });
      editMember(record, user, { role: 'owner' });
      updateChat(state, record, { membership: { role: 'member' } });
      return Promise.resolve();
    },

    invites: {
      list(chat, { creator, isRevoked }) {
        return Promise.resolve((requireChat(state, chat).invites ?? []).filter((invite) => (
          Boolean(invite.isRevoked) === Boolean(isRevoked) && (!creator || invite.creator?.id === creator.id)
        )));
      },

      create: (chat, options) => Promise.resolve(saveInvite(requireChat(state, chat), createInvite(options))),

      edit(chat, hash, options) {
        const { record, invite } = requireInvite(chat, hash);
        const { hash: newHash, ...created } = createInvite(options);
        return Promise.resolve(saveInvite(record, invite.isPrimary
          ? { ...created, hash: newHash, isPrimary: true }
          : { ...invite, ...options, isApprovalNeeded: options.isApprovalNeeded || undefined }, hash));
      },

      revoke(chat, hash) {
        const { record, invite } = requireInvite(chat, hash);
        const revoked = saveInvite(record, { ...invite, isRevoked: true, isPrimary: undefined });
        const replacement = invite.isPrimary
          ? saveInvite(record, { ...createInvite({}), isPrimary: true }) : undefined;
        return Promise.resolve({ revoked, replacement });
      },

      delete(chat, hash) {
        const { record } = requireInvite(chat, hash);
        record.invites = record.invites!.filter((invite) => invite.hash !== hash);
        return Promise.resolve();
      },

      users(chat, { hash, isPending, limit }) {
        const record = requireChat(state, chat);
        const invite = record.invites?.find((item) => item.hash === hash);
        const items: JoinRequest[] = isPending ? record.requests ?? [] : (record.memberIds ?? [])
          .filter((id) => id !== SELF_ID).slice(0, invite?.useCount ?? 0)
          .map((id, index) => ({
            user: buildUserRef(id), requestedAt: getWorld(state).epoch - (index + 1) * INVITE_JOIN_STEP_SECONDS,
          }));
        const page = items.slice(0, limit);
        return Promise.resolve({ items: page, users: getUsers(page.map(({ user }) => user)), total: items.length });
      },

      answerRequest(chat, user, isApproved) {
        const record = requireChat(state, chat);
        const answered = (record.requests ?? []).filter((request) => user === 'all' || request.user.id === user.id);
        record.requests = record.requests?.filter((request) => !answered.includes(request));
        if (isApproved) {
          answered.forEach((request) => {
            addMember(record, request.user);
            addEvent(state, record, { type: 'joinedByRequest' }, { sender: request.user });
          });
        }
        emitRequests(record);
        return Promise.resolve();
      },

      preview(hash) {
        const record = findByInvite(state, hash);
        if (!record) return Promise.resolve(undefined);

        const {
          title, avatar, isBroadcast, memberCount, isApprovalNeeded,
        } = record.chat;
        const members = (record.memberIds ?? []).map(buildUserRef);
        return Promise.resolve({
          chat: record.isUnlisted ? undefined : record.chat,
          title: title!,
          about: record.about,
          avatar,
          isBroadcast,
          memberCount,
          members,
          isApprovalNeeded,
          users: getUsers(members),
        });
      },

      accept(hash) {
        const record = findByInvite(state, hash);
        if (!record) return Promise.reject(new ProtocolError({ code: 'EXPIRED', message: 'The invite is gone' }));
        if (record.chat.isApprovalNeeded) return Promise.resolve(requestToJoin(record));

        if (record.isUnlisted) joinChat(record);
        return Promise.resolve({ chat: record.chat, chats: [record.chat] });
      },
    },
  };
}

export function isHandleFree(state: MemoryState, handle: string, owner?: PeerRef) {
  const { users, chats } = getWorld(state);
  const value = handle.toLowerCase();
  const peers = [...users.values(), ...[...chats.values()].map(({ chat }) => chat)];
  return !peers.some(({ ref, handles }) => (
    (!owner || getPeerKey(ref) !== getPeerKey(owner)) && handles?.some((item) => item.value.toLowerCase() === value)
  ));
}

function findByInvite(state: MemoryState, hash: string) {
  return findRecordOf(state, ({ invites }) => Boolean(invites?.some((item) => item.hash === hash && !item.isRevoked)));
}

function pickChatFields({ chat }: ChatRecord, settings: ChatSettings) {
  const {
    title, avatar, handle, isProtected, hasSignatures, isApprovalNeeded, restrictions,
  } = settings;
  const otherHandles = chat.handles?.filter(({ isEditable }) => !isEditable) ?? [];
  return {
    title: title ?? chat.title,
    avatar: avatar === undefined ? chat.avatar : avatar || undefined,
    handles: handle === undefined ? chat.handles
      : handle ? [{ value: handle, isEditable: true as const }, ...otherHandles] : otherHandles,
    isProtected: (isProtected ?? chat.isProtected) || undefined,
    hasSignatures: (hasSignatures ?? chat.hasSignatures) || undefined,
    isApprovalNeeded: (isApprovalNeeded ?? chat.isApprovalNeeded) || undefined,
    restrictions: restrictions ?? chat.restrictions,
  };
}

function pickDetails({
  isHistoryHidden, areMembersHidden, slowModeSeconds, reactions,
}: ChatSettings) {
  return Object.fromEntries(Object.entries({
    isHistoryHidden, areMembersHidden, slowModeSeconds, reactions: reactions === 'all' ? undefined : reactions,
  }).filter(([key, value]) => value !== undefined || (key === 'reactions' && reactions === 'all')));
}
