// SPDX-License-Identifier: GPL-3.0-only

import type { AssetDescriptor } from './assets';
import type { AuthMethod, CodeChannel } from './auth';
import type { SettlementOption } from './ports';
import type { UserRef } from './refs';
import type { PrivacyKey, ProfileField } from './settings';
import type { WalletCapability } from './wallet';

export type AuthCapability = {
  // Entry points on the first sign-in screen
  methods: AuthMethod[];
  phone?: {
    codeChannels: CodeChannel[];
    // ISO 3166-1 alpha-2 code preselected in the country picker
    defaultCountry?: string;
  };
  password?: { hasHint?: true };
  registration?: { fields: ('firstName' | 'lastName')[] };
  qr?: { refreshSeconds: number };
  // The host signs in on its own; no screens are shown
  isHeadless?: true;
};

// The same for everyone, or higher for the holders of some tiers (`ProtocolUser.tierId`)
export type Limit = number | { base: number; tiers: Record<string, number> };

// What the UI checks or explains before it asks the backend. The engine has a default for each, so an adapter lists
// only the ones its backend sets. Without the `tiers` capability the higher default applies to everyone.
export type Limits = {
  uploadBytes?: Limit;
  captionLength?: Limit;
  bioLength?: Limit;
  // Groups and channels the user can be in, and how many of theirs can have a public link
  joinedChats?: Limit;
  publicChats?: Limit;
  folders?: Limit;
  chatsPerFolder?: Limit;
  pinnedChatsPerFolder?: Limit;
  invitesPerFolder?: Limit;
  sharedFolders?: Limit;
  pinnedSavedChats?: Limit;
  similarChannels?: Limit;
  favoriteStickers?: Limit;
  savedGifs?: Limit;
  reactionsPerMessage?: Limit;
  accounts?: Limit;
  ownedBots?: Limit;
  writingTones?: Limit;
  storyCaptionLength?: Limit;
  activeStories?: Limit;
  storiesPerWeek?: Limit;
  storiesPerMonth?: Limit;
  // Reactions a story offers its viewers on the picture itself
  reactionsPerStory?: Limit;

  // Different reactions a message can collect from everyone
  uniqueReactions?: number;
  quoteLength?: number;
  contactNoteLength?: number;
  giftMessageLength?: number;
  pinnedTopics?: number;
  pinnedStories?: number;
  pinnedGifts?: number;
  passkeys?: number;
  pollAnswers?: number;
  pollSeconds?: number;
  pollCountries?: number;
  todoItems?: number;
  todoItemLength?: number;
  todoTitleLength?: number;
  richMessageLength?: number;
  richMessageBlocks?: number;
  richMessageDepth?: number;
  richMessageMedia?: number;
  richMessageTableColumns?: number;
};

export type LimitKey = keyof Limits;

// Whether something is deleted for the current user only or for everybody in the chat
export type DeletionScope = 'self' | 'everyone';

// What can be done with messages besides sending and reading them. Each part belongs to the members of
// `MessagesPort` that name it.
export type MessagingCapability = {
  maxLength: Limit;
  // For `timeLimitSeconds` after a message was sent, or for good
  edits?: { timeLimitSeconds?: number };
  // With `memberHistory`, the admins of a group can delete everything a member sent
  deletion?: { scopes: DeletionScope[]; memberHistory?: true };
  forwards?: { maxBatch?: number };
  pins?: true;
  // Unsent texts follow the user to other devices
  drafts?: true;
  scheduled?: { canRepeat?: true };
  readReceipts?: true;
  links?: true;
  linkPreviews?: true;
  // Finds the place of a date in a chat, for the calendar
  dates?: true;
  // Messages that disappear some time after they were sent
  autoDelete?: true;
  // Messages can come from a group or channel of the user instead of themselves
  sendAs?: true;
  // The two people of a direct chat can keep its messages from being forwarded and saved
  noForwards?: true;
};

// What a tier unlocks, as the engine's upgrade screen can present it
export type TierFeature = 'stories' | 'uploads' | 'limits' | 'lastSeen' | 'voiceToText' | 'fasterDownloads'
  | 'translations' | 'animatedEmoji' | 'emojiStatus' | 'savedTags' | 'profileBadge' | 'messagePrivacy'
  | 'chatManagement' | 'noAds' | 'reactions' | 'animatedAvatars' | 'stickers' | 'messageEffects' | 'writingAssistant'
  | 'richFormatting' | 'todoLists' | 'noForwards';

export type TiersCapability = {
  // What the plans unlock, in the order of the upgrade screen; without it, every feature here. The rest are free for
  // everyone.
  features?: TierFeature[];
};

export type CreditsCapability = {
  asset: AssetDescriptor;
  // What a thousand credits are worth in US cents, for the estimates next to prices; without it, none are shown
  usdCentsPerThousand?: number;
};

// Every key the adapter declares turns on a family of screens, and the matching port on `LaleoAdapter` must be
// present. An absent key hides the family's entry points and makes the engine reject calls into it. The keys inside a
// family turn on parts of it the same way, each with the members of the port that name it.
export type Capabilities = {
  auth: AuthCapability;
  messaging: MessagingCapability;
  // A chat with the current user, for notes and saved messages
  selfChat?: true;
  groups?: { maxMembers: number };
  channels?: true;
  // Making and joining groups and channels, and running them
  management?: { invites?: true; memberTitles?: true };
  topics?: true;
  // Comments under posts, kept in a group linked to the channel
  comments?: { linking?: true };
  // What the user can do with chats in the list
  chatList?: { pins?: true; archive?: true; mutes?: true; unreadMarks?: true };
  presence?: true;
  typing?: true;
  // Finds messages in a chat, by text and sender, and lists its media, files and links; with `global`, also messages
  // of all chats and peers by name
  search?: { global?: true; publicPosts?: true };
  // `moderation`: admins take away the reactions of others
  reactions?: { defaultEmoji: string; moderation?: true };
  polls?: true;
  todos?: true;
  // `makerHandle` is the handle of the bot people make their own sticker and emoji sets with
  stickers?: { search?: true; customEmoji?: true; makerHandle?: string };
  gifs?: { search?: true };
  // `tags`: chats show the names of their folders
  folders?: { edits?: true; tags?: true };
  // `notes`: what the user writes down about a person, for themselves
  contacts?: { edits?: true; closeFriends?: true; notes?: true };
  // `options`: what a device accepts, such as calls
  sessions?: { termination?: true; lifetime?: true; options?: true };
  // Sites and apps the user signed in to with this account
  webSessions?: true;
  // What the user can change about their profile, and what else it can show
  profile?: {
    fields: ProfileField[];
    birthday?: true;
    // A channel of the user
    channel?: true;
    music?: true;
    // Which of several handles are shown, and in which order
    handleOrder?: true;
  };
  accountPassword?: { recoveryEmail?: true };
  // An account nobody uses for some time is deleted
  accountDeletion?: true;
  // `autoArchive`: chats with strangers start archived and muted; `readTime`: the user can hide when they read
  privacy?: { keys: PrivacyKey[]; autoArchive?: true; readTime?: true };
  blocking?: true;
  // Sends messages, chats and people to the backend's moderators
  reporting?: true;
  // How new chats notify, by kind
  notifications?: { contactJoined?: true };
  emojiStatus?: true;
  // Pictures and patterns for the background of chats
  wallpapers?: { uploads?: true };
  // Channels and bots like one the user looks at
  recommendations?: true;
  // `posting`: the user posts, edits and shares stories; `kept`: stories stay on profiles and in an archive;
  // `stealth`: the user can look at stories without being listed as a viewer
  stories?: { posting?: true; kept?: true; weather?: true; stealth?: true };
  // Posts of the followed channels in one list
  feed?: { recommended?: true; interests?: true; feedOnly?: true };
  calls?: { isVideoSupported?: true };
  groupCalls?: { isVideoSupported?: true };
  // Commands, buttons and keyboards of bots
  bots?: { inline?: true; signIn?: true };
  miniApps?: { attachments?: true };
  widgets?: true;
  // Pages behind links and long formatted messages, shown in the app
  articles?: true;
  statistics?: true;
  business?: true;
  // `chatSwitch`: whether translation is offered can differ by chat
  translation?: { chatSwitch?: true };
  summaries?: true;
  transcription?: true;
  // Rewrites what the user types
  assistant?: { tones?: true; chatStyles?: true };
  // Paid plans. Without them nothing in the UI is locked behind one.
  tiers?: TiersCapability;
  // The backend's own balance, in `asset`
  credits?: CreditsCapability;
  // With `acceptance`, people choose which gifts they take
  gifts?: { acceptance?: true };
  // Purchases from the backend, settled in the ways its checkouts offer
  payments?: { optionKinds: SettlementOption['kind'][] };
  // The user's balances in any assets, sent and received on the assets' rails, and what else the wallet can do
  wallet?: WalletCapability;
};

export type CapabilityKey = keyof Capabilities;

// How the engine orders a chat's messages:
// - `sequence`: native ids are per-chat integers below 2^31 that grow with time, so they order themselves
// - `timestamp`: order is (date, id); ids may be any strings
// - `timeline`: order comes from the history pages themselves (before and after an anchor)
export type MessageOrdering = 'sequence' | 'timestamp' | 'timeline';

// The backend's public links. A shareable link is `webPrefix` followed by one of the engine's link paths: a
// username, `<username>/<post>`, `+<invite>`, `addstickers/<set>` and so on. Links to the prefix's host, to `hosts`
// and to subdomains of the prefix's host (which name a user) open inside the app.
export type LinksSpec = {
  // An absolute URL ending in `/`, such as `https://example.chat/`
  webPrefix: string;
  hosts?: string[];
  // Other sites the backend vouches for; links to them open without a warning
  trustedHosts?: string[];
};

// What a plain handle may look like; the engine checks a handle against it before asking the backend about it.
// Domain handles follow domain names instead.
export type HandleSpec = {
  // A regular expression the whole handle matches, as `RegExp` source without flags; matched ignoring case
  pattern: string;
  minLength: number;
  maxLength: number;
  // The shortest handle the user may pick, when it is longer than `minLength`
  minEditableLength?: number;
  // Peers may also have domain handles
  hasDomainHandles?: true;
  // Where a handle that is taken can be bought, for backends that sell them
  marketUrl?: string;
};

// Accounts of the backend that the engine gives a role. Each one is a regular user otherwise.
export type SpecialPeers = {
  // Sends the backend's own notices, such as a sign-in from a new device
  systemNotifications?: UserRef;
  // Relays replies to the user's comments in channels
  replies?: UserRef;
  // Delivers sign-in codes
  verificationCodes?: UserRef;
  // Stands in for senders who hide their account on forwarded messages
  anonymousForwards?: UserRef;
  // The bot through which users set up their own bots
  botManager?: UserRef;
  // Answers questions about the app; with it, settings offer to ask one
  support?: UserRef;
};

export type AdapterManifest = {
  // A short name for the backend, such as `memory` or `websocket`
  protocol: string;
  // The `PROTOCOL_VERSION` the adapter was written against
  protocolVersion: string;
  ordering: MessageOrdering;
  capabilities: Capabilities;
  limits?: Limits;
  links: LinksSpec;
  handles: HandleSpec;
  specialPeers?: SpecialPeers;
};
