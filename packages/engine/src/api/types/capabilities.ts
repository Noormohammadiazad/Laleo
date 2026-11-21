// SPDX-License-Identifier: GPL-3.0-only

import type { ApiLimitType } from './misc';
import type { ApiPrivacyKey } from './settings';
import type { ApiAsset } from './wallet';

// What the backend supports, from its adapter manifest. The UI shows an entry point only when its capability is
// present, so a missing key hides the surface.
export const API_CAPABILITY_KEYS = [
  'selfChat', 'groups', 'channels', 'management', 'topics', 'comments', 'presence', 'typing', 'search', 'reactions',
  'polls', 'todos', 'stickers', 'gifs', 'folders', 'contacts', 'sessions', 'profile', 'accountPassword', 'privacy',
  'blocking', 'reporting', 'notifications', 'emojiStatus', 'stories', 'feed', 'calls', 'groupCalls', 'bots',
  'miniApps', 'widgets', 'articles', 'statistics', 'business', 'translation', 'summaries', 'transcription', 'assistant',
  'tiers', 'credits', 'gifts', 'payments', 'wallet', 'webSessions', 'accountDeletion', 'wallpapers', 'recommendations',
] as const;

// Parts of the families above, as `<family>.<part>`; each needs its family
export const API_CAPABILITY_PART_KEYS = [
  'messaging.edits', 'messaging.deletion', 'messaging.deletion.memberHistory', 'messaging.forwards', 'messaging.pins',
  'messaging.drafts', 'messaging.scheduled', 'messaging.readReceipts', 'messaging.links', 'messaging.linkPreviews',
  'messaging.dates', 'messaging.autoDelete', 'messaging.sendAs', 'messaging.noForwards',
  'management.invites', 'management.memberTitles', 'comments.linking', 'chatList.pins', 'chatList.archive',
  'chatList.mutes', 'chatList.unreadMarks', 'search.global', 'search.publicPosts', 'reactions.moderation',
  'stickers.search', 'stickers.customEmoji', 'gifs.search', 'folders.edits', 'folders.tags', 'contacts.edits',
  'contacts.notes', 'sessions.termination', 'sessions.lifetime', 'sessions.options', 'profile.birthday',
  'profile.channel', 'profile.music', 'profile.handleOrder', 'accountPassword.recoveryEmail', 'privacy.autoArchive',
  'privacy.readTime',
  'notifications.contactJoined', 'wallpapers.uploads', 'translation.chatSwitch', 'calls.isVideoSupported',
  'groupCalls.isVideoSupported', 'bots.inline', 'bots.signIn', 'miniApps.attachments', 'assistant.tones',
  'assistant.chatStyles', 'stories.posting', 'stories.kept', 'stories.weather', 'stories.stealth',
  'contacts.closeFriends', 'gifts.acceptance',
  'feed.recommended', 'feed.interests', 'feed.feedOnly',
  'wallet.hasRecoveryPhrase', 'wallet.backup', 'wallet.keyRotation', 'wallet.multiWallet', 'wallet.collectibles',
  'wallet.profileCard', 'wallet.profileBalance', 'wallet.topUp', 'wallet.privateMemos', 'wallet.connections',
  'wallet.staking',
] as const;

// Surfaces the UI keeps although the protocol has no port for them yet, so no backend turns them on. A key moves to
// the lists above together with its port.
export const API_RESERVED_CAPABILITY_KEYS = [
  'messaging.suggestedPosts', 'messaging.effects', 'contacts.photos', 'contacts.birthdays', 'profile.mainTab',
  'folders.sharing', 'notifications.push', 'privacy.messages', 'passkeys', 'boosts', 'giveaways', 'channelEarnings',
  'stories.albums', 'bots.creation', 'bots.previews', 'bots.invites', 'credits.withdrawals', 'transcription.onDevice',
  'account.binding', 'comments.joinRules',
] as const;

export type ApiCapabilityKey = typeof API_CAPABILITY_KEYS[number] | typeof API_CAPABILITY_PART_KEYS[number]
  | typeof API_RESERVED_CAPABILITY_KEYS[number];

// Profile fields the user can change
export type ApiProfileField = 'name' | 'about' | 'avatar' | 'handle';

export type ApiAuthMethod = 'phone' | 'qr' | 'passkey';

// The backend's link space: shareable links start with `webPrefix`, and links to `hosts` open inside the app. The
// first host is the prefix's own.
export type ApiLinks = {
  webPrefix: string;
  hosts: string[];
  // Schemes of payment URIs, lowercase, which open the wallet
  paymentSchemes: string[];
  // Schemes of the links apps connect to the wallet with, lowercase
  connectionSchemes: string[];
};

// What a plain handle may look like; see `src/util/entities/username.ts`
export type ApiHandleRules = {
  pattern: string;
  minLength: number;
  maxLength: number;
  minEditableLength?: number;
  hasDomainHandles?: true;
  marketUrl?: string;
};

export type ApiWalletCardRules = {
  maxStickers: number;
  // The collections whose items may color the card; without it, any item with artwork may
  colorCollections?: { id: string; name: string }[];
};

export type ApiCapabilities = Partial<Record<ApiCapabilityKey, true>> & {
  // Entry points of the first sign-in screen
  authMethods: ApiAuthMethod[];
  links: ApiLinks;
  handles: ApiHandleRules;
  // With `messaging.deletion`
  deletionScopes?: ('self' | 'everyone')[];
  // With `messaging.scheduled`
  canRepeatScheduled?: true;
  // With `profile`
  profileFields?: ApiProfileField[];
  // With `privacy`: the settings the backend keeps
  privacyKeys?: ApiPrivacyKey[];
  // The asset credit amounts are in, with the `credits` capability
  creditsAsset?: ApiAsset;
  // With `wallet.profileCard`
  walletCard?: ApiWalletCardRules;
  // The currencies the user can see balances in, as ISO 4217 codes
  walletCurrencies?: string[];
  walletTermsUrl?: string;
  // With `wallet.connections`: the wallet makes connection links of its own
  canIssueWalletConnections?: true;
  // The backend names an account that answers questions about the app
  hasSupport?: true;
  // The limits that depend on the user's tier, by tier id; the rest are in the app config
  tierLimits?: Partial<Record<ApiLimitType, Record<string, number>>>;
};
