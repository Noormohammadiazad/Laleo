// SPDX-License-Identifier: GPL-3.0-only

import type { ArticlesPort } from './articles';
import type { AuthPort } from './auth';
import type { BotsPort, MiniAppsPort, WidgetsPort } from './bots';
import type { BusinessPort } from './business';
import type { FeedPort } from './feed';
import type { GroupCallsPort } from './groupCalls';
import type {
  AssistantPort, SummariesPort, TranscriptionPort, TranslationPort,
} from './language';
import type { ManagementPort } from './management';
import type { AdapterManifest } from './manifest';
import type { PollsPort, TodosPort } from './polls';
import type {
  AccountPort, CallsPort, ChatsPort, ContactsPort, CreditsPort, FoldersPort, GifsPort, GiftsPort, MediaPort,
  MessagesPort, PaymentsPort, PeersPort, ReactionsPort, SearchPort, StickersPort, StoriesPort, TiersPort, TypingPort,
} from './ports';
import type {
  BlockingPort, NotificationsPort, PrivacyPort, ProfilePort, ReportingPort,
} from './settings';
import type { StatisticsPort } from './statistics';
import type { CommentsPort, TopicsPort } from './threads';
import type { ProtocolUpdate } from './updates';
import type { WalletPort } from './wallet';

// Key-value storage private to the adapter, persisted by the engine for the current account
export interface NamespacedStore {
  get<T>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

// Calls into APIs that exist only on the main thread, such as WebAuthn and popups
export interface MainThreadBridge {
  call<T>(method: string, payload: unknown): Promise<T>;
}

export interface Logger {
  debug(...args: unknown[]): void;
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

export interface AdapterContext {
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

// The adapter runs inside the engine's worker. `start` and `stop` must be idempotent: when the tab that owns the
// worker closes, another tab starts a new one, and the adapter restores itself from `storage` and `session`.
// Each optional port belongs to the capability of the same name in the manifest and is present exactly when
// that capability is declared.
export interface LaleoAdapter {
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

// Ports whose presence must match a capability of the same name
export const CAPABILITY_PORTS = [
  'management', 'topics', 'comments', 'search', 'typing', 'reactions', 'polls', 'todos', 'stickers', 'gifs', 'folders',
  'contacts', 'profile', 'privacy', 'blocking', 'reporting', 'notifications', 'stories', 'feed', 'calls', 'groupCalls',
  'bots', 'miniApps', 'widgets', 'articles', 'statistics', 'business', 'translation', 'summaries', 'transcription',
  'assistant', 'tiers', 'credits', 'gifts', 'payments', 'wallet',
] as const satisfies (keyof LaleoAdapter)[];

// Members of a port that belong to a part of a capability, as `<capability>.<part>`. They are present exactly when
// the part is. The parts of `wallet` are in `WalletCapability`.
export const CAPABILITY_MEMBERS = {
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

// The value at a dotted path, such as a part of the capabilities or a member of an adapter's port
export function getByPath(source: object, path: string): unknown {
  return path.split('.').reduce<unknown>((value, key) => (
    value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined
  ), source);
}

// What a manifest promises and its adapter lacks, or the other way around
export function findManifestMismatches(adapter: LaleoAdapter) {
  const { capabilities } = adapter.manifest;
  const ports = CAPABILITY_PORTS.filter((port) => Boolean(capabilities[port]) !== Boolean(adapter[port]))
    .map((port) => `capability \`${port}\` and its port must be declared together`);
  const members = Object.entries(CAPABILITY_MEMBERS).flatMap(([key, paths]) => (
    paths.filter((path) => Boolean(getByPath(capabilities, key)) !== Boolean(getByPath(adapter, path)))
      .map((path) => `capability \`${key}\` and \`${path}\` must be declared together`)
  ));

  return [...ports, ...members];
}
