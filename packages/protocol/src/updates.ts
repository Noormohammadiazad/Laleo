// SPDX-License-Identifier: GPL-3.0-only

import type { WalletBalance, WalletTransaction } from './assets';
import type { AuthStep, PasskeyRequestOptions } from './auth';
import type { ProfileWidget } from './bots';
import type { WalletAppRequest } from './connections';
import type {
  ChatFolder, ChatListEntry, ChatMember, NotifySettings, Presence, ProtocolCall, ProtocolChat, ProtocolMessage,
  ProtocolStory, ProtocolUser, ReactionSummary, SavedDraft,
} from './entities';
import type { ProtocolErrorInfo } from './errors';
import type { GroupCall, GroupCallParticipant, RtcConnection } from './groupCalls';
import type { WritingStyle } from './language';
import type { Poll } from './polls';
import type { CheckoutStatus, TypingAction } from './ports';
import type {
  MessageRef, PeerRef, UserRef,
} from './refs';
import type { ChatKind } from './settings';
import type { CommentsSummary, Topic } from './threads';
import type { WalletState } from './wallet';

// Everything the backend pushes. An update that references peers the engine may not know carries them in `users`
// and `chats`.
export type ProtocolUpdate =
  | {
    type: 'auth';
    state: 'unauthorized' | 'authorizing' | 'ready' | 'loggedOut';
    step?: AuthStep;
    // Set when the previous input was rejected; `step` then asks for it again
    error?: ProtocolErrorInfo;
    // A passkey sign-in the current screen can offer; see `AuthPort`
    passkey?: PasskeyRequestOptions;
  }
  // A credential the engine stores and hands back as `AdapterContext.session` on the next start
  | { type: 'session'; token?: string }
  | { type: 'connection'; state: 'connecting' | 'syncing' | 'ready' | 'offline' }
  | {
    type: 'message.new';
    message: ProtocolMessage;
    // Present when the message is the result of the engine's `SendRequest` with this id
    clientId?: string;
    users?: ProtocolUser[];
    chats?: ProtocolChat[];
  }
  | { type: 'message.edit'; message: ProtocolMessage }
  | { type: 'message.delete'; refs: MessageRef[] }
  | { type: 'message.pin'; chat: PeerRef; ids: string[]; isPinned: boolean }
  // The history was cleared, by the current user on any device or for everyone
  | { type: 'chat.clear'; chat: PeerRef }
  | { type: 'poll'; poll: Poll }
  | { type: 'comments'; message: MessageRef; comments: CommentsSummary }
  | { type: 'draft'; chat: PeerRef; thread?: string; draft?: SavedDraft }
  // Without a style, messages are no longer rewritten
  | { type: 'chat.writingStyle'; chat: PeerRef; style?: WritingStyle }
  // A message was scheduled or changed
  | { type: 'scheduled.upsert'; message: ProtocolMessage; clientId?: string }
  // Scheduled messages were deleted, or sent and then also arrive as `message.new`
  | { type: 'scheduled.delete'; chat: PeerRef; ids: string[] }
  | { type: 'transcription'; id: string; text: string; isPending?: true }
  | { type: 'chat.upsert'; chat: ProtocolChat }
  // The current user got a new chat: they made, joined or were added to it, or somebody wrote to them
  | { type: 'chat.added'; entry: ChatListEntry; users?: ProtocolUser[]; chats?: ProtocolChat[] }
  // The current user left the chat, was removed from it or deleted it
  | { type: 'chat.removed'; chat: PeerRef }
  | { type: 'chat.pin'; chat: PeerRef; isPinned: boolean }
  | { type: 'chat.archive'; chat: PeerRef; isArchived: boolean }
  | { type: 'chat.notify'; chat: PeerRef; thread?: string; settings: NotifySettings }
  | { type: 'chat.unreadMark'; chat: PeerRef; isMarked: boolean }
  // Somebody joined or changed, or left
  | { type: 'chat.member'; chat: PeerRef; member: ChatMember; users?: ProtocolUser[] }
  | { type: 'chat.memberLeft'; chat: PeerRef; user: UserRef }
  | { type: 'chat.requests'; chat: PeerRef; users: UserRef[]; total: number }
  | { type: 'topic.upsert'; chat: PeerRef; topic: Topic; users?: ProtocolUser[] }
  | { type: 'topic.delete'; chat: PeerRef; id: string }
  // All folders, in order
  | { type: 'folders'; folders: ChatFolder[] }
  | { type: 'notifications'; kind: ChatKind; settings: NotifySettings }
  | { type: 'peer.block'; peer: PeerRef; isBlocked: boolean }
  // History has a gap the adapter cannot fill with updates; the engine reloads the chat's window
  | { type: 'chat.invalidate'; chat: PeerRef }
  // The adapter was away for longer than the backend keeps updates; the engine loads the chat list and the open chats
  // again
  | { type: 'resync' }
  | { type: 'user.upsert'; user: ProtocolUser }
  | { type: 'presence'; user: UserRef; presence: Presence }
  | { type: 'typing'; chat: PeerRef; thread?: string; user: UserRef; action: TypingAction }
  | { type: 'read'; chat: PeerRef; thread?: string; box: 'inbox' | 'outbox'; upTo: string; unreadCount?: number }
  | { type: 'reactions'; message: MessageRef; reactions: ReactionSummary }
  | { type: 'call'; call: ProtocolCall }
  | { type: 'call.signal'; callId: string; payload: string }
  | { type: 'groupCall'; call: GroupCall }
  | {
    type: 'groupCall.participants';
    callId: string;
    // The ones who changed; somebody who left has `isLeft`
    participants: GroupCallParticipant[];
    version: number;
    users?: ProtocolUser[];
  }
  // The server's side of the current user's connection, or of their shared screen
  | { type: 'groupCall.connection'; callId: string; connection: RtcConnection; isScreen?: true }
  // A bot put a page on its profile, changed it or took it away
  | { type: 'profileWidget'; bot: UserRef; widget?: ProfileWidget }
  // A mini app posted its message, so it can close
  | { type: 'app.done'; sessionId: string }
  | { type: 'story.upsert'; peer: PeerRef; story: ProtocolStory }
  | { type: 'credits.balance'; balance: bigint }
  | { type: 'wallet.balance'; balance: WalletBalance }
  // A new transaction, or a change of one's status, such as an invoice getting paid or a token claimed
  | { type: 'wallet.transaction'; transaction: WalletTransaction }
  // The wallet became ready, was replaced or changed how its keys are kept
  | { type: 'wallet.state'; state: WalletState }
  // The pool paid, took or released funds; the engine loads the position again
  | { type: 'wallet.staking' }
  // Items came to the wallet or left it; the engine loads its collectibles again
  | { type: 'wallet.collectibles' }
  // A connected app asks for a payment or a signature; the engine shows the request
  | { type: 'wallet.request'; request: WalletAppRequest }
  // Connections or requests changed elsewhere, such as an answer from another device; the engine loads them again
  | { type: 'wallet.connections' }
  // A checkout settled outside the app, or failed there
  | { type: 'checkout'; checkoutId: string; status: CheckoutStatus };

export type ProtocolUpdateType = ProtocolUpdate['type'];
