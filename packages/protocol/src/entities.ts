// SPDX-License-Identifier: GPL-3.0-only

import type { Article, LinkPreview } from './articles';
import type { Amount } from './assets';
import type {
  BotInfo, BotKeyboard, InlineButton, ProfileWidget, Widget,
} from './bots';
import type { BusinessProfile } from './business';
import type { WritingStyle } from './language';
import type { AdminRight, MemberPermission } from './management';
import type {
  AudioMedia, ProtocolMedia, StickerMedia, VideoMedia,
} from './media';
import type { Poll, TodoList } from './polls';
import type {
  MediaRef, MessageRef, PeerRef, StoryRef, UserRef,
} from './refs';
import type { StoryArea, StoryAudience } from './stories';
import type { FormattedText } from './text';
import type { CommentsSummary } from './threads';
import type { WalletCollectible } from './wallet';

// Times are Unix seconds on the backend's clock throughout the protocol

export type Presence =
  | { state: 'online'; expiresAt: number }
  | { state: 'offline'; lastSeenAt: number }
  | { state: 'recently' | 'lastWeek' | 'lastMonth' | 'hidden' };

// A name a peer is found and linked by, without the `@`. A plain handle is unique within the backend and follows
// `AdapterManifest.handles`. A domain handle, such as `alice@example.org` or `example.org`, belongs to whoever
// controls the domain, which vouches for it with a record it publishes (a DNS record or a `.well-known` file).
export type Handle = {
  value: string;
  kind?: 'domain';
  // The backend's last check of a domain handle's record; absent until it checks
  verification?: {
    status: 'verified' | 'pending' | 'failed';
    method?: 'dns' | 'wellKnown';
    checkedAt?: number;
  };
  // Kept for links and search, but not shown on the profile
  isInactive?: true;
  // The current user may change or drop it
  isEditable?: true;
  // Bought as an item of its own; `PeersPort.collectible` tells how
  isCollectible?: true;
};

// How a collectible handle or phone number was acquired
export type HandlePurchase = {
  price: Amount;
  // The price in a national currency at the time
  fiat?: Amount;
  date: number;
  // A page about the item
  url?: string;
};

// A custom emoji a peer shows next to their name
export type EmojiStatus = { emoji: MediaRef; expiresAt?: number };

export interface ProtocolUser {
  ref: UserRef;
  firstName: string;
  lastName?: string;
  // The first active handle is the primary one
  handles?: Handle[];
  phone?: string;
  isPhoneCollectible?: true;
  isBot?: true;
  // For bots, what other screens need before the profile is loaded
  bot?: {
    canJoinGroups?: true;
    // Set for bots that answer inline queries
    inlinePlaceholder?: string;
    // The profile offers an app
    hasMainApp?: true;
  };
  isVerified?: true;
  isContact?: true;
  // With `contacts.closeFriends`: may see the stories the current user shares with close friends only
  isCloseFriend?: true;
  // With the `tiers` capability: the user's paid plan, if any
  tierId?: string;
  avatar?: MediaRef;
  emojiStatus?: EmojiStatus;
  presence?: Presence;
  // With the `stories` capability: the newest active story
  stories?: { latestId: string; hasUnread?: true };
}

// What the current user is in a group or channel, and may do there
export type ChatMembership = {
  // `none` for a chat the user can see and join; `banned` for one they cannot join again
  role: 'owner' | 'admin' | 'member' | 'none' | 'banned';
  // Of an admin; an owner has all of them
  rights?: AdminRight[];
  // Taken from this member, besides the chat's own `restrictions`
  restrictions?: MemberPermission[];
};

export interface ProtocolChat {
  // A direct chat has the other user's ref and takes its name and avatar from that user
  ref: PeerRef;
  title?: string;
  avatar?: MediaRef;
  handles?: Handle[];
  isVerified?: true;
  memberCount?: number;
  // Only for `channel` peers: members read, admins post
  isBroadcast?: true;
  // Without it, a member with no special rights
  membership?: ChatMembership;
  // What nobody but admins may do
  restrictions?: MemberPermission[];
  // Messages cannot be forwarded or saved
  isProtected?: true;
  // Posts of a channel carry their author's name
  hasSignatures?: true;
  // Joining needs an admin's approval
  isApprovalNeeded?: true;
  // Set when the messages are sorted into topics. `generalId` is the topic new messages go to unless told otherwise;
  // it cannot be deleted. See `TopicsPort`.
  topics?: { generalId?: string };
  // With `messaging.autoDelete`: new messages disappear this many seconds after they were sent
  autoDeleteSeconds?: number;
  // A group call is running
  hasCall?: true;
  // With `feed.feedOnly`: the user follows the channel, and it stays out of the chat list
  isFeedOnly?: true;
  emojiStatus?: EmojiStatus;
}

export type ReadState = {
  unreadCount: number;
  // Without it, a chat with nothing unread counts as read up to its last message
  lastReadInboxId?: string;
  lastReadOutboxId?: string;
  unreadMentionIds?: string[];
  // The current user's messages with reactions they have not seen
  unreadReactionIds?: string[];
  // The user marked the chat as unread by hand
  hasUnreadMark?: true;
};

export type NotifySettings = {
  mutedUntil?: number;
  hasSound?: boolean;
  // Notifications say that a message arrived, but not what it says
  hidesPreviews?: boolean;
  isSilentPosting?: boolean;
};

export type ProtocolReaction = { emoji: string } | { customEmoji: MediaRef };

export type ReactionSummary = {
  // Whether the current user may see who reacted
  isListVisible?: true;
  // `chosenOrder` is set on the reactions the current user chose, in the order chosen
  results: { reaction: ProtocolReaction; count: number; chosenOrder?: number }[];
};

export type Reactor = { peer: PeerRef; reaction: ProtocolReaction; reactedAt: number };

// Where a forwarded message comes from
export type ForwardOrigin = {
  date: number;
  // Absent when the author hides their account; `senderName` is then all there is
  sender?: PeerRef;
  senderName?: string;
  // The original, when the current user can open it
  message?: MessageRef;
  authorTitle?: string;
};

// Something that happened in a chat, shown as a service message. `sender` is who did it.
export type ChatEvent =
  | { type: 'chatCreated'; title: string }
  | { type: 'titleChanged'; title: string }
  | { type: 'avatarChanged' | 'avatarRemoved' }
  | { type: 'membersAdded'; users: UserRef[] }
  | { type: 'memberRemoved'; user: UserRef }
  | { type: 'joinedByLink' | 'joinedByRequest' }
  // `replyTo` names the message
  | { type: 'messagePinned' }
  // In a direct chat, `sender` forbade forwarding and saving, or allowed it again
  | { type: 'protectionChanged'; isProtected: boolean }
  // New messages of the chat are deleted after `seconds`, 0 for never
  | { type: 'autoDeleteChanged'; seconds: number }
  | { type: 'topicCreated'; title: string; iconColor?: number; icon?: MediaRef }
  | { type: 'topicEdited'; title?: string; isClosed?: boolean; isHidden?: boolean }
  | { type: 'call'; isVideo?: true; isMissed?: true; durationSeconds?: number }
  | { type: 'groupCallStarted' }
  | { type: 'groupCallEnded'; durationSeconds: number }
  | { type: 'contactJoined' }
  // Anything else, in the backend's own words
  | { type: 'notice'; text: string };

export interface ProtocolMessage {
  ref: MessageRef;
  date: number;
  // A channel post's sender is the channel itself
  sender?: PeerRef;
  isOutgoing?: true;
  text?: FormattedText;
  media?: ProtocolMedia;
  // The native id of the message this one replies to, in the same chat
  replyTo?: string;
  // The part of that message it answers
  replyQuote?: FormattedText;
  replyToStory?: StoryRef;
  // The topic it belongs to in a chat with topics; elsewhere, the message whose thread it is in
  thread?: string;
  // Under a post people can comment on
  comments?: CommentsSummary;
  forward?: ForwardOrigin;
  // An inline result of this bot
  viaBot?: UserRef;
  // Who wrote a post, for channels with signatures
  authorTitle?: string;
  // Messages that share an album id render as one album
  albumId?: string;
  editedAt?: number;
  isPinned?: true;
  isMentioned?: true;
  hasUnreadMention?: true;
  reactions?: ReactionSummary;
  viewCount?: number;
  shareCount?: number;
  // The sender forbade forwarding and saving
  isForwardingRestricted?: true;
  isSilent?: true;
  // Disappears this many seconds after `date`
  autoDeleteSeconds?: number;
  // Of a scheduled message: seconds between its repetitions. Its `date` is when it is sent.
  repeatSeconds?: number;

  // With the capabilities of the same families
  poll?: Poll;
  todo?: TodoList;
  linkPreview?: LinkPreview;
  // The language of a text long enough for a summary; without it, none is offered
  summaryLanguage?: string;
  // The message is a document of its own instead of `text`
  article?: Article;
  widget?: Widget;
  // Rows of buttons under the message
  buttons?: InlineButton[][];
  // Buttons in place of the current user's keyboard
  keyboard?: BotKeyboard;
  // The message only tells what happened
  event?: ChatEvent;
  // A payment from the sender to the chat's other party, shown as a service message; `transactionId` names it in the
  // current user's wallet history
  payment?: {
    amount: Amount;
    transactionId?: string;
    // The other party's address, invoice or token
    target?: string;
    memo?: string;
    // Only the two parties can read the memo, in the wallet
    isMemoPrivate?: true;
  };
  // A request of a connected app, drawn as a card that opens it in the wallet
  walletRequest?: {
    // The `WalletAppRequest.id`
    id: string;
    appName?: string;
    // Unix seconds
    expiresAt: number;
    status?: 'approved' | 'declined';
  };
}

// Text the user left in a composer, on this device or another one
export type SavedDraft = {
  text: FormattedText;
  replyTo?: string;
  date: number;
};

export type ChatListEntry = {
  chat: PeerRef;
  lastMessage?: ProtocolMessage;
  read: ReadState;
  notify?: NotifySettings;
  // With `messaging.drafts`
  draft?: SavedDraft;
  // With `assistant.chatStyles`
  writingStyle?: WritingStyle;
  isArchived?: true;
};

export type ChatMember = {
  user: UserRef;
  joinedAt?: number;
  role?: 'owner' | 'admin';
  // Of an admin
  rights?: AdminRight[];
  title?: string;
  // Taken from the member until `restrictedUntil`, or for good
  restrictions?: MemberPermission[];
  restrictedUntil?: number;
};

export type ChatFull = {
  about?: string;
  members?: ChatMember[];
  giftCount?: number;
  // With `stories.kept`
  hasKeptStories?: true;
  // The hash of the primary invite link, for those who may share it
  inviteHash?: string;
  pendingRequests?: number;
  // The group that holds the comments of a channel, or the channel a group holds comments for
  linkedChat?: PeerRef;
  isHistoryHidden?: true;
  areMembersHidden?: true;
  canViewStatistics?: true;
  slowModeSeconds?: number;
  // Emoji members may react with; without it, any
  reactions?: string[];
  // With `hasCall`
  callId?: string;
  // With `messaging.sendAs`: who the current user's messages come from here, when it is not themselves
  sender?: PeerRef;
  // With `translation.chatSwitch`: the user does not want translations offered here
  isTranslationOff?: true;
};

// `month` runs from 1 to 12. The year is left out by people who keep their age to themselves.
export type Birthday = { day: number; month: number; year?: number };

export type UserFull = {
  user: ProtocolUser;
  about?: string;
  commonChatCount?: number;
  // How many gifts the profile shows
  giftCount?: number;
  // With `stories.kept`: the profile has stories to show
  hasKeptStories?: true;
  isBlocked?: true;
  bot?: BotInfo;
  widget?: ProfileWidget;
  business?: BusinessProfile;
  // With the parts of `profile`. The channel must be in `chats`; `track` is the first one of their music.
  birthday?: Birthday;
  channel?: PeerRef;
  track?: AudioMedia;
  // With `contacts.notes`: only the current user sees it
  note?: FormattedText;
  // With `messaging.noForwards`: who keeps the messages of this chat from being forwarded
  protectedBy?: ('self' | 'other')[];
  // With `translation.chatSwitch`: the user does not want translations offered here
  isTranslationOff?: true;
  giftAcceptance?: GiftAcceptance;
};

export type ChatFolder = {
  id: string;
  title: FormattedText;
  emoji?: string;
  // Chat kinds the folder includes as a whole
  includeKinds?: ('contacts' | 'nonContacts' | 'groups' | 'channels' | 'bots')[];
  includedChats?: PeerRef[];
  excludedChats?: PeerRef[];
  // Leaves out chats the folder would include otherwise
  excludeKinds?: ('muted' | 'read' | 'archived')[];
  // On top of the folder, in this order
  pinnedChats?: PeerRef[];
};

export type ProtocolSession = {
  id: string;
  isCurrent?: true;
  device: string;
  platform: string;
  systemVersion: string;
  appName: string;
  appVersion: string;
  createdAt: number;
  activeAt: number;
  ip?: string;
  country?: string;
  region?: string;
} & SessionOptions;

// What a device accepts; both are on unless they are `false`. With `sessions.options` the user can change them.
// Which gifts somebody takes, and whether a button for gifts shows in the chat with them
export type GiftAcceptance = {
  hasChatButton?: true;
  refused?: ('unlimited' | 'limited' | 'unique' | 'tier')[];
};

export type SessionOptions = { acceptsCalls?: boolean; acceptsEncryptedChats?: boolean };

export type ProtocolStickerSet = {
  id: string;
  title: string;
  shortName: string;
  count: number;
  installedAt?: number;
  // Holds custom emoji
  isEmoji?: true;
};

export type ProtocolStory = {
  id: string;
  date: number;
  expiresAt: number;
  media: ProtocolMedia;
  caption?: FormattedText;
  isOutgoing?: true;
  isPublic?: true;
  // The current user's own reaction
  reaction?: ProtocolReaction;
  areas?: StoryArea[];
  music?: ProtocolMedia;
  // The story this one repeats
  origin?: StoryRef;
  isEdited?: true;
  // Stays on the profile after it expires
  isKept?: true;
  // Can be neither forwarded nor saved
  isProtected?: true;
  // Only on stories the current user may edit
  audience?: StoryAudience;
  // Only on the current user's own stories
  views?: { count: number; reactionCount: number; recentViewers: UserRef[] };
};

export type PeerStories = {
  peer: PeerRef;
  // Oldest first
  stories: ProtocolStory[];
  lastReadId?: string;
};

export type StoryViewer = {
  user: UserRef;
  viewedAt: number;
  reaction?: ProtocolReaction;
};

export type ProtocolCall = {
  id: string;
  // The other party
  peer: UserRef;
  // Whether the current user started the call
  isOutgoing: boolean;
  // `ringing`: outgoing, waiting for the other side; `incoming`: waiting for the current user to answer
  state: 'ringing' | 'incoming' | 'accepted' | 'active' | 'ended';
  isVideo?: true;
  startedAt: number;
  endReason?: 'hangup' | 'busy' | 'missed' | 'disconnect';
  // Relays and STUN servers for the engine's WebRTC connection, set by the time the call is `active`
  iceServers?: IceServer[];
  // Whether the parties may connect directly; otherwise media goes through the TURN relays only
  isPeerToPeerAllowed?: true;
  // Emoji both parties compare to confirm the call's encryption, when the backend provides it
  verificationEmojis?: string;
};

export type IceServer = {
  urls: string[];
  username?: string;
  credential?: string;
};

// Prices are `Amount`s in any asset the backend sells in: a national currency, a coin, a token or its credits.
// The checkout of `PaymentsPort` settles them.

export type TierPlan = {
  id: string;
  periodMonths: number;
  price: Amount;
};

export type CreditTopUpOption = {
  id: string;
  // In minor units of the asset of the `credits` capability
  credits: bigint;
  price: Amount;
  // Shown only when the user expands the list
  isExtended?: true;
};

export type CreditTransaction = {
  id: string;
  // In minor units of the credits asset: positive for income, negative for spending
  amount: bigint;
  date: number;
  peer?: PeerRef;
  title?: string;
};

export type Gift = {
  id: string;
  sticker: StickerMedia;
  price: Amount;
  title?: string;
  // For a limited gift: how many were issued, and how many are left to buy
  supply?: { total: number; remaining: number };
};

export type ReceivedGift = {
  id: string;
  gift: Gift;
  // Set for a unique item, which the engine draws instead of `gift`. With the `fromGifts` part of the wallet's
  // `collectibles` the receiver can move it to their wallet.
  item?: WalletCollectible;
  date: number;
  // Absent when the sender stayed anonymous
  sender?: PeerRef;
  message?: FormattedText;
  // The receiver hides it from their profile
  isHidden?: true;
};

export type SavedGif = VideoMedia & { isGif: true };

// A slice of a larger list, together with every user and chat its items reference, so the engine never shows an
// item whose peers it does not know
export type Page<T> = {
  items: T[];
  users?: ProtocolUser[];
  chats?: ProtocolChat[];
  // Pass back as `cursor` for the next slice; absent on the last one
  next?: string;
  total?: number;
};

export type ChatListPage = Page<ChatListEntry> & {
  // Only on the first page: the pinned chats of the list, in order. They are left out of `items`.
  pinned?: ChatListEntry[];
};
