# Protocol reference

Every type of `@laleo/protocol`, written by `npm run docs:protocol` from its source. [PROTOCOL.md](PROTOCOL.md) explains how they fit together.

## Adapter

### NamespacedStore

Key-value storage private to the adapter, persisted by the engine for the current account

```ts
interface NamespacedStore {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}
```

### MainThreadBridge

Calls into APIs that exist only on the main thread, such as WebAuthn and popups

```ts
interface MainThreadBridge {
  call<T>(method: string, payload: unknown): Promise<T>;
}
```

### Logger

```ts
interface Logger {
  debug(...args: unknown[]): void;
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}
```

### AdapterContext

```ts
interface AdapterContext {
  // Updates emitted in the same task reach the UI in one batch
  emit(update: ProtocolUpdate | ProtocolUpdate[]): void;
  storage: NamespacedStore;
  bridge: MainThreadBridge;
  clock: {
    // Seconds the backend's clock runs ahead of the device's; the engine compares server dates with it
    setServerOffset(seconds: number): void;
  };
  log: Logger;
  // Aborted when the adapter is stopped
  signal: AbortSignal;
  // The token of the last `session` update, if the engine kept one
  session?: string;
}
```

### LaleoAdapter

The adapter runs inside the engine's worker. `start` and `stop` must be idempotent: when the tab that owns the
worker closes, another tab starts a new one, and the adapter restores itself from `storage` and `session`.
Each optional port belongs to the capability of the same name in the manifest and is present exactly when
that capability is declared.

```ts
interface LaleoAdapter {
  readonly manifest: AdapterManifest;
  start(context: AdapterContext): Promise<void>;
  stop(reason: 'logout' | 'shutdown' | 'reelection'): Promise<void>;

  auth: AuthPort;
  account: AccountPort;
  peers: PeersPort;
  chats: ChatsPort;
  messages: MessagesPort;
  media: MediaPort;

  management?: ManagementPort;
  topics?: TopicsPort;
  comments?: CommentsPort;
  search?: SearchPort;
  typing?: TypingPort;
  reactions?: ReactionsPort;
  polls?: PollsPort;
  todos?: TodosPort;
  stickers?: StickersPort;
  gifs?: GifsPort;
  folders?: FoldersPort;
  contacts?: ContactsPort;
  profile?: ProfilePort;
  privacy?: PrivacyPort;
  blocking?: BlockingPort;
  reporting?: ReportingPort;
  notifications?: NotificationsPort;
  stories?: StoriesPort;
  calls?: CallsPort;
  groupCalls?: GroupCallsPort;
  bots?: BotsPort;
  miniApps?: MiniAppsPort;
  widgets?: WidgetsPort;
  articles?: ArticlesPort;
  statistics?: StatisticsPort;
  business?: BusinessPort;
  translation?: TranslationPort;
  summaries?: SummariesPort;
  transcription?: TranscriptionPort;
  assistant?: AssistantPort;
  feed?: FeedPort;
  tiers?: TiersPort;
  credits?: CreditsPort;
  gifts?: GiftsPort;
  payments?: PaymentsPort;
  wallet?: WalletPort;
}
```

### CAPABILITY_PORTS

Ports whose presence must match a capability of the same name

```ts
const CAPABILITY_PORTS = [
  'management', 'topics', 'comments', 'search', 'typing', 'reactions', 'polls', 'todos', 'stickers', 'gifs', 'folders',
  'contacts', 'profile', 'privacy', 'blocking', 'reporting', 'notifications', 'stories', 'feed', 'calls', 'groupCalls',
  'bots', 'miniApps', 'widgets', 'articles', 'statistics', 'business', 'translation', 'summaries', 'transcription',
  'assistant', 'tiers', 'credits', 'gifts', 'payments', 'wallet',
] as const satisfies (keyof LaleoAdapter)[];
```

### CAPABILITY_MEMBERS

Members of a port that belong to a part of a capability, as `<capability>.<part>`. They are present exactly when
the part is. The parts of `wallet` are in `WalletCapability`.

```ts
const CAPABILITY_MEMBERS = {
  'messaging.edits': ['messages.edit'],
  'messaging.deletion': ['messages.delete', 'messages.clear'],
  'messaging.deletion.memberHistory': ['messages.deleteFrom'],
  'messaging.forwards': ['messages.forward'],
  'messaging.pins': ['messages.pinned', 'messages.setPinned', 'messages.unpinAll'],
  'messaging.drafts': ['messages.saveDraft'],
  'messaging.scheduled': ['messages.scheduled'],
  'messaging.readReceipts': ['messages.readers'],
  'messaging.links': ['messages.link'],
  'messaging.linkPreviews': ['messages.linkPreview'],
  'messaging.dates': ['messages.atDate'],
  'messaging.autoDelete': ['messages.autoDelete'],
  'messaging.sendAs': ['messages.senders'],
  'messaging.noForwards': ['chats.setProtected'],
  'management.invites': ['management.invites'],
  'management.memberTitles': ['management.setMemberTitle'],
  'comments.linking': ['comments.candidates', 'comments.link'],
  'chatList.pins': ['chats.setPinned'],
  'chatList.archive': ['chats.setArchived'],
  'chatList.mutes': ['chats.setNotify'],
  'chatList.unreadMarks': ['chats.setUnreadMark'],
  'search.global': ['search.global', 'search.peers'],
  'search.publicPosts': ['search.publicPosts'],
  'reactions.moderation': ['reactions.removeFrom'],
  'stickers.search': ['stickers.search'],
  'stickers.customEmoji': ['stickers.customEmoji', 'stickers.customEmojiSets'],
  'gifs.search': ['gifs.search'],
  'folders.edits': ['folders.create', 'folders.edit', 'folders.delete', 'folders.reorder'],
  'folders.tags': ['folders.tags'],
  'contacts.edits': ['contacts.add', 'contacts.remove'],
  'contacts.closeFriends': ['contacts.setCloseFriends'],
  'contacts.notes': ['contacts.setNote'],
  sessions: ['account.sessions'],
  'sessions.termination': ['account.endSession', 'account.endOtherSessions'],
  'sessions.lifetime': ['account.setSessionLifetime'],
  'sessions.options': ['account.setSessionOptions'],
  webSessions: ['account.webSessions'],
  emojiStatus: ['account.setEmojiStatus'],
  accountPassword: ['account.password'],
  'accountPassword.recoveryEmail': ['account.password.recoveryEmail'],
  accountDeletion: ['account.deletion'],
  'profile.birthday': ['profile.setBirthday'],
  'profile.channel': ['profile.channels'],
  'profile.music': ['profile.music'],
  'profile.handleOrder': ['profile.setActiveHandles'],
  'privacy.autoArchive': ['privacy.autoArchive'],
  'privacy.readTime': ['privacy.hiddenReadTime'],
  'notifications.contactJoined': ['notifications.contactJoined'],
  wallpapers: ['media.wallpapers'],
  'wallpapers.uploads': ['media.uploadWallpaper'],
  recommendations: ['peers.similar'],
  'bots.inline': ['bots.inline', 'bots.sendInlineResult'],
  'bots.signIn': ['bots.signIn'],
  'miniApps.attachments': ['miniApps.attachments'],
  'stories.posting': ['stories.posting'],
  'stories.kept': ['stories.kept'],
  'stories.weather': ['stories.weather'],
  'stories.stealth': ['stories.stealth'],
  'translation.chatSwitch': ['translation.setOffered'],
  'feed.recommended': ['feed.recommended'],
  'feed.interests': ['feed.interests'],
  'feed.feedOnly': ['feed.setFeedOnly'],
  'assistant.tones': ['assistant.tones'],
  'assistant.chatStyles': ['assistant.setChatStyle'],
  'gifts.acceptance': ['gifts.acceptance'],
} as const satisfies Record<string, `${string}.${string}`[]>;
```

### getByPath

The value at a dotted path, such as a part of the capabilities or a member of an adapter's port

```ts
function getByPath(source: object, path: string): unknown
```

### findManifestMismatches

What a manifest promises and its adapter lacks, or the other way around

```ts
function findManifestMismatches(adapter: LaleoAdapter)
```

## Manifest

### AuthCapability

```ts
type AuthCapability = {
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
```

### Limit

The same for everyone, or higher for the holders of some tiers (`ProtocolUser.tierId`)

```ts
type Limit = number | { base: number; tiers: Record<string, number> };
```

### Limits

What the UI checks or explains before it asks the backend. The engine has a default for each, so an adapter lists
only the ones its backend sets. Without the `tiers` capability the higher default applies to everyone.

```ts
type Limits = {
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
```

### LimitKey

```ts
type LimitKey = keyof Limits;
```

### DeletionScope

Whether something is deleted for the current user only or for everybody in the chat

```ts
type DeletionScope = 'self' | 'everyone';
```

### MessagingCapability

What can be done with messages besides sending and reading them. Each part belongs to the members of
`MessagesPort` that name it.

```ts
type MessagingCapability = {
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
```

### TierFeature

What a tier unlocks, as the engine's upgrade screen can present it

```ts
type TierFeature = 'stories' | 'uploads' | 'limits' | 'lastSeen' | 'voiceToText' | 'fasterDownloads'
  | 'translations' | 'animatedEmoji' | 'emojiStatus' | 'savedTags' | 'profileBadge' | 'messagePrivacy'
  | 'chatManagement' | 'noAds' | 'reactions' | 'animatedAvatars' | 'stickers' | 'messageEffects' | 'writingAssistant'
  | 'richFormatting' | 'todoLists' | 'noForwards';
```

### TiersCapability

```ts
type TiersCapability = {
  // What the plans unlock, in the order of the upgrade screen; without it, every feature here. The rest are free for
  // everyone.
  features?: TierFeature[];
};
```

### CreditsCapability

```ts
type CreditsCapability = {
  asset: AssetDescriptor;
  // What a thousand credits are worth in US cents, for the estimates next to prices; without it, none are shown
  usdCentsPerThousand?: number;
};
```

### Capabilities

Every key the adapter declares turns on a family of screens, and the matching port on `LaleoAdapter` must be
present. An absent key hides the family's entry points and makes the engine reject calls into it. The keys inside a
family turn on parts of it the same way, each with the members of the port that name it.

```ts
type Capabilities = {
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
```

### CapabilityKey

```ts
type CapabilityKey = keyof Capabilities;
```

### MessageOrdering

How the engine orders a chat's messages:
- `sequence`: native ids are per-chat integers below 2^31 that grow with time, so they order themselves
- `timestamp`: order is (date, id); ids may be any strings
- `timeline`: order comes from the history pages themselves (before and after an anchor)

```ts
type MessageOrdering = 'sequence' | 'timestamp' | 'timeline';
```

### LinksSpec

The backend's public links. A shareable link is `webPrefix` followed by one of the engine's link paths: a
username, `<username>/<post>`, `+<invite>`, `addstickers/<set>` and so on. Links to the prefix's host, to `hosts`
and to subdomains of the prefix's host (which name a user) open inside the app.

```ts
type LinksSpec = {
  // An absolute URL ending in `/`, such as `https://example.chat/`
  webPrefix: string;
  hosts?: string[];
  // Other sites the backend vouches for; links to them open without a warning
  trustedHosts?: string[];
};
```

### HandleSpec

What a plain handle may look like; the engine checks a handle against it before asking the backend about it.
Domain handles follow domain names instead.

```ts
type HandleSpec = {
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
```

### SpecialPeers

Accounts of the backend that the engine gives a role. Each one is a regular user otherwise.

```ts
type SpecialPeers = {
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
```

### AdapterManifest

```ts
type AdapterManifest = {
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
```

## References

### PeerKind

The identity spaces a backend's peers live in. A `channel` is a large group, or a broadcast channel when the chat
says `isBroadcast`; a `group` is a small group.

```ts
type PeerKind = 'user' | 'group' | 'channel';
```

### PeerRef

A peer as the backend identifies it. Adapters only ever see their own ids; the engine maps them to its own.

```ts
type PeerRef = {
  kind: PeerKind;
  id: string;
};
```

### UserRef

```ts
type UserRef = {
  kind: 'user';
  id: string;
};
```

### MessageRef

`id` is the backend's message id. Its meaning for ordering depends on `AdapterManifest.ordering`.

```ts
type MessageRef = {
  chat: PeerRef;
  id: string;
};
```

### StoryRef

```ts
type StoryRef = {
  peer: PeerRef;
  id: string;
};
```

### MediaRef

An opaque media handle chosen by the adapter. The engine passes it back to `MediaPort.fetch` unchanged.

```ts
type MediaRef = string;
```

## Entities

### Presence

Times are Unix seconds on the backend's clock throughout the protocol

```ts
type Presence =
  | { state: 'online'; expiresAt: number }
  | { state: 'offline'; lastSeenAt: number }
  | { state: 'recently' | 'lastWeek' | 'lastMonth' | 'hidden' };
```

### Handle

A name a peer is found and linked by, without the `@`. A plain handle is unique within the backend and follows
`AdapterManifest.handles`. A domain handle, such as `alice@example.org` or `example.org`, belongs to whoever
controls the domain, which vouches for it with a record it publishes (a DNS record or a `.well-known` file).

```ts
type Handle = {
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
```

### HandlePurchase

How a collectible handle or phone number was acquired

```ts
type HandlePurchase = {
  price: Amount;
  // The price in a national currency at the time
  fiat?: Amount;
  date: number;
  // A page about the item
  url?: string;
};
```

### EmojiStatus

A custom emoji a peer shows next to their name

```ts
type EmojiStatus = { emoji: MediaRef; expiresAt?: number };
```

### ProtocolUser

```ts
interface ProtocolUser {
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
```

### ChatMembership

What the current user is in a group or channel, and may do there

```ts
type ChatMembership = {
  // `none` for a chat the user can see and join; `banned` for one they cannot join again
  role: 'owner' | 'admin' | 'member' | 'none' | 'banned';
  // Of an admin; an owner has all of them
  rights?: AdminRight[];
  // Taken from this member, besides the chat's own `restrictions`
  restrictions?: MemberPermission[];
};
```

### ProtocolChat

```ts
interface ProtocolChat {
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
```

### ReadState

```ts
type ReadState = {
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
```

### NotifySettings

```ts
type NotifySettings = {
  mutedUntil?: number;
  hasSound?: boolean;
  // Notifications say that a message arrived, but not what it says
  hidesPreviews?: boolean;
  isSilentPosting?: boolean;
};
```

### ProtocolReaction

```ts
type ProtocolReaction = { emoji: string } | { customEmoji: MediaRef };
```

### ReactionSummary

```ts
type ReactionSummary = {
  // Whether the current user may see who reacted
  isListVisible?: true;
  // `chosenOrder` is set on the reactions the current user chose, in the order chosen
  results: { reaction: ProtocolReaction; count: number; chosenOrder?: number }[];
};
```

### Reactor

```ts
type Reactor = { peer: PeerRef; reaction: ProtocolReaction; reactedAt: number };
```

### ForwardOrigin

Where a forwarded message comes from

```ts
type ForwardOrigin = {
  date: number;
  // Absent when the author hides their account; `senderName` is then all there is
  sender?: PeerRef;
  senderName?: string;
  // The original, when the current user can open it
  message?: MessageRef;
  authorTitle?: string;
};
```

### ChatEvent

Something that happened in a chat, shown as a service message. `sender` is who did it.

```ts
type ChatEvent =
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
```

### ProtocolMessage

```ts
interface ProtocolMessage {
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
```

### SavedDraft

Text the user left in a composer, on this device or another one

```ts
type SavedDraft = {
  text: FormattedText;
  replyTo?: string;
  date: number;
};
```

### ChatListEntry

```ts
type ChatListEntry = {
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
```

### ChatMember

```ts
type ChatMember = {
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
```

### ChatFull

```ts
type ChatFull = {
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
```

### Birthday

`month` runs from 1 to 12. The year is left out by people who keep their age to themselves.

```ts
type Birthday = { day: number; month: number; year?: number };
```

### UserFull

```ts
type UserFull = {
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
```

### ChatFolder

```ts
type ChatFolder = {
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
```

### ProtocolSession

```ts
type ProtocolSession = {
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
```

### GiftAcceptance

What a device accepts; both are on unless they are `false`. With `sessions.options` the user can change them.
Which gifts somebody takes, and whether a button for gifts shows in the chat with them

```ts
type GiftAcceptance = {
  hasChatButton?: true;
  refused?: ('unlimited' | 'limited' | 'unique' | 'tier')[];
};
```

### SessionOptions

```ts
type SessionOptions = { acceptsCalls?: boolean; acceptsEncryptedChats?: boolean };
```

### ProtocolStickerSet

```ts
type ProtocolStickerSet = {
  id: string;
  title: string;
  shortName: string;
  count: number;
  installedAt?: number;
  // Holds custom emoji
  isEmoji?: true;
};
```

### ProtocolStory

```ts
type ProtocolStory = {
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
```

### PeerStories

```ts
type PeerStories = {
  peer: PeerRef;
  // Oldest first
  stories: ProtocolStory[];
  lastReadId?: string;
};
```

### StoryViewer

```ts
type StoryViewer = {
  user: UserRef;
  viewedAt: number;
  reaction?: ProtocolReaction;
};
```

### ProtocolCall

```ts
type ProtocolCall = {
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
```

### IceServer

```ts
type IceServer = {
  urls: string[];
  username?: string;
  credential?: string;
};
```

### TierPlan

Prices are `Amount`s in any asset the backend sells in: a national currency, a coin, a token or its credits.
The checkout of `PaymentsPort` settles them.

```ts
type TierPlan = {
  id: string;
  periodMonths: number;
  price: Amount;
};
```

### CreditTopUpOption

```ts
type CreditTopUpOption = {
  id: string;
  // In minor units of the asset of the `credits` capability
  credits: bigint;
  price: Amount;
  // Shown only when the user expands the list
  isExtended?: true;
};
```

### CreditTransaction

```ts
type CreditTransaction = {
  id: string;
  // In minor units of the credits asset: positive for income, negative for spending
  amount: bigint;
  date: number;
  peer?: PeerRef;
  title?: string;
};
```

### Gift

```ts
type Gift = {
  id: string;
  sticker: StickerMedia;
  price: Amount;
  title?: string;
  // For a limited gift: how many were issued, and how many are left to buy
  supply?: { total: number; remaining: number };
};
```

### ReceivedGift

```ts
type ReceivedGift = {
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
```

### SavedGif

```ts
type SavedGif = VideoMedia & { isGif: true };
```

### Page

A slice of a larger list, together with every user and chat its items reference, so the engine never shows an
item whose peers it does not know

```ts
type Page<T> = {
  items: T[];
  users?: ProtocolUser[];
  chats?: ProtocolChat[];
  // Pass back as `cursor` for the next slice; absent on the last one
  next?: string;
  total?: number;
};
```

### ChatListPage

```ts
type ChatListPage = Page<ChatListEntry> & {
  // Only on the first page: the pinned chats of the list, in order. They are left out of `items`.
  pinned?: ChatListEntry[];
};
```

## Text

### TextEntity

```ts
type TextEntity = EntityRange & (
  | { type: PlainEntityType | ArticleEntityType }
  | { type: 'pre'; language?: string }
  | { type: 'textUrl'; url: string }
  | { type: 'mentionName'; user: UserRef }
  | { type: 'blockquote'; isCollapsed?: true }
  | { type: 'customEmoji'; emoji: MediaRef }
);
```

### TextEntityType

```ts
type TextEntityType = TextEntity['type'];
```

### FormattedText

```ts
type FormattedText = {
  text: string;
  entities?: TextEntity[];
};
```

## Media

### PhotoMedia

Every file names its bytes with a `MediaRef`. Width and height are the intrinsic size; the engine asks
`MediaPort.fetch` for smaller still images when it needs previews.

```ts
type PhotoMedia = {
  type: 'photo';
  ref: MediaRef;
  width: number;
  height: number;
  isSpoiler?: true;
};
```

### VideoMedia

```ts
type VideoMedia = {
  type: 'video';
  ref: MediaRef;
  width: number;
  height: number;
  // Seconds
  duration: number;
  mimeType: string;
  size: number;
  fileName?: string;
  // A short silent loop, shown like an animation
  isGif?: true;
  // A round video note
  isRound?: true;
  isSpoiler?: true;
  // The bytes can be fetched by range, so playback starts before the whole file arrives
  isStreamable?: true;
  isSilent?: true;
};
```

### VoiceMedia

```ts
type VoiceMedia = {
  type: 'voice';
  ref: MediaRef;
  duration: number;
  size: number;
  mimeType?: string;
  // Amplitudes from 0 to 31, evenly spaced over the duration
  waveform?: number[];
};
```

### AudioMedia

```ts
type AudioMedia = {
  type: 'audio';
  ref: MediaRef;
  duration: number;
  size: number;
  mimeType: string;
  fileName?: string;
  title?: string;
  performer?: string;
};
```

### DocumentMedia

```ts
type DocumentMedia = {
  type: 'document';
  ref: MediaRef;
  fileName: string;
  size: number;
  mimeType: string;
};
```

### StickerMedia

```ts
type StickerMedia = {
  type: 'sticker';
  ref: MediaRef;
  // `lottie` bytes are gzipped Lottie JSON, `video` bytes are WebM, `static` bytes are an image
  format: 'lottie' | 'video' | 'static';
  width: number;
  height: number;
  emoji?: string;
  // The `ProtocolStickerSet.id` of the set it belongs to
  setId?: string;
  // A custom emoji: a picture of the size of text, which stands for `emoji` in texts, reactions, topic icons and
  // emoji statuses
  isEmoji?: true;
  // Drawn in the color of the text around it
  isTinted?: true;
};
```

### ContactMedia

```ts
type ContactMedia = {
  type: 'contact';
  firstName: string;
  lastName?: string;
  phone: string;
  // When the backend knows them
  user?: UserRef;
};
```

### LocationMedia

```ts
type LocationMedia = {
  type: 'location';
  latitude: number;
  longitude: number;
  // A place with a name
  title?: string;
  address?: string;
  // The position changes until then
  liveUntil?: number;
  // Degrees, with 0 for north
  heading?: number;
};
```

### AttachedMedia

What a message can carry besides a file

```ts
type AttachedMedia = ContactMedia | LocationMedia;
```

### FileMedia

```ts
type FileMedia = PhotoMedia | VideoMedia | VoiceMedia | AudioMedia | DocumentMedia | StickerMedia;
```

### ProtocolMedia

```ts
type ProtocolMedia = FileMedia | AttachedMedia;
```

## Money

### AssetDescriptor

A unit of value the backend moves or prices in: a chain's own coin, a token on a network, a unit of an eCash
mint, the backend's credits or a national currency. Amounts are integers in the asset's minor units, as `bigint`,
so no amount is ever rounded through a float.

```ts
type AssetDescriptor = {
  // Stable and unique within the backend, such as `ln:sat`, `cashu:<mint>:sat` or `<chain>:<contract>`
  id: string;
  // Shown with amounts, such as `sat`, `XMR`, `USDC` or `EUR`
  symbol: string;
  // How many decimal places the major unit has: 0 for sats or credits, 2 for cents, 12 for piconero, 18 for wei
  decimals: number;
  name?: string;
  // The chain or layer the asset moves on
  network?: { id: string; name: string };
  // Who backs the asset: an eCash mint, a token contract or a custodian
  issuer?: { id: string; name?: string; url?: string };
  // A national currency; `symbol` is then its ISO 4217 code
  isFiat?: true;
};
```

### Amount

```ts
type Amount = {
  asset: AssetDescriptor;
  value: bigint;
};
```

### SettlementRail

How value moves between two parties:
- `address`: a transfer to an address on a network, as with on-chain coins and tokens
- `invoice`: payment of a request the payee created, as with Lightning invoices, LNURL or payment URIs
- `token`: a bearer token handed over and redeemed by whoever holds it, as with eCash

```ts
type SettlementRail = 'address' | 'invoice' | 'token';
```

### PaymentRequest

Something the user can pay or redeem, as the adapter reads it from pasted or scanned text, or prepares for paying
a user. The engine never parses addresses, invoices or tokens itself.

```ts
type PaymentRequest = {
  rail: SettlementRail;
  asset: AssetDescriptor;
  // The address, the encoded invoice or the token, which the engine hands back to `WalletPort.send` or `claim`
  target: string;
  // Fixed by an invoice or carried by a token; absent when the payer chooses the amount
  amount?: bigint;
  // Bounds for an amount the payer chooses
  minAmount?: bigint;
  maxAmount?: bigint;
  // An invoice's description, or a note the request asks to send along
  memo?: string;
  // Unix seconds after which an invoice or a token can no longer be paid or claimed
  expiresAt?: number;
  // The target in an explorer
  url?: string;
  // The party paid, when the backend knows them
  payee?: { peer?: PeerRef; name?: string };
};
```

### ReceiveTarget

What the user shows to get paid: an address or an invoice, as text and as a QR code

```ts
type ReceiveTarget = {
  // Matches the incoming `WalletTransaction` that settles an invoice
  id: string;
  rail: 'address' | 'invoice';
  asset: AssetDescriptor;
  // Copied as text
  target: string;
  // Encoded in the QR code when it differs from `target`, such as a payment URI with the amount
  uri?: string;
  amount?: bigint;
  memo?: string;
  expiresAt?: number;
};
```

### WalletBalance

```ts
type WalletBalance = {
  asset: AssetDescriptor;
  // Spendable now
  available: bigint;
  // On its way in, not spendable yet
  pending?: bigint;
  // How this asset is sent and received
  rails: SettlementRail[];
  // The balance's worth in the user's display currency, when the backend quotes one
  fiatValue?: Amount;
  // The price of one major unit in the currency of `fiatValue`. A float is enough: it only turns typed amounts into
  // approximate ones.
  fiatRate?: number;
};
```

### WalletTransactionStatus

```ts
type WalletTransactionStatus = 'pending' | 'completed' | 'failed' | 'expired';
```

### WalletTransaction

```ts
type WalletTransaction = {
  id: string;
  asset: AssetDescriptor;
  rail: SettlementRail;
  isIncoming?: true;
  // Always positive; `isIncoming` gives the direction
  amount: bigint;
  fee?: bigint;
  date: number;
  status: WalletTransactionStatus;
  counterparty?: {
    peer?: PeerRef;
    target?: string;
    // A name for the target, such as a domain handle or a provider
    name?: string;
    // `topUp`: a provider the user bought the asset from; `gifts`: a collectible that moved from or to the user's own
    // received gifts; `staking`: the pool of `WalletPort.staking`, with `stakingAction`
    kind?: 'topUp' | 'gifts' | 'staking';
    // `withdrawalRequest` moves no funds: the pool pays it out later, as a separate `withdrawal`
    stakingAction?: 'deposit' | 'withdrawal' | 'withdrawalRequest';
  };
  memo?: string;
  // Only the two parties can read the memo; `WalletPort.readMemo` unlocks it
  isMemoPrivate?: true;
  // Set when an item moved instead of money; `amount` is then 0
  collectible?: WalletCollectible;
  // The wallet moved to new keys, and no money changed hands
  isKeyChange?: true;
  // Someone else paid `fee`, such as the backend's relayer
  isFeeSponsored?: true;
  // The `ReceiveTarget` this payment settles
  receiveId?: string;
  // A bearer token this transfer issued, which the receiver has not claimed yet
  token?: string;
  // A receipt or block explorer page
  url?: string;
};
```

### PaymentQuote

```ts
type PaymentQuote = {
  fee?: bigint;
  // What leaves the balance: the amount and the fee
  total: bigint;
  // Someone else pays the fee, within a daily allowance when there is one
  sponsorship?: { left?: number; perDay?: number };
};
```

## Sign-in

### AuthMethod

```ts
type AuthMethod = 'phone' | 'qr' | 'passkey';
```

### CodeChannel

```ts
type CodeChannel = 'sms' | 'app' | 'call' | 'email';
```

### PasskeyRequestOptions

The WebAuthn request options in their JSON form (`PublicKeyCredentialRequestOptionsJSON`, base64url strings); the
ceremony itself runs on the main thread

```ts
type PasskeyRequestOptions = {
  challenge: string;
  rpId?: string;
  timeout?: number;
  userVerification?: 'required' | 'preferred' | 'discouraged';
  allowCredentials?: {
    id: string;
    type: 'public-key';
    transports?: ('ble' | 'hybrid' | 'internal' | 'nfc' | 'usb')[];
  }[];
};
```

### AuthStep

What the sign-in screens ask for next

```ts
type AuthStep =
  | { kind: 'phone' }
  | { kind: 'code'; channel: CodeChannel; length?: number; resendAfter?: number }
  | { kind: 'password'; hint?: string }
  | { kind: 'registration' }
  // `payload` is any string; the engine renders it as the QR code
  | { kind: 'qr'; payload: string; expiresAt: number };
```

### RegistrationProfile

```ts
type RegistrationProfile = {
  firstName: string;
  lastName?: string;
};
```

### AuthPort

Every call resolves once the adapter has taken the input. The outcome arrives as an `auth` update: the next step,
`ready`, or the same step again with an `error`. Password hashing and proofs are the adapter's concern.

`start('passkey')` asks for a passkey offer, which arrives as `passkey` on an `auth` update while the current step
stays: the first screen shows it next to its own method.

```ts
interface AuthPort {
  start(method: AuthMethod): Promise<void>;
  submitPhone(phone: string): Promise<void>;
  submitCode(code: string): Promise<void>;
  submitPassword(password: string): Promise<void>;
  submitRegistration(profile: RegistrationProfile): Promise<void>;
  // The WebAuthn assertion in its JSON form
  submitPasskey?(credential: object): Promise<void>;
  logOut(): Promise<void>;
}
```

## Updates

### ProtocolUpdate

Everything the backend pushes. An update that references peers the engine may not know carries them in `users`
and `chats`.

```ts
type ProtocolUpdate =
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
```

### ProtocolUpdateType

```ts
type ProtocolUpdateType = ProtocolUpdate['type'];
```

## Errors

### ProtocolErrorCode

```ts
type ProtocolErrorCode =
  | 'NETWORK'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'INVALID'
  | 'UNSUPPORTED'
  // A payment or transfer needs more than the balance holds
  | 'INSUFFICIENT_FUNDS'
  // An invoice, token or checkout is past its expiry
  | 'EXPIRED'
  | 'INTERNAL';
```

### ProtocolErrorInfo

The structured-clone-safe form of an error, used inside updates

```ts
type ProtocolErrorInfo = {
  code: ProtocolErrorCode;
  message?: string;
  // For `INVALID`: the input that was rejected, such as `code` or `password`. For `UNAUTHORIZED`: the input that is
  // missing.
  field?: string;
  // For `RATE_LIMITED`: seconds until a retry may succeed
  retryAfter?: number;
};
```

### ProtocolError

Adapters reject port calls with this error; the engine maps each code to a localized message

```ts
class ProtocolError extends Error {
  readonly code: ProtocolErrorCode;

  readonly field?: string;

  readonly retryAfter?: number;

  constructor({
    code, message, field, retryAfter,
  }: ProtocolErrorInfo) {
    super(message || code);
    this.name = 'ProtocolError';
    this.code = code;
    this.field = field;
    this.retryAfter = retryAfter;
  }
}
```

### isProtocolError

Goes by shape, since an adapter may carry a copy of this module of its own

```ts
function isProtocolError(value: unknown): value is ProtocolError
```

## Common ports

### AccountPort

```ts
interface AccountPort {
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
```

### PasswordPort

```ts
interface PasswordPort {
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
```

### WebSession

A site or an app the user signed in to with their account

```ts
type WebSession = {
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
```

### PeersPort

```ts
interface PeersPort {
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
```

### ChatsPort

```ts
interface ChatsPort {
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
```

### HistoryQuery

History is read in windows next to an anchor; the engine combines two windows to show a message in context.
Pages list messages newest first.
- `older`: the `limit` messages just before the anchor, or the newest ones when there is no anchor
- `newer`: the `limit` messages just after the anchor
`isAnchorIncluded` counts the anchor itself as part of the window.

```ts
type HistoryQuery = {
  chat: PeerRef;
  // Only the messages of this topic or comment thread
  thread?: string;
  anchor?: string;
  direction: 'older' | 'newer';
  isAnchorIncluded?: true;
  limit: number;
  signal?: AbortSignal;
};
```

### Draft

```ts
type Draft = {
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
```

### SendRequest

```ts
type SendRequest = {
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
```

### ForwardRequest

```ts
type ForwardRequest = {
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
```

### MessagesPort

```ts
interface MessagesPort {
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
```

### SharedMediaKind

```ts
type SharedMediaKind = 'media' | 'gifs' | 'documents' | 'links' | 'audio' | 'voice';
```

### SearchQuery

Windows are read as in history, among the messages that meet every given condition. The anchor may be a message
that does not meet them. Without an anchor, `older` starts from the newest match and `newer` from the oldest.

```ts
type SearchQuery = HistoryQuery & {
  // Matched ignoring case
  text?: string;
  // `media` covers photos and videos, `voice` covers round videos too
  kind?: SharedMediaKind;
  sender?: PeerRef;
};
```

### GlobalSearchQuery

```ts
type GlobalSearchQuery = {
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
```

### SearchPort

```ts
interface SearchPort {
  // The messages of one chat; `total` counts all matches
  messages(query: SearchQuery): Promise<Page<ProtocolMessage>>;
  // With `search.global`: messages of all chats, newest first
  global?(query: GlobalSearchQuery): Promise<Page<ProtocolMessage>>;
  // With `search.global`: peers by name or handle. `known` are the user's own chats and contacts, `others` the rest.
  peers?(text: string): Promise<WithPeers<{ known: PeerRef[]; others: PeerRef[] }>>;
  // With `search.publicPosts`: posts of all public channels with this text or `#hashtag`, newest first
  publicPosts?(query: { text: string; cursor?: string; limit: number }): Promise<Page<ProtocolMessage>>;
}
```

### FetchedMedia

```ts
type FetchedMedia = {
  data: Blob;
  mimeType: string;
  // The full size when `data` holds only a range
  totalSize?: number;
};
```

### MediaPort

```ts
interface MediaPort {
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
```

### Wallpaper

A picture, or a pattern drawn over up to four colors, or the colors alone

```ts
type Wallpaper = {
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
```

### MapPictureQuery

```ts
type MapPictureQuery = {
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
```

### TypingAction

```ts
type TypingAction = 'typing' | 'recordingVoice' | 'recordingVideo' | 'uploadingPhoto' | 'uploadingVideo'
  | 'uploadingDocument' | 'choosingSticker' | 'cancel';
```

### TypingPort

```ts
interface TypingPort {
  send(chat: PeerRef, action: TypingAction, thread?: string): Promise<void>;
}
```

### FoldersPort

```ts
interface FoldersPort {
  list(): Promise<ChatFolder[]>;

  // With `folders.edits`
  create?(folder: FolderEdit): Promise<ChatFolder>;
  edit?(id: string, folder: FolderEdit): Promise<void>;
  delete?(id: string): Promise<void>;
  reorder?(ids: string[]): Promise<void>;
  // With `folders.tags`
  tags?: Switch;
}
```

### ContactsPort

```ts
interface ContactsPort {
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
```

### ReactionDescriptor

The catalog lists emoji reactions; custom emoji reactions come from sticker packs

```ts
type ReactionDescriptor = {
  reaction: { emoji: string };
  title: string;
  // A still image of the reaction for pickers
  icon?: ProtocolMedia;
};
```

### ReactionsPort

```ts
interface ReactionsPort {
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
```

### StickersPort

```ts
interface StickersPort {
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
```

### GifsPort

```ts
interface GifsPort {
  saved(): Promise<SavedGif[]>;
  setSaved(gif: MediaRef, isSaved: boolean): Promise<void>;
  // With `gifs.search`; without a text, what is popular now
  search?(query: { text: string; cursor?: string }): Promise<{ items: SavedGif[]; next?: string }>;
}
```

### StealthState

```ts
type StealthState = { activeUntil?: number; cooldownUntil?: number };
```

### StoriesPort

```ts
interface StoriesPort {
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
```

### CallsPort

One-to-one calls. The engine runs the media (WebRTC) on the main thread; the backend carries only the call's
lifecycle and its signaling, which the engine produces and consumes as opaque strings (SDP and ICE exchanges).
Encrypting the signaling and the media keys is the backend's concern.

```ts
interface CallsPort {
  // Resolves once the backend knows the call, so that hanging up can name it
  start(query: { peer: UserRef; isVideo?: boolean }): Promise<ProtocolCall>;
  accept(callId: string): Promise<void>;
  markReceived(callId: string): Promise<void>;
  // `duration` is how long the parties were connected, in seconds, as the engine measured it
  end(callId: string, reason: 'hangup' | 'busy' | 'missed' | 'disconnect', duration?: number): Promise<void>;
  // Delivers one signaling message to the other party, in order; theirs arrive as `call.signal` updates
  signal(callId: string, payload: string): Promise<void>;
}
```

### TiersPort

A plan is bought through `PaymentsPort.checkout` with a `tier` subject

```ts
interface TiersPort {
  offer(): Promise<{ description?: FormattedText; plans: TierPlan[] }>;
}
```

### CreditsPort

The backend's own balance, in the asset of the `credits` capability. A top-up is bought through
`PaymentsPort.checkout` with a `credits` subject.

```ts
interface CreditsPort {
  balance(): Promise<bigint>;
  history(query: { cursor?: string; limit: number }): Promise<{ items: CreditTransaction[]; next?: string }>;
  topUpOptions(): Promise<CreditTopUpOption[]>;
}
```

### GiftsPort

A gift is bought through `PaymentsPort.checkout` with a `gift` subject

```ts
interface GiftsPort {
  catalog(): Promise<Gift[]>;
  received(peer: PeerRef, query: { cursor?: string; limit: number }): Promise<Page<ReceivedGift>>;
  // With `gifts.acceptance`: which gifts the current user takes
  acceptance?: {
    get(): Promise<GiftAcceptance>;
    set(acceptance: GiftAcceptance): Promise<void>;
  };
}
```

### CheckoutSubject

Something the user buys from the backend

```ts
type CheckoutSubject =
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
```

### SettlementOption

A way the backend accepts payment for a checkout:
- `balance`: spends a balance the user holds with the backend, credits or a wallet asset, `amount` in that asset
- `request`: pays a request from any wallet, this app's or another one through its QR code
- `card`: card details, which `tokenizeCard` turns into a token first; `total` includes the card fee
- `external`: a page of the backend's payment provider

```ts
type SettlementOption =
  | { id: string; kind: 'balance'; amount: Amount }
  | { id: string; kind: 'request'; request: PaymentRequest }
  | { id: string; kind: 'card'; total: Amount }
  | { id: string; kind: 'external'; url: string };
```

### Checkout

```ts
type Checkout = {
  id: string;
  title: string;
  description?: string;
  price: Amount;
  // In the order to offer them, the preferred one first
  options: SettlementOption[];
  // Unix seconds after which `pay` rejects with `EXPIRED`
  expiresAt?: number;
};
```

### CheckoutStatus

```ts
type CheckoutStatus = 'paid' | 'pending' | 'failed' | 'expired';
```

### CardDetails

```ts
type CardDetails = {
  number: string;
  expiryMonth: number;
  // Four digits
  expiryYear: number;
  cvc: string;
  holder?: string;
  country?: string;
  postcode?: string;
};
```

### PaymentsPort

```ts
interface PaymentsPort {
  checkout(subject: CheckoutSubject): Promise<Checkout>;
  // Settles with a `balance` option, or a `card` option and a token from `tokenizeCard`. A `request` or `external`
  // option settles outside the app; the backend reports it with a `checkout` update.
  pay(query: { checkoutId: string; optionId: string; cardToken?: string; signal?: AbortSignal }): Promise<
    CheckoutStatus>;
  // Turns card details into a token through the backend's payment provider. A refused card rejects with `INVALID`,
  // whose `field` names the detail at fault: `number`, `expiry`, `cvc`, `holder`, `country` or `postcode`.
  tokenizeCard?(card: CardDetails): Promise<{ token: string; title: string }>;
}
```

## Topics and comments

### Topic

A thread is a part of a chat's messages with its own read state. `HistoryQuery.thread`, `SendRequest.thread` and
`ProtocolMessage.thread` name it: in a chat with topics by the id of a topic, elsewhere by the id of the message it
hangs from, such as a post with comments.

```ts
type Topic = {
  id: string;
  title: string;
  // `0xRRGGBB`, for the letter icon of a topic without `icon`
  iconColor?: number;
  // A custom emoji
  icon?: MediaRef;
  createdAt: number;
  creator?: PeerRef;
  isPinned?: true;
  // Only those who manage topics can write
  isClosed?: true;
  // Only for the general topic
  isHidden?: true;
  notify?: NotifySettings;
  read: ReadState;
  lastMessage?: ProtocolMessage;
};
```

### TopicEdit

```ts
type TopicEdit = {
  title?: string;
  icon?: MediaRef;
  isClosed?: boolean;
  isHidden?: boolean;
};
```

### TopicsPort

The topics of chats with `ProtocolChat.topics`. Changes also arrive as `topic.upsert` and `topic.delete` updates.

```ts
interface TopicsPort {
  // Pinned topics lead the first page, in order; the rest follow by their last message
  list(chat: PeerRef, query: { text?: string; cursor?: string; limit: number }): Promise<Page<Topic>>;
  byIds(chat: PeerRef, ids: string[]): Promise<Page<Topic>>;
  create(chat: PeerRef, topic: { title: string; iconColor?: number; icon?: MediaRef }): Promise<Topic>;
  edit(chat: PeerRef, id: string, change: TopicEdit): Promise<void>;
  // Deletes the topic with its messages
  delete(chat: PeerRef, id: string): Promise<void>;
  setPinned(chat: PeerRef, id: string, isPinned: boolean): Promise<void>;
  setNotify?(chat: PeerRef, id: string, settings: NotifySettings): Promise<void>;
  // Turns topics on or off for a group
  setEnabled?(chat: PeerRef, isEnabled: boolean): Promise<void>;
}
```

### CommentsSummary

The comments of a post, as its `ProtocolMessage.comments` summarizes them

```ts
type CommentsSummary = {
  // The chat that holds them
  chat: PeerRef;
  count: number;
  // The latest commenters, newest first
  recent?: PeerRef[];
  // Newer than what the current user has read
  hasUnread?: true;
};
```

### CommentsPort

```ts
interface CommentsPort {
  // Finds the thread of a post, or the thread that hangs from a message of the chat with the comments. `root` is the
  // post as that chat shows it, with all messages of an album; the first one names the thread.
  open(message: MessageRef): Promise<{
    chat: PeerRef;
    root: ProtocolMessage[];
    read: ReadState;
    lastMessage?: ProtocolMessage;
    total: number;
  } & Pick<Page<never>, 'users' | 'chats'>>;

  // With `comments.linking`: the groups that can hold the comments of a channel, and choosing one or none
  candidates?(): Promise<Page<PeerRef>>;
  link?(channel: PeerRef, group: PeerRef | undefined): Promise<void>;
}
```

## Groups and channels

### AdminRight

What an admin may do. An owner may do everything.

```ts
type AdminRight = 'changeInfo' | 'postMessages' | 'editMessages' | 'deleteMessages' | 'restrictMembers'
  | 'addMembers' | 'pinMessages' | 'manageTopics' | 'manageCalls' | 'manageStories' | 'addAdmins' | 'stayAnonymous';
```

### MemberPermission

What members do, unless the chat or the member is restricted

```ts
type MemberPermission = 'viewMessages' | 'sendMessages' | 'sendPhotos' | 'sendVideos' | 'sendRoundVideos'
  | 'sendAudio' | 'sendVoice' | 'sendDocuments' | 'sendStickers' | 'embedLinks' | 'sendPolls' | 'react' | 'addMembers'
  | 'pinMessages' | 'manageTopics' | 'changeInfo';
```

### NewChat

```ts
type NewChat = {
  // `channel` with `isBroadcast` makes a broadcast channel; without it, a large group
  kind: 'group' | 'channel';
  isBroadcast?: true;
  title: string;
  about?: string;
  members?: UserRef[];
};
```

### ChatSettings

```ts
type ChatSettings = {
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
```

### MemberFilter

```ts
type MemberFilter = 'recent' | 'admins' | 'restricted' | 'banned';
```

### InviteLink

```ts
type InviteLink = {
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
```

### InviteLinkOptions

```ts
type InviteLinkOptions = {
  title?: string;
  expiresAt?: number;
  maxUses?: number;
  isApprovalNeeded?: boolean;
};
```

### JoinRequest

```ts
type JoinRequest = {
  user: UserRef;
  requestedAt: number;
  about?: string;
};
```

### InvitePreview

```ts
type InvitePreview = {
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
```

### ManagementPort

Making, joining and running groups and channels. What the current user may do in a chat comes from its
`ProtocolChat.membership`.

```ts
interface ManagementPort {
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
```

### FolderEdit

With `folders.edits`

```ts
type FolderEdit = Omit<ChatFolder, 'id'>;
```

## Profile, privacy and notifications

### Switch

A setting that is on or off

```ts
interface Switch {
  isOn(): Promise<boolean>;
  set(isOn: boolean): Promise<void>;
}
```

### ProfileField

```ts
type ProfileField = 'name' | 'about' | 'avatar' | 'handle';
```

### ProfilePort

The current user's own profile

```ts
interface ProfilePort {
  // An empty string clears `lastName`, `about`, `avatar` or `handle`
  edit(change: {
    firstName?: string;
    lastName?: string;
    about?: string;
    avatar?: MediaRef;
    handle?: string;
  }): Promise<void>;
  isHandleAvailable(handle: string): Promise<boolean>;
  // With `profile.birthday`; without one, it is no longer shown
  setBirthday?(birthday?: Birthday): Promise<void>;
  // With `profile.channel`: the channels the user can show, and the one they do
  channels?: {
    list(): Promise<WithPeers<{ peers: PeerRef[] }>>;
    set(channel?: PeerRef): Promise<void>;
  };
  // With `profile.music`: audio files people show on their profiles, in their order
  music?: {
    list(user: UserRef, query: { offset: number; limit: number }): Promise<{ tracks: AudioMedia[]; total: number }>;
    // Adds a track of a message, or moves one of the list: right after `after`, or to the top
    save(track: MediaRef, after?: MediaRef): Promise<void>;
    remove(track: MediaRef): Promise<void>;
  };
  // With `profile.handleOrder`: which handles of the user, or of a group or channel they run, are shown and in
  // which order. The rest become inactive.
  setActiveHandles?(handles: string[], chat?: PeerRef): Promise<void>;
}
```

### PrivacyKey

```ts
type PrivacyKey = 'phone' | 'findByPhone' | 'presence' | 'avatar' | 'about' | 'forwards' | 'invites' | 'calls'
  | 'peerToPeerCalls' | 'voiceMessages' | 'birthday' | 'gifts' | 'music';
```

### PrivacyRule

```ts
type PrivacyRule = {
  audience: 'everyone' | 'contacts' | 'nobody';
  // Exceptions: users, and groups for all of their members
  allowed?: PeerRef[];
  denied?: PeerRef[];
};
```

### PrivacyPort

```ts
interface PrivacyPort {
  get(key: PrivacyKey): Promise<PrivacyRule>;
  set(key: PrivacyKey, rule: PrivacyRule): Promise<PrivacyRule>;
  // With `privacy.autoArchive`: new chats with people who are not contacts start archived and muted
  autoArchive?: Switch;
  // With `privacy.readTime`: nobody sees when the user read their messages, and the user does not see it of others
  hiddenReadTime?: Switch;
}
```

### BlockingPort

```ts
interface BlockingPort {
  list(query: { cursor?: string; limit: number }): Promise<{ peers: PeerRef[]; total: number; next?: string }>;
  setBlocked(peer: PeerRef, isBlocked: boolean): Promise<void>;
}
```

### Report

```ts
type Report = {
  peer: PeerRef;
  // What is reported: messages, a story, the picture or a reaction of the peer; without any, the peer itself
  messageIds?: string[];
  storyId?: string;
  isAvatar?: true;
  reaction?: ProtocolReaction;
  // The answers so far
  option?: string;
  comment?: string;
};
```

### ReportStep

The backend asks what is wrong step by step, until it has what it needs

```ts
type ReportStep =
  | { type: 'done' }
  | { type: 'choose'; title: string; options: { id: string; text: string }[] }
  | { type: 'comment'; option: string; isOptional?: true };
```

### ReportingPort

```ts
interface ReportingPort {
  report(report: Report): Promise<ReportStep>;
}
```

### ChatKind

```ts
type ChatKind = 'users' | 'groups' | 'channels';
```

### NotificationsPort

How chats notify unless they have settings of their own

```ts
interface NotificationsPort {
  defaults(): Promise<Record<ChatKind, NotifySettings>>;
  setDefault(kind: ChatKind, settings: NotifySettings): Promise<void>;
  // With `notifications.contactJoined`: whether the user hears that a contact made an account
  contactJoined?: Switch;
}
```

## Stories

### StoryAudience

Who sees a story. `nobody` with `allowed` users stands for a selection.

```ts
type StoryAudience = Omit<PrivacyRule, 'audience'> & {
  audience: PrivacyRule['audience'] | 'closeFriends';
};
```

### StoryArea

A part of the picture that does something. The center and the size are in percent of the frame, the rotation in
degrees.

```ts
type StoryArea = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  // Of the corners, in percent of the width
  radius?: number;
} & (
  | { type: 'link'; url: string }
  // A tap sends the reaction
  | { type: 'reaction'; reaction: ProtocolReaction; isDark?: true; isFlipped?: true }
  | { type: 'message'; ref: MessageRef }
  // `color` is the background, as a signed ARGB integer
  | { type: 'weather'; emoji: string; temperature: number; color: number }
  | { type: 'place'; latitude: number; longitude: number; title?: string }
);
```

### StoryPostingCheck

```ts
type StoryPostingCheck = { isAllowed: true } | {
  isAllowed: false;
  // `tier`: only subscribers may post. The limits are those of the manifest.
  reason: 'tier' | 'activeLimit' | 'weeklyLimit' | 'monthlyLimit' | 'other';
  // When the next story may be posted
  until?: number;
  text?: string;
};
```

### NewStory

```ts
type NewStory = {
  // Uploaded through `MediaPort.upload`, or the media of a story that is posted again
  media: ProtocolMedia;
  caption?: FormattedText;
  areas?: StoryArea[];
  music?: ProtocolMedia;
  audience: StoryAudience;
  // For how many seconds it shows
  lifetime: number;
  // Stays on the profile after it expires
  isKept?: true;
  // Can be neither forwarded nor saved
  isProtected?: true;
  // The story this one repeats
  origin?: StoryRef;
};
```

### StoryPostingPort

With `stories.posting`

```ts
interface StoryPostingPort {
  check(peer: PeerRef): Promise<StoryPostingCheck>;
  // Groups and channels the user may post for besides themselves
  peers(): Promise<WithPeers<{ peers: PeerRef[] }>>;
  // `clientId` stays the same when a request is repeated, so that the story is posted once
  post(peer: PeerRef, story: NewStory, clientId: string): Promise<ProtocolStory>;
  // Fields left out stay as they are; an empty caption removes it
  edit(ref: StoryRef, change: {
    media?: ProtocolMedia; caption?: FormattedText; areas?: StoryArea[];
  }): Promise<ProtocolStory>;
  setAudience(ref: StoryRef, audience: StoryAudience): Promise<void>;
}
```

### StoryListQuery

```ts
type StoryListQuery = {
  // The id of the oldest story known so far; the list goes on with older ones
  before?: string;
  limit: number;
};
```

### KeptStoriesPort

With `stories.kept`. Both lists run from the newest story to the oldest.

```ts
interface KeptStoriesPort {
  // The stories that stay on a profile. `pinnedIds` lead the list whatever their age.
  list(peer: PeerRef, query: StoryListQuery): Promise<{
    stories: ProtocolStory[]; total: number; pinnedIds?: string[];
  }>;
  // All stories of a peer the user may post for, the expired ones too
  archive(peer: PeerRef, query: StoryListQuery): Promise<{ stories: ProtocolStory[]; total: number }>;
  setKept(ref: StoryRef, isKept: boolean): Promise<void>;
  // Replaces the pinned stories of a profile
  setPinned(peer: PeerRef, ids: string[]): Promise<void>;
}
```

## News feed

### FeedPosition

A place in the feed, which goes by date across chats

```ts
type FeedPosition = { post: MessageRef; date: number };
```

### FeedSources

Where the feed takes posts from. Without folders, from every channel the user follows.

```ts
type FeedSources = { folderIds: string[]; excludesArchive?: true };
```

### InterestCategory

```ts
type InterestCategory = { id: string; title: string; emoji?: string };
```

### FeedPort

Posts of many channels in one list

```ts
interface FeedPort {
  // The newest first, `limit` messages at most; fewer end the feed. `readUpTo` is how far the user has read.
  following(query: { before?: FeedPosition; limit: number; sources: FeedSources }): Promise<WithPeers<{
    messages: ProtocolMessage[];
    readUpTo?: FeedPosition;
  }>>;
  markRead(upTo: FeedPosition): Promise<void>;
  // With `feed.feedOnly`: a followed channel shows up in the feed and not in the chat list, or in both.
  // `ProtocolChat.isFeedOnly` tells which.
  setFeedOnly?(channel: PeerRef, isFeedOnly: boolean): Promise<void>;
  recommended?: RecommendedFeedPort;
  interests?: InterestsPort;
}
```

### RecommendedFeedPort

Posts the backend picks for the user, also from channels they do not follow

```ts
interface RecommendedFeedPort {
  // The next picks, or the ones that match `search`. The messages of an album are one post. An empty list ends the
  // feed. `shouldRefresh` asks for new picks in front of those already shown.
  list(query: { search?: string; limit: number; shouldRefresh?: boolean }): Promise<WithPeers<{
    posts: ProtocolMessage[][];
    // With `feed.interests`: ask the user what they like before the first post
    isMissingInterests?: true;
  }>>;
  rate(post: MessageRef, isLiked: boolean): Promise<void>;
  // Channels the user does not want posts from
  hidden(query: { cursor?: string; limit: number }): Promise<{ chats: ProtocolChat[]; total: number; next?: string }>;
  setHidden(channel: PeerRef, isHidden: boolean): Promise<void>;
}
```

### InterestsPort

```ts
interface InterestsPort {
  list(): Promise<{ categories: InterestCategory[]; selectedIds: string[] }>;
  select(ids: string[]): Promise<void>;
}
```

## Polls and to-do lists

### PollOption

```ts
type PollOption = {
  // Unique within the poll
  id: string;
  text: FormattedText;
  // Absent while the current user may not see the results
  voteCount?: number;
  isChosen?: true;
  // A right answer of a quiz, once the current user may know it
  isCorrect?: true;
  // Who suggested the option, when it was not the author
  addedBy?: PeerRef;
};
```

### Poll

```ts
type Poll = {
  id: string;
  question: FormattedText;
  options: PollOption[];
  // Everyone in the chat can see who voted for what
  isPublic?: true;
  isMultipleChoice?: true;
  // The options include right answers, which show after voting
  isQuiz?: true;
  isClosed?: true;
  closesAt?: number;
  // A vote cannot be taken back or changed
  isVoteFinal?: true;
  // Voters can suggest options with `PollsPort.addOption`
  canAddOptions?: true;
  // The current user made it and can close it
  isOwn?: true;
  totalVoters?: number;
  // For public polls
  recentVoters?: PeerRef[];
  // Shown after voting in a quiz
  explanation?: FormattedText;
};
```

### NewPoll

```ts
type NewPoll = Pick<Poll, 'question' | 'isPublic' | 'isMultipleChoice' | 'isQuiz' | 'isVoteFinal'
  | 'canAddOptions' | 'explanation' | 'closesAt'> & {
    options: FormattedText[];
    // Indices of the right answers of a quiz
    correctOptions?: number[];
  };
```

### PollVote

```ts
type PollVote = {
  peer: PeerRef;
  votedAt: number;
};
```

### PollsPort

The backend reports changed results with `poll` updates, also for the current user's own votes

```ts
interface PollsPort {
  // An empty list takes the vote back
  vote(message: MessageRef, optionIds: string[]): Promise<Poll>;
  close(message: MessageRef): Promise<Poll>;
  addOption?(message: MessageRef, text: FormattedText): Promise<Poll>;
  // Who chose an option of a public poll
  voters(message: MessageRef, query: { optionId: string; cursor?: string; limit: number }): Promise<Page<PollVote>>;
}
```

### TodoItem

```ts
type TodoItem = {
  // A positive integer, unique within the list
  id: number;
  text: FormattedText;
  doneBy?: PeerRef;
  doneAt?: number;
};
```

### TodoList

```ts
type TodoList = {
  title: FormattedText;
  items: TodoItem[];
  canOthersAdd?: true;
  canOthersComplete?: true;
};
```

### TodosPort

The changed list arrives as a `message.edit` update

```ts
interface TodosPort {
  setDone(message: MessageRef, change: { done: number[]; reopened: number[] }): Promise<void>;
  add(message: MessageRef, items: Pick<TodoItem, 'id' | 'text'>[]): Promise<void>;
}
```

## Bots, mini apps and widgets

### ButtonStyle

```ts
type ButtonStyle = 'primary' | 'success' | 'destructive';
```

### InlineAction

What a button under a message does

```ts
type InlineAction =
  | { type: 'url'; url: string }
  // Reported to the bot with `BotsPort.press`
  | { type: 'callback'; payload: string }
  // Opens a page of the bot with `MiniAppsPort.open`
  | { type: 'app'; url: string }
  // Starts an inline query, in this chat or one the user picks
  | { type: 'inlineQuery'; text: string; isSameChat?: true }
  | { type: 'profile'; user: UserRef }
  | { type: 'copy'; text: string }
  // Pays for the message through `PaymentsPort.checkout`
  | { type: 'pay' }
  // Opens a site and offers to sign in there with this account; see `SignInPort`. `id` is unique in the message.
  | { type: 'signIn'; url: string; id: number };
```

### InlineButton

```ts
type InlineButton = { text: string; style?: ButtonStyle; action: InlineAction };
```

### KeyboardAction

What a button that stands in for the keyboard does. `text` sends its own text.

```ts
type KeyboardAction =
  | { type: 'text' }
  | { type: 'sharePhone' }
  | { type: 'createPoll'; isQuiz?: true }
  // Shares peers the user picks, with `BotsPort.sharePeers`. `id` is unique in the message.
  | { type: 'sharePeers'; id: number; kind: 'user' | 'group' | 'channel'; maxCount: number }
  | { type: 'app'; url: string };
```

### KeyboardButton

```ts
type KeyboardButton = { text: string; style?: ButtonStyle; action: KeyboardAction };
```

### BotKeyboard

```ts
type BotKeyboard = {
  rows: KeyboardButton[][];
  placeholder?: string;
  // Folds after one use
  isOneTime?: true;
} | {
  // Takes away the keyboard of an earlier message
  isRemoved: true;
};
```

### BotCommand

```ts
type BotCommand = { command: string; description: string };
```

### BotInfo

```ts
type BotInfo = {
  // Shown before the chat has messages
  description?: string;
  commands?: BotCommand[];
  // Opens from the composer instead of the list of commands
  menuApp?: { title: string; url: string };
  privacyPolicyUrl?: string;
};
```

### InlineResult

```ts
type InlineResult = {
  id: string;
  title?: string;
  description?: string;
  url?: string;
  // Drawn as a tile when the results are a gallery
  media?: ProtocolMedia;
  thumbnail?: PhotoMedia;
  // The message the result sends, for the local copy
  text?: FormattedText;
};
```

### InlineResults

```ts
type InlineResults = {
  // Names these results in `sendInlineResult`
  queryId: string;
  items: InlineResult[];
  isGallery?: true;
  next?: string;
  // Offers to open the bot, such as to connect an account first
  action?: { text: string; startParam: string } | { text: string; appUrl: string };
};
```

### ButtonAnswer

```ts
type ButtonAnswer = { text?: string; isAlert?: true; url?: string };
```

### BotsPort

```ts
interface BotsPort {
  // Presses "Start": in the bot's own chat, or in a group it was added to
  start(bot: UserRef, query: { chat?: PeerRef; param?: string }): Promise<void>;
  // Presses a `callback` button and waits for the bot's answer
  press(message: MessageRef, payload: string): Promise<ButtonAnswer | undefined>;
  sharePeers?(message: MessageRef, query: { buttonId: number; peers: PeerRef[] }): Promise<void>;

  // With `bots.inline`: what the user types after a bot's handle
  inline?(bot: UserRef, query: { chat: PeerRef; text: string; cursor?: string }): Promise<InlineResults & {
    users?: ProtocolUser[];
  }>;
  sendInlineResult?(query: {
    chat: PeerRef; thread?: string; clientId: string; queryId: string; resultId: string; replyTo?: string;
  }): Promise<ProtocolMessage>;

  // With `bots.signIn`
  signIn?: SignInPort;
}
```

### SignInRequest

```ts
type SignInRequest = { url: string } | { message: MessageRef; buttonId: number };
```

### SignInPort

Signing in to sites with this account, from a link or a button

```ts
interface SignInPort {
  // `open` needs no consent; `ask` shows the user what the site gets
  request(request: SignInRequest): Promise<
    | { type: 'open'; url: string }
    | { type: 'ask'; domain: string; bot?: UserRef; canMessage?: true; canSharePhone?: true }
  >;
  accept(request: SignInRequest, grant: { canMessage?: boolean; canSharePhone?: boolean }): Promise<{ url: string }>;
  decline?(request: SignInRequest): Promise<void>;
}
```

### AppTheme

The app's colors as `#rrggbb`, for a mini app to match

```ts
type AppTheme = {
  background: string;
  secondaryBackground: string;
  sectionBackground: string;
  headerBackground: string;
  separator: string;
  text: string;
  hint: string;
  subtitle: string;
  sectionHeader: string;
  link: string;
  accent: string;
  button: string;
  buttonText: string;
  destructive: string;
};
```

### AppSource

```ts
type AppSource =
  // The app of the bot's profile
  | { type: 'main' }
  // The bot's menu button
  | { type: 'menu' }
  // A button with an `app` action
  | { type: 'button'; url: string; isKeyboard?: true }
  // An app with a link of its own, `<bot>/<name>`
  | { type: 'named'; name: string }
  // The attachment menu
  | { type: 'attachment' };
```

### AppLaunch

```ts
type AppLaunch = {
  // The page to load, with whatever the bot needs to know the user
  url: string;
  // Set for an app that may post a message to the chat when it closes; `keepAlive` keeps it open
  sessionId?: string;
  isFullscreen?: true;
};
```

### NamedApp

```ts
type NamedApp = {
  name: string;
  title: string;
  description?: string;
  cover?: PhotoMedia;
  // Ask before opening whether the bot may write to the user
  isMessageAccessRequested?: true;
};
```

### AttachedApp

```ts
type AttachedApp = {
  bot: UserRef;
  name: string;
  // A monochrome SVG
  icon?: MediaRef;
  isInactive?: true;
  // Chats whose attachment menu offers the app, every chat by default. `ownChat` is the chat with the bot itself.
  chatKinds?: ('ownChat' | 'users' | 'bots' | 'groups' | 'channels')[];
};
```

### MiniAppsPort

Pages of bots that open over a chat. They talk to the app through the bridge of `docs/MINI_APPS.md`.

```ts
interface MiniAppsPort {
  open(bot: UserRef, query: {
    source: AppSource;
    chat?: PeerRef;
    startParam?: string;
    theme?: AppTheme;
    canMessage?: boolean;
  }): Promise<AppLaunch>;
  // Called every minute while an app with a `sessionId` is open; rejects once the session is over
  keepAlive?(bot: UserRef, sessionId: string): Promise<void>;
  // What an app opened from a keyboard button hands to its bot
  sendData?(bot: UserRef, query: { buttonText: string; data: string }): Promise<void>;
  // A request of the app to its own backend part, as `invoke` of the bridge
  invoke?(bot: UserRef, method: string, params: string): Promise<string>;
  named?(bot: UserRef, name: string): Promise<NamedApp | undefined>;
  // Whether the bot may write to the user, and granting it
  canMessage?(bot: UserRef): Promise<boolean>;
  allowMessages?(bot: UserRef): Promise<void>;
  popular?(query: { cursor?: string; limit: number }): Promise<Page<UserRef>>;

  // With `miniApps.attachments`: apps the user keeps in the attachment menu
  attachments?: {
    list(): Promise<{ apps: AttachedApp[]; users?: ProtocolUser[] }>;
    setAttached(bot: UserRef, isAttached: boolean): Promise<void>;
  };
}
```

### Widget

A small interactive page inside a message. It runs in a sandbox without network access of its own.

```ts
type Widget = {
  id: string;
  html: string;
  width: number;
  height: number;
  // The page may ask its bot with `WidgetsPort.query`, and do so without a click with `canQueryInBackground`
  canQuery?: true;
  canQueryInBackground?: true;
  // State of this copy, which the bot changes with `message.edit`
  chatData?: string;
  // State all copies share; `WidgetsPort.sharedData` refreshes it
  sharedData?: string;
};
```

### ProfileWidget

The page a bot shows in place of its profile, as wide as the profile and as tall as the page asks

```ts
type ProfileWidget = Omit<Widget, 'id' | 'width' | 'height'>;
```

### WidgetSource

The page of a message, or the one of a bot's profile

```ts
type WidgetSource = MessageRef | { bot: UserRef };
```

### WidgetsPort

```ts
interface WidgetsPort {
  // Hands `data` to the bot and returns its answer. Rejects with `RATE_LIMITED` when the page asks too often.
  query(source: WidgetSource, data: string): Promise<string | undefined>;
  sharedData?(source: WidgetSource): Promise<{ data?: string; refreshSeconds: number }>;
}
```

## Business

### BusinessProfile

What a business shows on its profile

```ts
type BusinessProfile = {
  address?: string;
  coordinates?: { latitude: number; longitude: number };
  hours?: {
    // An IANA name, such as `Asia/Tehran`
    timeZone: string;
    // Minutes since Monday 00:00 in that time zone; a range may cross midnight, up to 7 days and one day more
    ranges: { start: number; end: number }[];
  };
  // Greets a user whose chat with the business has no messages yet
  intro?: { title: string; text: string; sticker?: StickerMedia };
};
```

### QuickReply

Messages the current user prepared, which `/<shortcut>` sends in a chat

```ts
type QuickReply = {
  id: string;
  shortcut: string;
  // In the order they are sent
  messages: ProtocolMessage[];
};
```

### BusinessPort

```ts
interface BusinessPort {
  quickReplies(): Promise<QuickReply[]>;
  sendQuickReply(chat: PeerRef, id: string): Promise<void>;
  // A link that opens a chat with a text in the composer
  chatLink?(slug: string): Promise<{
    chat: PeerRef; text: FormattedText; users?: ProtocolUser[]; chats?: ProtocolChat[];
  } | undefined>;
}
```

## Articles

### ArticleListItem

```ts
type ArticleListItem = {
  // A line of text, or blocks when the item holds more than that
  text?: FormattedText;
  blocks?: ArticleBlock[];
  // A checkbox, ticked or not
  isChecked?: boolean;
};
```

### ArticleTableCell

```ts
type ArticleTableCell = {
  text?: FormattedText;
  colSpan?: number;
  rowSpan?: number;
  isHeader?: true;
  align?: 'center' | 'end';
  verticalAlign?: 'middle' | 'bottom';
};
```

### ArticleBlock

A document as a list of blocks, for pages the app shows itself and for long formatted messages

```ts
type ArticleBlock =
  | { type: 'title' | 'subtitle' | 'kicker' | 'paragraph' | 'footer'; text: FormattedText }
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; text: FormattedText }
  | { type: 'byline'; author?: FormattedText; publishedAt?: number }
  | { type: 'code'; text: FormattedText; language?: string }
  // TeX
  | { type: 'math'; source: string }
  | { type: 'divider' }
  // A place links with `#name` lead to
  | { type: 'anchor'; name: string }
  | { type: 'list'; items: ArticleListItem[]; isOrdered?: true; start?: number }
  | { type: 'quote'; text?: FormattedText; blocks?: ArticleBlock[]; caption?: FormattedText; isPull?: true }
  | { type: 'media'; media: ProtocolMedia; caption?: FormattedText; url?: string }
  | { type: 'gallery'; layout: 'grid' | 'slides'; items: ProtocolMedia[]; caption?: FormattedText }
  // A page of another site in a sandboxed frame
  | { type: 'embed'; url?: string; html?: string; width?: number; height?: number; caption?: FormattedText }
  | {
    type: 'table';
    title?: FormattedText;
    rows: ArticleTableCell[][];
    isBordered?: true;
    isStriped?: true;
  }
  | { type: 'details'; title: FormattedText; blocks: ArticleBlock[]; isOpen?: true }
  | {
    type: 'related';
    title?: FormattedText;
    articles: { url: string; title?: string; description?: string; image?: ProtocolMedia; publishedAt?: number }[];
  }
  | { type: 'chat'; chat: PeerRef; handle: string; title: string };
```

### Article

```ts
type Article = {
  blocks: ArticleBlock[];
  isRtl?: true;
  viewCount?: number;
  // Only the beginning; `ArticlesPort` has the rest
  isPartial?: true;
};
```

### LinkPreview

What a message shows under a link

```ts
type LinkPreview = {
  url: string;
  // Defaults to the URL without its scheme
  displayUrl?: string;
  siteName?: string;
  title?: string;
  description?: string;
  media?: ProtocolMedia;
  isMediaLarge?: true;
  // The page itself, which opens in the app
  article?: Article;
};
```

### ArticlesPort

```ts
interface ArticlesPort {
  // The whole of a page, for previews with a partial article and for links inside articles
  page(url: string): Promise<LinkPreview | undefined>;
  // The whole of a message with a partial `article`
  message?(message: MessageRef): Promise<Article | undefined>;
}
```

## Statistics

### StatisticsGraph

```ts
type StatisticsGraph = {
  // `share` stacks the lines to 100%
  kind: 'line' | 'bar' | 'stackedBar' | 'share' | 'steps';
  // Unix seconds, evenly spaced; or hours from 0 to 23 with `isByHour`
  x: number[];
  isByHour?: true;
  lines: { name: string; color?: string; values: number[] }[];
  // The second line has a scale of its own
  hasSecondScale?: true;
  // The graph can be opened by day with `StatisticsPort.graph`
  zoomToken?: string;
};
```

### StatisticsGraphSource

A graph, or the token `StatisticsPort.graph` loads it with when it takes long to compute

```ts
type StatisticsGraphSource = StatisticsGraph | { token: string };
```

### StatisticsMetric

```ts
type StatisticsMetric = 'members' | 'activeMembers' | 'posters' | 'messages' | 'viewsPerPost' | 'sharesPerPost'
  | 'reactionsPerPost' | 'viewsPerStory' | 'sharesPerStory' | 'reactionsPerStory';
```

### StatisticsGraphKey

```ts
type StatisticsGraphKey = 'growth' | 'members' | 'notifications' | 'hours' | 'interactions' | 'viewSources'
  | 'memberSources' | 'languages' | 'reactions' | 'messages' | 'actions';
```

### PostCounts

```ts
type PostCounts = { views?: number; shares?: number; reactions?: number };
```

### ChatStatistics

```ts
type ChatStatistics = {
  // Unix seconds
  period: { from: number; to: number };
  // Averages or totals of the period, next to those of the period before
  metrics: Partial<Record<StatisticsMetric, { current: number; previous?: number }>>;
  // Members who get notifications
  notifications?: { enabled: number; total: number };
  graphs: Partial<Record<StatisticsGraphKey, StatisticsGraphSource>>;
  recentPosts?: (PostCounts & { message: MessageRef })[];
};
```

### MessageStatistics

```ts
type MessageStatistics = PostCounts & {
  graphs: { views?: StatisticsGraphSource; reactions?: StatisticsGraphSource };
};
```

### StatisticsPort

Of chats whose `ChatFull` has `canViewStatistics`

```ts
interface StatisticsPort {
  chat(chat: PeerRef): Promise<ChatStatistics>;
  message?(message: MessageRef): Promise<MessageStatistics>;
  // The public messages that shared one
  shares?(message: MessageRef, query: { cursor?: string; limit: number }): Promise<Page<{
    message: MessageRef; views?: number;
  }> & { chats?: ProtocolChat[] }>;
  // Loads a graph by its token, or a closer look at the day of `x` by its `zoomToken`
  graph?(token: string, x?: number): Promise<StatisticsGraph>;
}
```

## Translation, summaries, transcription and writing help

### TranslationPort

Languages are BCP 47 tags, such as `fa` or `pt-BR`

```ts
interface TranslationPort {
  // Texts come back in the order given. A text that cannot be translated is `undefined`.
  texts(texts: FormattedText[], language: string): Promise<(FormattedText | undefined)[]>;
  // With `translation.chatSwitch`: whether the app offers to translate this chat
  setOffered?(chat: PeerRef, isOffered: boolean): Promise<void>;
}
```

### SummariesPort

```ts
interface SummariesPort {
  // The gist of a long message, in `language` or its own
  message(message: MessageRef, language?: string): Promise<FormattedText>;
}
```

### TranscriptionPort

```ts
interface TranscriptionPort {
  // What a voice or round video message says. With `isPending` the rest arrives in `transcription` updates.
  message(message: MessageRef): Promise<{ id: string; text: string; isPending?: true }>;
}
```

### WritingTone

```ts
type WritingTone = {
  id: string;
  title: string;
  // A custom emoji
  icon?: MediaRef;
  // One of the backend's own; the rest belong to users
  isBuiltIn?: true;
  author?: UserRef;
  // The current user made it, and may change it
  isOwned?: true;
  // In the current user's list
  isSaved?: true;
  prompt?: string;
  useCount?: number;
};
```

### WritingRequest

```ts
type WritingRequest = {
  text: FormattedText;
  shouldFixMistakes?: boolean;
  shouldAddEmoji?: boolean;
  // Translates into this language
  language?: string;
  // A tone's id, or a description of one
  tone?: { id: string } | { prompt: string };
};
```

### WritingStyle

How the user's messages in a chat are rewritten before they are sent

```ts
type WritingStyle = Pick<WritingRequest, 'shouldFixMistakes' | 'shouldAddEmoji' | 'language'> & {
  tone?: Pick<WritingTone, 'id' | 'isBuiltIn'>;
};
```

### AssistantPort

```ts
interface AssistantPort {
  rewrite(request: WritingRequest, signal?: AbortSignal): Promise<FormattedText>;

  // With `assistant.tones`
  tones?: {
    list(): Promise<WritingTone[]>;
    byId(id: string): Promise<WritingTone | undefined>;
    // How a text reads before and after
    example?(id: string, index: number): Promise<{ before: FormattedText; after: FormattedText } | undefined>;
    create(tone: { title: string; icon?: MediaRef; prompt: string }): Promise<WritingTone>;
    edit(id: string, change: { title?: string; icon?: MediaRef; prompt?: string }): Promise<WritingTone>;
    delete(id: string): Promise<void>;
    setSaved(id: string, isSaved: boolean): Promise<void>;
  };

  // With `assistant.chatStyles`. The style comes back as `writingStyle` of the chat; none ends the rewriting.
  setChatStyle?(chat: PeerRef, style: WritingStyle | undefined): Promise<void>;
}
```

## Group calls

### GroupCall

A call in a group or channel, mixed or forwarded by a server of the backend (an SFU). The engine makes one WebRTC
connection to that server for audio and camera, and a second one for a shared screen. The types below carry what
SDP would: the engine sends its side with `join`, and the server's side comes back in a `groupCall.connection`
update.

```ts
type GroupCall = {
  id: string;
  chat: PeerRef;
  title?: string;
  participantCount: number;
  isEnded?: true;
  // New participants start muted
  areNewMuted?: true;
  // The current user may mute others and end the call
  canManage?: true;
  startsAt?: number;
  // Grows with every change of the participants, so that an engine that missed one loads them again
  version: number;
};
```

### SourceGroup

```ts
type SourceGroup = { semantics?: string; sources: number[] };
```

### VideoTrack

```ts
type VideoTrack = {
  // Names the track towards the server
  endpoint: string;
  sourceGroups: SourceGroup[];
  audioSource?: number;
  isPaused?: true;
};
```

### GroupCallParticipant

```ts
type GroupCallParticipant = {
  peer: PeerRef;
  joinedAt: number;
  // The SSRC of their audio
  source: number;
  isLeft?: true;
  isMuted?: true;
  // Muted by an admin: they may only raise their hand
  isMutedByAdmin?: true;
  // Not heard by the current user, who muted them for themself
  isMutedByMe?: true;
  // Percent, 100 by default
  volume?: number;
  // Set while the hand is up; higher came first
  handRaisedRank?: string;
  video?: VideoTrack;
  screen?: VideoTrack;
};
```

### DtlsFingerprint

```ts
type DtlsFingerprint = { algorithm: string; value: string; setup: 'active' | 'passive' | 'actpass' };
```

### RtcJoinRequest

```ts
type RtcJoinRequest = {
  iceUfrag: string;
  icePwd: string;
  fingerprints: DtlsFingerprint[];
  source: number;
  sourceGroups?: SourceGroup[];
};
```

### RtcCandidate

```ts
type RtcCandidate = {
  foundation: string;
  component: number;
  protocol: string;
  priority: number;
  address: string;
  port: number;
  type: string;
  relatedAddress?: string;
  relatedPort?: number;
};
```

### RtcCodec

```ts
type RtcCodec = {
  payloadType: number;
  name: string;
  clockRate: number;
  channels?: number;
  parameters?: Record<string, string | number>;
  feedback?: { type: string; subtype?: string }[];
};
```

### RtcHeaderExtension

```ts
type RtcHeaderExtension = { id: number; uri: string };
```

### RtcConnection

```ts
type RtcConnection = {
  iceUfrag: string;
  icePwd: string;
  fingerprints: DtlsFingerprint[];
  candidates: RtcCandidate[];
  audio?: { codecs: RtcCodec[]; headerExtensions: RtcHeaderExtension[] };
  video: {
    // The current user's own video, in the names of the server
    endpoint: string;
    codecs: RtcCodec[];
    headerExtensions: RtcHeaderExtension[];
    // SSRCs of the server's probing streams
    serverSources: number[];
  };
};
```

### GroupCallsPort

```ts
interface GroupCallsPort {
  // The running call of a chat, or one by its id
  get(query: { chat: PeerRef } | { id: string }): Promise<{
    call: GroupCall;
    participants: GroupCallParticipant[];
    next?: string;
    users?: ProtocolUser[];
    chats?: ProtocolChat[];
  } | undefined>;
  participants(id: string, cursor?: string): Promise<{
    items: GroupCallParticipant[]; next?: string; users?: ProtocolUser[]; chats?: ProtocolChat[];
  }>;
  create(chat: PeerRef): Promise<GroupCall>;
  // Joins, or replaces the current connection after a break
  join(id: string, request: RtcJoinRequest, options: { isMuted: boolean; as?: PeerRef }): Promise<GroupCall>;
  leave(id: string, source: number): Promise<void>;
  // Ends the call for everyone
  end(id: string): Promise<void>;
  // The current user changes their own state, or someone else's as far as they may
  editParticipant(id: string, peer: PeerRef, change: {
    isMuted?: boolean;
    isHandRaised?: boolean;
    volume?: number;
    isVideoStopped?: boolean;
    isVideoPaused?: boolean;
    isScreenPaused?: boolean;
  }): Promise<void>;
  joinScreen(id: string, request: RtcJoinRequest): Promise<void>;
  leaveScreen(id: string): Promise<void>;
  // A link that lets its holder join; with `canSpeak` they start unmuted
  invite?(id: string, options: { canSpeak: boolean }): Promise<string>;
}
```

## Wallet

### WalletCapability

What the `wallet` capability offers beyond balances and payments. Each key turns on its screens, and the member of
`WalletPort` named next to it must be present. A simple wallet leaves them all out.

```ts
type WalletCapability = {
  // `keys.recoveryPhrase`: the user can see the words that restore the wallet
  hasRecoveryPhrase?: true;
  // `keys.setBackup`: an encrypted copy of the keys with the backend, which the user turns on and off
  backup?: true;
  // `keys.rotation`: the wallet can move to new keys and keep its funds
  keyRotation?: true;
  // `keys.saved` and `keys.replace`: several wallets kept on the device, and restoring one from its words
  multiWallet?: true;
  // `collectibles`: unique items, such as NFTs, inscriptions or the app's own collectibles
  collectibles?: true;
  // `card`: a card with the wallet's balance on the owner's profile, decorated with collectibles
  profileCard?: {
    maxStickers: number;
    // The collections whose items may color the card; without it, any item with artwork may
    colorCollections?: { id: string; name: string }[];
  };
  // `card`: the balance next to the name on the owner's profile
  profileBalance?: true;
  // `connections`: apps the user lets see the wallet and ask it to pay or sign
  connections?: WalletConnectionsCapability;
  // `staking`: earning rewards on an asset lent to a pool
  staking?: true;
  // `topUp`: buying assets through a provider
  topUp?: true;
  // `readMemo`: memos only the two parties can read
  privateMemos?: true;
  // ISO 4217 codes of the currencies balances can be shown in; `balances` takes the user's choice. Without it the
  // wallet shows whatever `fiatValue` the backend gives.
  fiatCurrencies?: string[];
  // The terms of the wallet service, linked where the wallet introduces itself
  termsUrl?: string;
  // Schemes of payment URIs without the colon, such as `lightning`, `bitcoin`, `ethereum` or `ton`. Links with them
  // open the wallet, which gives the whole URI to `parse`.
  uriSchemes?: string[];
};
```

### WalletState

```ts
type WalletState = {
  // `provisioning`: the backend is still creating the wallet
  status: 'provisioning' | 'ready' | 'unavailable';
  // Names the wallet once it is ready, such as its address, its public key or a node id. The engine shows it as
  // opaque text.
  id?: string;
  // Absent when the backend holds the keys and the user never sees them
  keys?: {
    // The words are kept on this device, behind the app passcode when there is one
    isOnDevice?: true;
    hasBackup?: true;
    canEnableBackup?: true;
    canExportPhrase?: true;
  };
};
```

### WalletCredentials

What the user typed to confirm a key operation. The engine checks the app passcode on its own first; an adapter that
encrypts keys on the device may derive the encryption key from it. An operation that also needs the account password
rejects with `UNAUTHORIZED` and `field: 'password'` until it gets one, and with `INVALID` and `field: 'password'`
for a wrong one.

```ts
type WalletCredentials = {
  passcode?: string;
  password?: string;
};
```

### SavedWallet

```ts
type SavedWallet = {
  id: string;
  balance?: Amount;
};
```

### WalletKeysPort

All key derivation, encryption and signing happen in the adapter. The engine shows the screens, carries the words
between them and the adapter, and drops them when a screen closes.

```ts
interface WalletKeysPort {
  // The words of the current wallet, or of the saved wallet `walletId`
  recoveryPhrase?(query: { walletId?: string } & WalletCredentials): Promise<string[]>;
  // The id of the wallet that `words` restore; `undefined` when they are not a valid phrase
  identifyPhrase?(words: string[]): Promise<string | undefined>;
  // Keeps the current wallet's words on this device, when neither the device nor a backup has them
  keepPhrase?(query: { words: string[] } & WalletCredentials): Promise<WalletState>;
  // `words` when turning the backup on needs them typed
  setBackup?(query: { isEnabled: boolean; words?: string[] } & WalletCredentials): Promise<WalletState>;
  // Two steps, so the user writes the new words down before the keys change
  rotation?: {
    fee(): Promise<Amount | undefined>;
    prepare(credentials: WalletCredentials): Promise<string[]>;
    confirm(credentials: WalletCredentials): Promise<WalletState>;
    cancel(): Promise<void>;
  };
  saved?: {
    // The wallets kept on this device besides the current one
    list(): Promise<SavedWallet[]>;
    remove(query: { walletId: string } & WalletCredentials): Promise<void>;
  };
  // Makes another wallet current: the one `words` restore, the saved `walletId`, or a new one without either. The
  // former one stays on the device with `shouldKeepCurrent`.
  replace?(query: { words?: string[]; walletId?: string; shouldKeepCurrent?: boolean } & WalletCredentials): Promise<
    WalletState>;
  // Removes every phrase from this device, before the app passcode that protects them goes
  forgetLocal?(): Promise<void>;
}
```

### CollectibleArtwork

How a collectible is drawn instead of a plain picture: an animated model over a patterned backdrop

```ts
type CollectibleArtwork = {
  model: StickerMedia;
  modelName?: string;
  pattern?: StickerMedia;
  patternName?: string;
  backdropName?: string;
  // Six hexadecimal digits after `#`
  colors: { center: string; edge: string; pattern: string; text: string };
};
```

### WalletCollectible

```ts
type WalletCollectible = {
  // Stable and unique in the wallet, such as `<chain>:<contract>:<token id>` or an inscription id
  id: string;
  // `handle` and `number` are drawn as a name or a phone number when there is no picture
  kind?: 'handle' | 'number';
  name?: string;
  description?: string;
  collection?: { id: string; name?: string };
  // Its place in the collection
  number?: number;
  supply?: { issued: number; total: number };
  attributes?: { name: string; value: string }[];
  image?: PhotoMedia;
  artwork?: CollectibleArtwork;
  // What it was last valued at
  value?: Amount;
  // Its page on a marketplace or an explorer
  url?: string;
  // Shown among the gifts on the owner's profile
  isOnProfile?: true;
};
```

### WalletCollectiblesPort

```ts
interface WalletCollectiblesPort {
  list(query: { cursor?: string; limit: number }): Promise<Page<WalletCollectible>>;
  // `fee` is in the asset it is taken from
  quote(query: { collectibleId: string; request: PaymentRequest }): Promise<{ fee?: Amount }>;
  // `request` comes from `parse` or `recipientFor`; its amount is ignored
  send(query: { collectibleId: string; request: PaymentRequest; memo?: string } & WalletCredentials): Promise<
    WalletTransaction>;
  // Where a user takes collectibles, `undefined` when they cannot
  recipientFor(user: UserRef): Promise<PaymentRequest | undefined>;
  setOnProfile?(query: { collectibleId: string; isOnProfile: boolean }): Promise<void>;
  // Moves an item between the wallet and the account's received gifts, with the `gifts` capability
  toGifts?: {
    quote(collectibleId: string): Promise<{ fee?: Amount }>;
    move(query: { collectibleId: string } & WalletCredentials): Promise<WalletTransaction>;
  };
  fromGifts?: {
    quote(giftId: string): Promise<{ fee?: Amount }>;
    // With `shouldStayOnProfile` the item stays among the gifts on the owner's profile
    move(query: { giftId: string; shouldStayOnProfile?: boolean } & WalletCredentials): Promise<void>;
  };
}
```

### WalletCardSticker

```ts
type WalletCardSticker = {
  collectible: WalletCollectible;
  // The center and size in percent of the card's width and height, and the rotation in degrees
  placement: { x: number; y: number; width: number; height: number; rotation: number };
};
```

### WalletCard

```ts
type WalletCard = {
  // The `WalletState.id` of the wallet it belongs to
  walletId: string;
  balance?: Amount;
  stickers?: WalletCardSticker[];
  // The sticker whose artwork colors the card
  backgroundId?: string;
};
```

### WalletCardPort

```ts
interface WalletCardPort {
  // `undefined` when the user has no card, or hides it
  get(user: UserRef): Promise<WalletCard | undefined>;
  save?(query: {
    stickers: { collectibleId: string; placement: WalletCardSticker['placement'] }[];
    backgroundId?: string;
  }): Promise<WalletCard>;
}
```

### StakingPosition

The user's position in the pool. Amounts are in minor units of `asset`, which is one of the wallet's balances.

```ts
type StakingPosition = {
  asset: AssetDescriptor;
  staked: bigint;
  // The part of `staked` the pool can pay out at once
  available: bigint;
  // Paid out to the balance after the current round
  pending: bigint;
  // The expected reward for a year as a share: 0.042 is 4.2%
  yearlyRate: number;
  // The pool pays rewards and delayed withdrawals when a round ends. `endsAt` is a Unix time, `duration` is in seconds.
  round: { endsAt: number; duration: number };
  minStake: bigint;
  minUnstake: bigint;
  // What staking leaves in the balance, such as the fee, so the most the user can stake is the balance without it
  stakeReserve?: bigint;
  // What the balance must hold for the fee of a withdrawal
  unstakeReserve?: bigint;
  // `halted`: the pool takes no requests; `depositsClosed`: it takes withdrawals only
  status?: 'halted' | 'depositsClosed';
};
```

### WalletStakingPort

```ts
interface WalletStakingPort {
  // `undefined` when this user cannot stake
  position(): Promise<StakingPosition | undefined>;
  // With `isAll` the adapter counts the amount itself from the current balance or position. Rejects with `INVALID` and
  // `field: 'amount'` for an amount the pool refuses.
  stake(query: { amount: bigint; isAll?: boolean } & WalletCredentials): Promise<WalletTransaction>;
  unstake(query: { amount: bigint; isAll?: boolean } & WalletCredentials): Promise<WalletTransaction>;
}
```

### WalletPort

The user's own balances, held in whatever assets the backend supports. Each asset names the rails it settles on,
which pick the screens: an address to send to, an invoice to pay or a token to hand over. Addresses, invoices,
tokens and payment URIs are the adapter's to read and write; the engine shows them as opaque text and QR codes.

```ts
interface WalletPort {
  // Without it the wallet is always ready and has no id to show
  state?(): Promise<WalletState>;
  // In the order to show them; the first one is the wallet's main asset
  balances(query?: { fiatCurrency?: string }): Promise<WalletBalance[]>;
  // Newest first; without `asset`, every asset's transactions
  history(query: { asset?: string; cursor?: string; limit: number; signal?: AbortSignal }): Promise<
    Page<WalletTransaction>>;
  // Reads an address, an invoice, a payment URI or a bearer token from pasted or scanned text. Names are read here
  // too: a handle, a domain handle or a name of the network's own naming system, such as `name.eth` or `name.ton`,
  // whose `payee` then names who it leads to.
  parse(input: string): Promise<PaymentRequest | undefined>;
  // How to pay a user in `asset`, such as their address or an invoice from their wallet; `undefined` when the user
  // cannot be paid in it
  requestFor?(user: UserRef, asset: string): Promise<PaymentRequest | undefined>;
  // The peers behind addresses, by address; an address nobody known holds is left out
  owners?(targets: string[]): Promise<Record<string, PeerRef>>;
  // An address, or an invoice for `amount` (any amount without it), with the `address` or `invoice` rail
  receive(query: { asset: string; rail: 'address' | 'invoice'; amount?: bigint; memo?: string }): Promise<
    ReceiveTarget>;
  // The fee and total of paying `request` with `amount`
  quote(request: PaymentRequest, amount: bigint): Promise<PaymentQuote>;
  // Pays an `address` or `invoice` request, or claims a `token` request into the balance. Rejects with
  // `INSUFFICIENT_FUNDS` or `EXPIRED` when it cannot.
  send(request: PaymentRequest, options: {
    amount: bigint;
    memo?: string;
    // With `privateMemos`: only the two parties can read the memo
    isMemoPrivate?: boolean;
    signal?: AbortSignal;
  } & WalletCredentials): Promise<WalletTransaction>;
  // With the `token` rail: takes `amount` off the balance as a bearer token to hand over
  issueToken?(query: { asset: string; amount: bigint; memo?: string } & WalletCredentials): Promise<
    WalletTransaction & { token: string }>;
  readMemo?(query: { transactionId: string } & WalletCredentials): Promise<string>;
  // A page of the provider that sells `asset`
  topUp?(query: { asset: string; fiatCurrency?: string }): Promise<{ url: string }>;

  keys?: WalletKeysPort;
  collectibles?: WalletCollectiblesPort;
  card?: WalletCardPort;
  connections?: WalletConnectionsPort;
  staking?: WalletStakingPort;
}
```

## Connected apps

### WalletConnectionsCapability

Apps, sites and services that use the wallet over a connection protocol, such as Nostr Wallet Connect, WalletConnect
or TON Connect. The adapter speaks the protocol: it reads the links, keeps the sessions and their keys, decrypts the
requests, and signs and sends the answers. The engine shows who asks for what, and returns the user's answer.
The `connections` part of the `wallet` capability

```ts
type WalletConnectionsCapability = {
  // Schemes of the links apps connect with, without the colon, such as `nostr+walletauth`, `wc` or `tc`. Links with
  // them open the wallet, which gives the whole link to `open`.
  uriSchemes?: string[];
  // `issue`: the wallet itself makes links to paste into an app
  canIssue?: true;
};
```

### ConnectedApp

```ts
type ConnectedApp = {
  name?: string;
  // Where the app lives, as far as the adapter could verify it. The engine shows its host.
  url?: string;
  icon?: PhotoMedia;
};
```

### SpendingAllowance

What an app may spend without asking. Without one, every payment waits for the user.

```ts
type SpendingAllowance = {
  amount: Amount;
  // How often it starts over; an allowance without a period is spent once
  period?: 'day' | 'week' | 'month' | 'year';
};
```

### WalletConnection

```ts
type WalletConnection = {
  id: string;
  app: ConnectedApp;
  allowance?: SpendingAllowance;
};
```

### WalletConnectionProposal

An app that asks to be connected

```ts
type WalletConnectionProposal = {
  id: string;
  app: ConnectedApp;
  allowance?: SpendingAllowance;
  // Approving also signs a proof that the wallet is the user's, which signs them in to the app
  isSignInRequested?: true;
};
```

### AppPayment

```ts
type AppPayment = {
  // The address or the encoded invoice
  target: string;
  amount: Amount;
  memo?: string;
  // Raw data of a contract call and of a contract to deploy, shown as text
  contractData?: string;
  deploymentData?: string;
};
```

### AppPaymentEffect

One thing a dry run of the payment does to the wallet

```ts
type AppPaymentEffect = {
  type: 'withdrawal' | 'deposit' | 'transfer' | 'refund' | 'contractCall' | 'contractDeployment' | 'collectible'
    | 'token' | 'other';
  amount?: Amount;
  target?: string;
};
```

### AppRequestContent

```ts
type AppRequestContent =
  | {
    type: 'payment';
    // At least one; several are paid together or not at all
    payments: AppPayment[];
    fee?: Amount;
    // Set when the network can run the payment dry. The user can only confirm a `complete` run.
    simulation?: { status: 'complete' | 'incomplete' | 'failed'; effects: AppPaymentEffect[] };
    // The payment is signed and given to the app, which may send it later
    isOnlySigned?: true;
  }
  // `text` is shown as it is; `data` is something the user cannot read, encoded as text
  | { type: 'signature'; text?: string; data?: string }
  // The app asks for something this wallet does not do; the user can only refuse
  | { type: 'unsupported' };
```

### WalletAppRequest

A connected app asks the user to pay or sign

```ts
type WalletAppRequest = {
  id: string;
  connectionId: string;
  app: ConnectedApp;
  // Unix seconds
  expiresAt?: number;
  // Absent while the request is encrypted to keys the user has to unlock, see `unlockRequest`
  content?: AppRequestContent;
};
```

### WalletConnectionsPort

Errors: `EXPIRED` for a link or request past its time, `NOT_FOUND` for one that was answered elsewhere, `INVALID`
for one the adapter cannot read, and the credential errors of `WalletCredentials`.

```ts
interface WalletConnectionsPort {
  // Newest first; closed ones are left out
  list(): Promise<WalletConnection[]>;
  // The requests that wait for an answer, oldest first
  requests(): Promise<WalletAppRequest[]>;
  // Reads a link an app connects with
  open(uri: string): Promise<WalletConnectionProposal>;
  // The connection the user approved, or `undefined` once the refusal is out
  respond(query: { proposalId: string; isApproved: boolean } & WalletCredentials): Promise<
    WalletConnection | undefined>;
  // Makes a connection and the link that opens it, to paste into an app. The link is a secret of the user.
  issue?(query: { name: string } & WalletCredentials): Promise<{ connection: WalletConnection; uri: string }>;
  unlockRequest?(query: { requestId: string } & WalletCredentials): Promise<WalletAppRequest>;
  respondToRequest(query: { requestId: string; isApproved: boolean } & WalletCredentials): Promise<void>;
  disconnect(query: { connectionId: string } & WalletCredentials): Promise<void>;
}
```

## Version

### PROTOCOL_VERSION

The adapter contract follows semantic versioning. Only a major version breaks adapters.

```ts
const PROTOCOL_VERSION = '1.0.0';
```

### isCompatibleProtocolVersion

Whether an adapter written against `version` works with this contract

```ts
function isCompatibleProtocolVersion(version: string)
```
