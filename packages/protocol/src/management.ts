// SPDX-License-Identifier: GPL-3.0-only

import type { ChatFolder, ChatMember, Page, ProtocolChat } from './entities';
import type { MediaRef, PeerRef, UserRef } from './refs';

// What an admin may do. An owner may do everything.
export type AdminRight = 'changeInfo' | 'postMessages' | 'editMessages' | 'deleteMessages' | 'restrictMembers'
  | 'addMembers' | 'pinMessages' | 'manageTopics' | 'manageCalls' | 'manageStories' | 'addAdmins' | 'stayAnonymous';

// What members do, unless the chat or the member is restricted
export type MemberPermission = 'viewMessages' | 'sendMessages' | 'sendPhotos' | 'sendVideos' | 'sendRoundVideos'
  | 'sendAudio' | 'sendVoice' | 'sendDocuments' | 'sendStickers' | 'embedLinks' | 'sendPolls' | 'react' | 'addMembers'
  | 'pinMessages' | 'manageTopics' | 'changeInfo';

export type NewChat = {
  // `channel` with `isBroadcast` makes a broadcast channel; without it, a large group
  kind: 'group' | 'channel';
  isBroadcast?: true;
  title: string;
  about?: string;
  members?: UserRef[];
};

export type ChatSettings = {
  title?: string;
  about?: string;
  // An uploaded picture; an empty string removes the current one
  avatar?: MediaRef;
  // The editable plain handle; an empty string drops it and makes the chat private
  handle?: string;
  // New members do not see older messages
  isHistoryHidden?: boolean;
  // Messages cannot be forwarded or saved
  isProtected?: boolean;
  // Members other than admins do not see who else is in
  areMembersHidden?: boolean;
  // Posts of a channel carry their author's name
  hasSignatures?: boolean;
  // Joining needs an admin's approval
  isApprovalNeeded?: boolean;
  // Seconds between two messages of a member; 0 turns it off
  slowModeSeconds?: number;
  // What nobody but admins may do
  restrictions?: MemberPermission[];
  // Emoji members may react with; `all` lifts the limit, an empty list forbids reactions
  reactions?: 'all' | string[];
};

export type MemberFilter = 'recent' | 'admins' | 'restricted' | 'banned';

export type InviteLink = {
  // The part after `links.webPrefix` and `+`
  hash: string;
  title?: string;
  createdAt: number;
  creator?: UserRef;
  // The chat's main link, which has no limits
  isPrimary?: true;
  isRevoked?: true;
  expiresAt?: number;
  maxUses?: number;
  useCount?: number;
  isApprovalNeeded?: true;
  pendingRequests?: number;
};

export type InviteLinkOptions = {
  title?: string;
  expiresAt?: number;
  maxUses?: number;
  isApprovalNeeded?: boolean;
};

export type JoinRequest = {
  user: UserRef;
  requestedAt: number;
  about?: string;
};

export type InvitePreview = {
  // Set when the current user is already in, or may look inside before joining
  chat?: ProtocolChat;
  title: string;
  about?: string;
  avatar?: MediaRef;
  isBroadcast?: true;
  memberCount?: number;
  members?: UserRef[];
  isApprovalNeeded?: true;
};

type WithPeers<T> = T & Pick<Page<never>, 'users' | 'chats'>;

// Making, joining and running groups and channels. What the current user may do in a chat comes from its
// `ProtocolChat.membership`.
export interface ManagementPort {
  // `missing` lists users whose settings do not let them be added
  create(chat: NewChat): Promise<WithPeers<{ chat: ProtocolChat; missing?: UserRef[] }>>;
  edit(chat: PeerRef, settings: ChatSettings): Promise<void>;
  delete(chat: PeerRef): Promise<void>;
  // `pending` when an admin has to approve first
  join(chat: PeerRef): Promise<'joined' | 'pending'>;
  leave(chat: PeerRef): Promise<void>;
  isHandleAvailable(chat: PeerRef, handle: string): Promise<boolean>;

  members(chat: PeerRef, query: {
    filter: MemberFilter; text?: string; cursor?: string; limit: number;
  }): Promise<Page<ChatMember>>;
  addMembers(chat: PeerRef, users: UserRef[]): Promise<{ missing?: UserRef[] }>;
  removeMember(chat: PeerRef, user: UserRef): Promise<void>;
  // An empty list makes an admin a member again. `title` is a custom title such as "Founder".
  setAdmin(chat: PeerRef, user: UserRef, rights: AdminRight[], title?: string): Promise<void>;
  // Takes permissions from a member, all of them with `viewMessages`, until `until` or for good; an empty list
  // gives them back
  restrict(chat: PeerRef, user: UserRef, permissions: MemberPermission[], until?: number): Promise<void>;
  // With `management.memberTitles`: a custom title for a member who is not an admin, or for the user themselves; an
  // empty one removes it
  setMemberTitle?(chat: PeerRef, user: UserRef, title: string): Promise<void>;
  // Hands the chat to another member
  transfer?(chat: PeerRef, user: UserRef, password: string): Promise<void>;

  // With `management.invites`
  invites?: {
    list(chat: PeerRef, query: { creator?: UserRef; isRevoked?: boolean }): Promise<InviteLink[]>;
    create(chat: PeerRef, options: InviteLinkOptions): Promise<InviteLink>;
    // Replaces the primary link, or changes another one
    edit(chat: PeerRef, hash: string, options: InviteLinkOptions): Promise<InviteLink>;
    // Returns the link that takes its place when it was the primary one
    revoke(chat: PeerRef, hash: string): Promise<{ revoked: InviteLink; replacement?: InviteLink }>;
    delete(chat: PeerRef, hash: string): Promise<void>;
    // Who joined through a link, or waits to
    users(chat: PeerRef, query: {
      hash?: string; isPending?: boolean; cursor?: string; limit: number;
    }): Promise<Page<JoinRequest>>;
    answerRequest(chat: PeerRef, user: UserRef | 'all', isApproved: boolean): Promise<void>;
    preview(hash: string): Promise<WithPeers<InvitePreview> | undefined>;
    accept(hash: string): Promise<WithPeers<{ chat: ProtocolChat }> | 'pending'>;
  };
}

// With `folders.edits`
export type FolderEdit = Omit<ChatFolder, 'id'>;
