// SPDX-License-Identifier: GPL-3.0-only

import type { Article, LinkPreview } from './articles';
import type { Amount, PaymentRequest } from './assets';
import type {
  ChatFolder, ChatFull, ChatListPage, CreditTopUpOption, CreditTransaction, EmojiStatus, Gift, GiftAcceptance,
  HandlePurchase, NotifySettings, Page, PeerStories, ProtocolCall, ProtocolChat, ProtocolMessage, ProtocolReaction,
  ProtocolSession, ProtocolStickerSet, ProtocolUser, Reactor, ReceivedGift, SavedDraft, SavedGif, SessionOptions,
  StoryViewer, TierPlan, UserFull,
} from './entities';
import type { FolderEdit } from './management';
import type { DeletionScope } from './manifest';
import type { DocumentMedia, ProtocolMedia, StickerMedia } from './media';
import type { NewPoll, TodoList } from './polls';
import type {
  MediaRef, MessageRef, PeerRef, StoryRef, UserRef,
} from './refs';
import type { Switch } from './settings';
import type { KeptStoriesPort, StoryPostingPort } from './stories';
import type { FormattedText } from './text';

// Every call that can take long accepts a `signal`; the engine aborts it when the UI no longer needs the result

type WithPeers<T> = T & {
  users?: ProtocolUser[];
  chats?: ProtocolChat[];
};

export interface AccountPort {
  self(): Promise<{ user: ProtocolUser; about?: string }>;
  // With the `sessions` capability
  sessions?(): Promise<{ sessions: ProtocolSession[]; lifetimeDays?: number }>;
  // With `sessions.termination`: sign one device out, or all but this one
  endSession?(id: string): Promise<void>;
  endOtherSessions?(): Promise<void>;
  // With `sessions.lifetime`: devices unused for this many days are signed out
  setSessionLifetime?(days: number): Promise<void>;
  // With `sessions.options`: only the given options change
  setSessionOptions?(id: string, options: SessionOptions): Promise<void>;
  // With the `webSessions` capability
  webSessions?: {
    list(): Promise<WithPeers<{ sessions: WebSession[] }>>;
    // Without an id, all of them
    end(id?: string): Promise<void>;
  };
  // With the `accountDeletion` capability: after how many days without use the account is deleted
  deletion?: { days(): Promise<number>; setDays(days: number): Promise<void> };
  setOnline?(isOnline: boolean): Promise<void>;
  // With the `emojiStatus` capability
  setEmojiStatus?(status: EmojiStatus | undefined): Promise<void>;
  // With the `accountPassword` capability: the password asked for besides the sign-in code
  password?: PasswordPort;
}

export interface PasswordPort {
  info(): Promise<{ hasPassword: boolean; hint?: string }>;
  // Rejects with `INVALID` when it is wrong, like the methods below
  check(password: string): Promise<void>;
  set(query: { current?: string; next: string; hint?: string }): Promise<void>;
  remove(current: string): Promise<void>;
  // With `accountPassword.recoveryEmail`: where a forgotten password can be reset. The address counts once the user
  // confirms the code sent to it; `codeLength` is how many characters that has.
  recoveryEmail?: {
    request(current: string, email: string): Promise<{ codeLength: number }>;
    // Rejects with `INVALID` when the code is wrong
    confirm(code: string): Promise<void>;
  };
}

// A site or an app the user signed in to with their account
export type WebSession = {
  id: string;
  // The bot that stands for the site
  bot?: UserRef;
  domain: string;
  browser: string;
  platform: string;
  createdAt: number;
  activeAt: number;
  ip?: string;
  region?: string;
};

export interface PeersPort {
  users(refs: UserRef[]): Promise<ProtocolUser[]>;
  // The peer a plain or domain handle names, matched ignoring case; a domain handle resolves only while its domain
  // vouches for it
  resolve(handle: string): Promise<WithPeers<{ peer: PeerRef }> | undefined>;
  full(ref: UserRef): Promise<WithPeers<UserFull> | undefined>;
  // For handles and phone numbers marked as collectible
  collectible?(item: { handle: string } | { phone: string }): Promise<HandlePurchase | undefined>;
  commonChats?(ref: UserRef): Promise<PeerRef[]>;
  // The peers the user talks to most, best first
  top?(): Promise<PeerRef[]>;
  // With the `recommendations` capability: channels like this one, or bots like this one; without a peer, channels
  // the user may like. `total` counts the ones a higher tier shows too.
  similar?(ref?: PeerRef): Promise<WithPeers<{ peers: PeerRef[]; total?: number }>>;
}

export interface ChatsPort {
  list(query: { isArchived?: boolean; cursor?: string; limit: number; signal?: AbortSignal }): Promise<ChatListPage>;
  full(ref: PeerRef): Promise<WithPeers<ChatFull> | undefined>;
  // One chat with its place in the list, for chats opened before the list reaches them
  entry?(ref: PeerRef): Promise<ChatListPage | undefined>;

  // With the parts of the `chatList` capability: `pins`, `archive`, `mutes` and `unreadMarks`
  setPinned?(ref: PeerRef, isPinned: boolean): Promise<void>;
  setArchived?(ref: PeerRef, isArchived: boolean): Promise<void>;
  // Only the given settings change; `mutedUntil: 0` unmutes
  setNotify?(ref: PeerRef, settings: NotifySettings): Promise<void>;
  setUnreadMark?(ref: PeerRef, isMarked: boolean): Promise<void>;
  // With `messaging.noForwards`: for the current user's side of a direct chat. The chat then has `isProtected`, and
  // a `protectionChanged` event tells both sides.
  setProtected?(ref: UserRef, isProtected: boolean): Promise<void>;
}

// History is read in windows next to an anchor; the engine combines two windows to show a message in context.
// Pages list messages newest first.
// - `older`: the `limit` messages just before the anchor, or the newest ones when there is no anchor
// - `newer`: the `limit` messages just after the anchor
// `isAnchorIncluded` counts the anchor itself as part of the window.
export type HistoryQuery = {
  chat: PeerRef;
  // Only the messages of this topic or comment thread
  thread?: string;
  anchor?: string;
  direction: 'older' | 'newer';
  isAnchorIncluded?: true;
  limit: number;
  signal?: AbortSignal;
};

export type Draft = {
  // Absent when there is nothing to say, as for media without a caption
  text?: FormattedText;
  // An uploaded file (`MediaPort.upload`) described as media, or existing media such as a sticker
  media?: ProtocolMedia;
  poll?: NewPoll;
  todo?: TodoList;
  // A formatted document instead of `text`
  article?: Article;
  // Do not show a preview of a link in the text
  hasNoLinkPreview?: true;
};

export type SendRequest = {
  chat: PeerRef;
  // Chosen by the engine for each send; the adapter echoes it on the `message.new` update for the sent message
  clientId: string;
  draft: Draft;
  thread?: string;
  // With `messaging.sendAs`: one of `MessagesPort.senders`
  sendAs?: PeerRef;
  replyTo?: string;
  // The part of that message it answers
  replyQuote?: FormattedText;
  // With the `stories` capability: a reply to a story, sent to its owner
  replyToStory?: StoryRef;
  // Messages of one album share an id
  albumId?: string;
  isSilent?: true;
  // With `messaging.scheduled`: when to send it, and then again after every `repeatSeconds`
  sendAt?: number;
  repeatSeconds?: number;
  signal?: AbortSignal;
};

export type ForwardRequest = {
  from: PeerRef;
  ids: string[];
  to: PeerRef;
  thread?: string;
  // One for each of `ids`
  clientIds: string[];
  // Sends copies that do not say where they come from
  isAnonymous?: true;
  // Leaves out the texts under media
  hasNoCaptions?: true;
  isSilent?: true;
  sendAt?: number;
  sendAs?: PeerRef;
};

export interface MessagesPort {
  history(query: HistoryQuery): Promise<Page<ProtocolMessage>>;
  byIds(chat: PeerRef, ids: string[]): Promise<Page<ProtocolMessage>>;
  send(request: SendRequest): Promise<ProtocolMessage>;
  // Marks everything up to and including `upTo` as read; without `upTo`, the whole chat or thread
  markRead(chat: PeerRef, upTo?: string, thread?: string): Promise<void>;
  // Marks mentions and reactions as seen
  markSeen?(chat: PeerRef, what: 'mentions' | 'reactions', thread?: string): Promise<void>;

  // The rest belongs to the parts of the `messaging` capability, and each is present exactly when its part is.
  // Changes also arrive as updates, for the current user's own actions too.

  // `pins`
  pinned?(chat: PeerRef, thread?: string): Promise<Page<ProtocolMessage>>;
  setPinned?(message: MessageRef, isPinned: boolean, options: { isSilent?: boolean }): Promise<void>;
  unpinAll?(chat: PeerRef, thread?: string): Promise<void>;
  // `edits`. The draft replaces the text; without `media`, the message keeps the media it has.
  edit?(message: MessageRef, draft: Draft): Promise<ProtocolMessage>;
  // `deletion`
  delete?(chat: PeerRef, ids: string[], scope: DeletionScope): Promise<void>;
  // `deletion.memberHistory`: everything a member of a group sent, for everyone
  deleteFrom?(chat: PeerRef, sender: PeerRef): Promise<void>;
  // The whole history; `leave` also takes the chat out of the list
  clear?(chat: PeerRef, scope: DeletionScope, options: { shouldLeave?: boolean }): Promise<void>;
  // `forwards`
  forward?(request: ForwardRequest): Promise<ProtocolMessage[]>;
  // `drafts`. Without a draft, drops the saved one.
  saveDraft?(chat: PeerRef, draft: Omit<SavedDraft, 'date'> | undefined, thread?: string): Promise<void>;
  // `readReceipts`: who read a message of the current user and when, for small groups and direct chats
  readers?(message: MessageRef): Promise<{ user: UserRef; readAt?: number }[]>;
  // `links`: a link to a message that others can open
  link?(message: MessageRef): Promise<string | undefined>;
  // `linkPreviews`: what a link in the composer will show
  linkPreview?(text: FormattedText): Promise<LinkPreview | undefined>;
  // `dates`: the first message sent at or after `date`, or the last one when there is none
  atDate?(chat: PeerRef, date: number): Promise<MessageRef | undefined>;
  // `autoDelete`: in seconds after a message was sent; 0 turns it off. A change for one chat arrives as
  // `chat.upsert`, and `default` is for chats the user starts from now on.
  autoDelete?: {
    default(): Promise<number>;
    setDefault(seconds: number): Promise<void>;
    set(chat: PeerRef, seconds: number): Promise<void>;
  };
  // `sendAs`: who the current user can write as in a group, themselves first
  senders?: {
    list(chat: PeerRef): Promise<WithPeers<{ peers: PeerRef[] }>>;
    // The one to offer next time
    setDefault(chat: PeerRef, sender: PeerRef): Promise<void>;
  };
  // `scheduled`: messages that wait for their time. They have ids of their own and never appear in the history.
  scheduled?: {
    list(chat: PeerRef): Promise<Page<ProtocolMessage>>;
    edit(message: MessageRef, draft: Draft): Promise<ProtocolMessage>;
    sendNow(chat: PeerRef, ids: string[]): Promise<void>;
    reschedule(message: MessageRef, sendAt: number, repeatSeconds?: number): Promise<void>;
    delete(chat: PeerRef, ids: string[]): Promise<void>;
  };
}

export type SharedMediaKind = 'media' | 'gifs' | 'documents' | 'links' | 'audio' | 'voice';

// Windows are read as in history, among the messages that meet every given condition. The anchor may be a message
// that does not meet them. Without an anchor, `older` starts from the newest match and `newer` from the oldest.
export type SearchQuery = HistoryQuery & {
  // Matched ignoring case
  text?: string;
  // `media` covers photos and videos, `voice` covers round videos too
  kind?: SharedMediaKind;
  sender?: PeerRef;
};

export type GlobalSearchQuery = {
  // Matched ignoring case
  text?: string;
  kind?: SharedMediaKind;
  chatKind?: 'users' | 'groups' | 'channels';
  // Unix seconds
  after?: number;
  before?: number;
  cursor?: string;
  limit: number;
};

export interface SearchPort {
  // The messages of one chat; `total` counts all matches
  messages(query: SearchQuery): Promise<Page<ProtocolMessage>>;
  // With `search.global`: messages of all chats, newest first
  global?(query: GlobalSearchQuery): Promise<Page<ProtocolMessage>>;
  // With `search.global`: peers by name or handle. `known` are the user's own chats and contacts, `others` the rest.
  peers?(text: string): Promise<WithPeers<{ known: PeerRef[]; others: PeerRef[] }>>;
  // With `search.publicPosts`: posts of all public channels with this text or `#hashtag`, newest first
  publicPosts?(query: { text: string; cursor?: string; limit: number }): Promise<Page<ProtocolMessage>>;
}

export type FetchedMedia = {
  data: Blob;
  mimeType: string;
  // The full size when `data` holds only a range
  totalSize?: number;
};

export interface MediaPort {
  // `size` asks for a still image no larger than that many pixels on its longest side: a scaled photo, a video
  // frame, a sticker preview. `range` asks for bytes `start` to `end`, both inclusive; without `end`, to the end.
  fetch(ref: MediaRef, options: {
    size?: number;
    range?: { start: number; end?: number };
    onProgress?: (loaded: number, total?: number) => void;
    signal?: AbortSignal;
  }): Promise<FetchedMedia>;
  upload?(file: Blob, options: {
    fileName?: string;
    onProgress?: (loaded: number, total: number) => void;
    signal?: AbortSignal;
  }): Promise<MediaRef>;
  // With the `wallpapers` capability: in the order to offer them
  wallpapers?(): Promise<Wallpaper[]>;
  // With `wallpapers.uploads`: keeps a picture of the user among them
  uploadWallpaper?(file: Blob, options: { signal?: AbortSignal }): Promise<Wallpaper>;
  // Draws the map behind a shared location. Without it, the app shows the place without a map.
  map?(query: MapPictureQuery): Promise<FetchedMedia>;
}

// A picture, or a pattern drawn over up to four colors, or the colors alone
export type Wallpaper = {
  id: string;
  media?: DocumentMedia;
  // `media` is an SVG or a transparent picture drawn in one color
  isPattern?: true;
  // From 0x000000 to 0xffffff
  colors?: number[];
  // Percent; how strong the pattern is. Negative on dark backgrounds.
  intensity?: number;
  isDark?: true;
  // Uploaded by the user
  isOwn?: true;
};

export type MapPictureQuery = {
  latitude: number;
  longitude: number;
  // CSS pixels, to be multiplied by `scale`
  width: number;
  height: number;
  scale: number;
  // Web Mercator zoom level, as map tiles use it
  zoom: number;
  // Meters around the point
  accuracyRadius?: number;
};

export type TypingAction = 'typing' | 'recordingVoice' | 'recordingVideo' | 'uploadingPhoto' | 'uploadingVideo'
  | 'uploadingDocument' | 'choosingSticker' | 'cancel';

export interface TypingPort {
  send(chat: PeerRef, action: TypingAction, thread?: string): Promise<void>;
}

export interface FoldersPort {
  list(): Promise<ChatFolder[]>;

  // With `folders.edits`
  create?(folder: FolderEdit): Promise<ChatFolder>;
  edit?(id: string, folder: FolderEdit): Promise<void>;
  delete?(id: string): Promise<void>;
  reorder?(ids: string[]): Promise<void>;
  // With `folders.tags`
  tags?: Switch;
}

export interface ContactsPort {
  list(): Promise<ProtocolUser[]>;

  // With `contacts.edits`. A contact is saved by phone number, or as a user the app knows. Without a user of the
  // backend behind the number, `add` returns nothing.
  add?(contact: {
    user?: UserRef; phone?: string; firstName: string; lastName?: string;
  }): Promise<ProtocolUser | undefined>;
  remove?(user: UserRef): Promise<void>;

  // With `contacts.closeFriends`. Replaces the whole list.
  setCloseFriends?(users: UserRef[]): Promise<void>;

  // With `contacts.notes`. An empty text removes the note.
  setNote?(user: UserRef, note: FormattedText): Promise<void>;
}

// The catalog lists emoji reactions; custom emoji reactions come from sticker packs
export type ReactionDescriptor = {
  reaction: { emoji: string };
  title: string;
  // A still image of the reaction for pickers
  icon?: ProtocolMedia;
};

export interface ReactionsPort {
  catalog(): Promise<ReactionDescriptor[]>;
  suggested(list: 'top' | 'recent' | 'tags'): Promise<ProtocolReaction[]>;
  // The current user's reactions to a message, in order; an empty list takes them back. The new summary arrives in a
  // `reactions` update.
  set(message: MessageRef, reactions: ProtocolReaction[]): Promise<void>;
  // Who reacted, for messages whose summary has `isListVisible`
  reactors(message: MessageRef, query: {
    reaction?: ProtocolReaction; cursor?: string; limit: number;
  }): Promise<Page<Reactor>>;
  // Empties the `recent` list
  forgetRecent(): Promise<void>;
  // With `reactions.moderation`: takes away a member's reactions to one message, or to all of the chat
  removeFrom?(chat: PeerRef, sender: PeerRef, messageId?: string): Promise<void>;
  // The reaction a double click gives
  setDefault?(reaction: ProtocolReaction): Promise<void>;
}

export interface StickersPort {
  installed(): Promise<ProtocolStickerSet[]>;
  set(query: { id: string } | { shortName: string }): Promise<{ set: ProtocolStickerSet; stickers: StickerMedia[] }
  | undefined>;
  recent(): Promise<StickerMedia[]>;
  favorites(): Promise<StickerMedia[]>;
  setInstalled(setId: string, isInstalled: boolean): Promise<void>;
  setFavorite(sticker: MediaRef, isFavorite: boolean): Promise<void>;
  // Takes a sticker out of the recent ones, or all of them
  forgetRecent(sticker?: MediaRef): Promise<void>;
  // Stickers that go with an emoji the user typed
  forEmoji?(emoji: string): Promise<StickerMedia[]>;
  // With `stickers.search`
  search?(text: string): Promise<ProtocolStickerSet[]>;
  // With `stickers.customEmoji`: the emoji behind these refs, and the sets the user has
  customEmoji?(refs: MediaRef[]): Promise<StickerMedia[]>;
  customEmojiSets?(): Promise<ProtocolStickerSet[]>;
}

export interface GifsPort {
  saved(): Promise<SavedGif[]>;
  setSaved(gif: MediaRef, isSaved: boolean): Promise<void>;
  // With `gifs.search`; without a text, what is popular now
  search?(query: { text: string; cursor?: string }): Promise<{ items: SavedGif[]; next?: string }>;
}

export type StealthState = { activeUntil?: number; cooldownUntil?: number };

export interface StoriesPort {
  list(query: { isHidden?: boolean }): Promise<WithPeers<{ peers: PeerStories[] }>>;
  peer(ref: PeerRef): Promise<PeerStories | undefined>;
  markViewed(ref: StoryRef): Promise<void>;
  // Returns the ids that became read
  markRead(peer: PeerRef, upTo: string): Promise<string[]>;
  viewers(ref: StoryRef, query: { cursor?: string; limit: number }): Promise<WithPeers<{
    viewers: StoryViewer[];
    total: number;
    reactionCount: number;
    next?: string;
  }>>;
  // The current user's reaction to a story, or none
  react(ref: StoryRef, reaction: ProtocolReaction | undefined): Promise<void>;
  // One of the current user's own
  delete(ref: StoryRef): Promise<void>;
  // Moves a peer's stories out of the main list, or back
  setHidden(peer: PeerRef, isHidden: boolean): Promise<void>;
  posting?: StoryPostingPort;
  kept?: KeptStoriesPort;
  // With `stories.weather`: what the weather widget of a new story shows. The user shared the location for it.
  weather?(location: { latitude: number; longitude: number }): Promise<{ emoji: string; temperature: number }>;
  // With `stories.stealth`: hides the views of the last minutes and of the next ones. Until `activeUntil` views stay
  // hidden, and until `cooldownUntil` it cannot be turned on again.
  stealth?: {
    state(): Promise<StealthState>;
    activate(): Promise<StealthState>;
  };
}

// One-to-one calls. The engine runs the media (WebRTC) on the main thread; the backend carries only the call's
// lifecycle and its signaling, which the engine produces and consumes as opaque strings (SDP and ICE exchanges).
// Encrypting the signaling and the media keys is the backend's concern.
export interface CallsPort {
  // Resolves once the backend knows the call, so that hanging up can name it
  start(query: { peer: UserRef; isVideo?: boolean }): Promise<ProtocolCall>;
  accept(callId: string): Promise<void>;
  markReceived(callId: string): Promise<void>;
  // `duration` is how long the parties were connected, in seconds, as the engine measured it
  end(callId: string, reason: 'hangup' | 'busy' | 'missed' | 'disconnect', duration?: number): Promise<void>;
  // Delivers one signaling message to the other party, in order; theirs arrive as `call.signal` updates
  signal(callId: string, payload: string): Promise<void>;
}

// A plan is bought through `PaymentsPort.checkout` with a `tier` subject
export interface TiersPort {
  offer(): Promise<{ description?: FormattedText; plans: TierPlan[] }>;
}

// The backend's own balance, in the asset of the `credits` capability. A top-up is bought through
// `PaymentsPort.checkout` with a `credits` subject.
export interface CreditsPort {
  balance(): Promise<bigint>;
  history(query: { cursor?: string; limit: number }): Promise<{ items: CreditTransaction[]; next?: string }>;
  topUpOptions(): Promise<CreditTopUpOption[]>;
}

// A gift is bought through `PaymentsPort.checkout` with a `gift` subject
export interface GiftsPort {
  catalog(): Promise<Gift[]>;
  received(peer: PeerRef, query: { cursor?: string; limit: number }): Promise<Page<ReceivedGift>>;
  // With `gifts.acceptance`: which gifts the current user takes
  acceptance?: {
    get(): Promise<GiftAcceptance>;
    set(acceptance: GiftAcceptance): Promise<void>;
  };
}

// Something the user buys from the backend
export type CheckoutSubject =
  // A plan, for the current user or as a gift to `recipient`
  | { type: 'tier'; planId: string; recipient?: UserRef }
  | { type: 'credits'; optionId: string }
  | {
    type: 'gift';
    giftId: string;
    recipient: PeerRef;
    message?: FormattedText;
    isAnonymous?: true;
  }
  // An invoice, paid media or a paid message in a chat
  | { type: 'message'; message: MessageRef };

// A way the backend accepts payment for a checkout:
// - `balance`: spends a balance the user holds with the backend, credits or a wallet asset, `amount` in that asset
// - `request`: pays a request from any wallet, this app's or another one through its QR code
// - `card`: card details, which `tokenizeCard` turns into a token first; `total` includes the card fee
// - `external`: a page of the backend's payment provider
export type SettlementOption =
  | { id: string; kind: 'balance'; amount: Amount }
  | { id: string; kind: 'request'; request: PaymentRequest }
  | { id: string; kind: 'card'; total: Amount }
  | { id: string; kind: 'external'; url: string };

export type Checkout = {
  id: string;
  title: string;
  description?: string;
  price: Amount;
  // In the order to offer them, the preferred one first
  options: SettlementOption[];
  // Unix seconds after which `pay` rejects with `EXPIRED`
  expiresAt?: number;
};

export type CheckoutStatus = 'paid' | 'pending' | 'failed' | 'expired';

export type CardDetails = {
  number: string;
  expiryMonth: number;
  // Four digits
  expiryYear: number;
  cvc: string;
  holder?: string;
  country?: string;
  postcode?: string;
};

export interface PaymentsPort {
  checkout(subject: CheckoutSubject): Promise<Checkout>;
  // Settles with a `balance` option, or a `card` option and a token from `tokenizeCard`. A `request` or `external`
  // option settles outside the app; the backend reports it with a `checkout` update.
  pay(query: { checkoutId: string; optionId: string; cardToken?: string; signal?: AbortSignal }): Promise<
    CheckoutStatus>;
  // Turns card details into a token through the backend's payment provider. A refused card rejects with `INVALID`,
  // whose `field` names the detail at fault: `number`, `expiry`, `cvc`, `holder`, `country` or `postcode`.
  tokenizeCard?(card: CardDetails): Promise<{ token: string; title: string }>;
}
