// SPDX-License-Identifier: GPL-3.0-only

import type {
  AdapterManifest, LimitKey, Limits, PrivacyKey, TierFeature,
} from '@laleo/protocol';
import { getByPath } from '@laleo/protocol';

import type {
  ApiAppConfig, ApiCapabilities, ApiConfig, ApiLimitType, ApiPremiumSection, ApiPrivacyKey,
} from '../api/types';
import { API_CAPABILITY_KEYS, API_CAPABILITY_PART_KEYS } from '../api/types';

import { MAX_UPLOAD_FILEPART_SIZE } from '../config';
import { mapValues } from '../util/iteratees';
import { getServerTime } from '../util/serverTime';
import { DEFAULT_APP_CONFIG, DEFAULT_LIMITS } from '../limits';

const DAY = 86400;
const DEFAULT_FORWARD_BATCH = 100;
const APP_CONFIG_HASH = 1;
// Inputs to the UI's rating formula, which the adapter does not set yet
const RATING_DECAY = 241;

// The UI's names for the limits of a manifest
const TIERED_LIMITS = {
  uploadMaxFileparts: 'uploadBytes',
  stickersFaved: 'favoriteStickers',
  savedGifs: 'savedGifs',
  dialogFiltersChats: 'chatsPerFolder',
  dialogFilters: 'folders',
  dialogFolderPinned: 'pinnedChatsPerFolder',
  messageLength: 'messageLength',
  captionLength: 'captionLength',
  channels: 'joinedChats',
  channelsPublic: 'publicChats',
  aboutLength: 'bioLength',
  chatlistInvites: 'invitesPerFolder',
  chatlistJoined: 'sharedFolders',
  recommendedChannels: 'similarChannels',
  savedDialogsPinned: 'pinnedSavedChats',
  maxReactions: 'reactionsPerMessage',
  moreAccounts: 'accounts',
  aiComposeToneSaved: 'writingTones',
  botsCreate: 'ownedBots',
  storyCaptionLength: 'storyCaptionLength',
  storiesExpiring: 'activeStories',
  storiesWeekly: 'storiesPerWeek',
  storiesMonthly: 'storiesPerMonth',
  storySuggestedReactions: 'reactionsPerStory',
} as const satisfies Record<ApiLimitType, LimitKey | 'messageLength'>;

const FIXED_LIMITS = {
  uniqueReactions: 'maxUniqueReactions',
  quoteLength: 'quoteLengthMax',
  contactNoteLength: 'contactNoteLimit',
  giftMessageLength: 'starGiftMaxMessageLength',
  pinnedTopics: 'topicsPinnedLimit',
  pinnedStories: 'maxPinnedStoriesCount',
  pinnedGifts: 'savedGiftPinLimit',
  passkeys: 'passkeysMaxCount',
  pollAnswers: 'pollMaxAnswers',
  pollSeconds: 'pollClosePeriodMax',
  pollCountries: 'pollCountriesMax',
  todoItems: 'todoItemsMax',
  todoItemLength: 'todoItemLengthMax',
  todoTitleLength: 'todoTitleLengthMax',
  richMessageLength: 'richMessageLengthLimit',
  richMessageBlocks: 'richMessageMaxBlocks',
  richMessageDepth: 'richMessageMaxDepth',
  richMessageMedia: 'richMessageMaxMedia',
  richMessageTableColumns: 'richMessageMaxTableColumns',
} as const satisfies Partial<Record<LimitKey, keyof ApiAppConfig>>;

const TIER_FEATURE_SECTIONS: Record<TierFeature, ApiPremiumSection> = {
  stories: 'stories',
  uploads: 'more_upload',
  limits: 'double_limits',
  lastSeen: 'last_seen',
  voiceToText: 'voice_to_text',
  fasterDownloads: 'faster_download',
  translations: 'translations',
  animatedEmoji: 'animated_emoji',
  emojiStatus: 'emoji_status',
  savedTags: 'saved_tags',
  profileBadge: 'profile_badge',
  messagePrivacy: 'message_privacy',
  chatManagement: 'advanced_chat_management',
  noAds: 'no_ads',
  reactions: 'infinite_reactions',
  animatedAvatars: 'animated_userpics',
  stickers: 'premium_stickers',
  messageEffects: 'effects',
  writingAssistant: 'ai_compose',
  richFormatting: 'rich_formatting',
  todoLists: 'todo',
  noForwards: 'pm_noforwards',
};

export const PRIVACY_KEYS: Record<PrivacyKey, ApiPrivacyKey> = {
  phone: 'phoneNumber',
  findByPhone: 'addByPhone',
  presence: 'lastSeen',
  avatar: 'profilePhoto',
  about: 'bio',
  forwards: 'forwards',
  invites: 'chatInvite',
  calls: 'phoneCall',
  peerToPeerCalls: 'phoneP2P',
  voiceMessages: 'voiceMessages',
  birthday: 'birthday',
  gifts: 'gifts',
  music: 'savedMusic',
};

// The server configuration the UI reads, derived from the adapter's manifest. It refreshes once a day.
export function buildApiConfig({ capabilities }: AdapterManifest): ApiConfig {
  const { messaging, groups, reactions } = capabilities;
  return {
    expiresAt: getServerTime() + DAY,
    defaultReaction: reactions ? { type: 'emoji', emoticon: reactions.defaultEmoji } : undefined,
    maxGroupSize: groups?.maxMembers ?? 0,
    maxMessageLength: typeof messaging.maxLength === 'number' ? messaging.maxLength : messaging.maxLength.base,
    editTimeLimit: messaging.edits?.timeLimitSeconds ?? 0,
    maxForwardedCount: messaging.forwards?.maxBatch ?? DEFAULT_FORWARD_BATCH,
    ratingEDecay: RATING_DECAY,
  };
}

// The UI reads limits and product switches from the app config; every value a manifest can set comes from it
export function buildApiAppConfig(manifest: AdapterManifest): ApiAppConfig {
  const { capabilities, links } = manifest;
  const { tiers, credits } = capabilities;
  return {
    ...DEFAULT_APP_CONFIG,
    ...buildFixedLimits(manifest.limits),
    hash: APP_CONFIG_HASH,
    limits: buildLimitPairs(manifest),
    whitelistedDomains: (links.trustedHosts ?? []).map((host) => host.toLowerCase()),
    arePasskeysAvailable: capabilities.auth.methods.includes('passkey'),
    canDisplayAutoarchiveSetting: capabilities.privacy?.autoArchive,
    isPremiumPurchaseBlocked: !tiers,
    premiumPromoOrder: tiers?.features?.map((feature) => TIER_FEATURE_SECTIONS[feature])
      ?? DEFAULT_APP_CONFIG.premiumPromoOrder,
    starsUsdWithdrawRateX1000: credits?.usdCentsPerThousand,
    starsUsdSellRateX1000: credits?.usdCentsPerThousand,
    stickerMakerHandle: capabilities.stickers?.makerHandle,
  };
}

function buildFixedLimits(limits: Limits = {}) {
  const result: Partial<ApiAppConfig> = {};
  (Object.keys(FIXED_LIMITS) as (keyof typeof FIXED_LIMITS)[]).forEach((key) => {
    if (limits[key] !== undefined) result[FIXED_LIMITS[key]] = limits[key];
  });

  return result;
}

// The base limit and the highest one a tier gives. With no tiers to buy, everyone has the highest default.
function buildLimitPairs({ capabilities, limits = {} }: AdapterManifest): ApiAppConfig['limits'] {
  const declared = { ...limits, messageLength: capabilities.messaging.maxLength };
  const result = { ...DEFAULT_LIMITS };
  (Object.keys(TIERED_LIMITS) as ApiLimitType[]).forEach((type) => {
    const limit = declared[TIERED_LIMITS[type]];
    if (limit === undefined) {
      if (!capabilities.tiers) result[type] = repeat(DEFAULT_LIMITS[type][1]);
    } else if (typeof limit === 'number') {
      result[type] = repeat(toUiLimit(type, limit));
    } else {
      result[type] = [
        toUiLimit(type, limit.base), toUiLimit(type, Math.max(limit.base, ...Object.values(limit.tiers))),
      ];
    }
  });

  return result;
}

// The UI counts uploads in parts
function toUiLimit(type: ApiLimitType, value: number) {
  return type === 'uploadMaxFileparts' ? Math.floor(value / MAX_UPLOAD_FILEPART_SIZE) : value;
}

function repeat(value: number): readonly [number, number] {
  return [value, value];
}

function buildTierLimits({ capabilities, limits = {} }: AdapterManifest): ApiCapabilities['tierLimits'] {
  if (!capabilities.tiers) return undefined;

  const declared = { ...limits, messageLength: capabilities.messaging.maxLength };
  const result: ApiCapabilities['tierLimits'] = {};
  (Object.keys(TIERED_LIMITS) as ApiLimitType[]).forEach((type) => {
    const limit = declared[TIERED_LIMITS[type]];
    if (typeof limit !== 'object') return;

    result[type] = mapValues(limit.tiers, (value) => toUiLimit(type, value));
  });

  return result;
}

// The capabilities the UI gates its entry points on
export function buildApiCapabilities(manifest: AdapterManifest): ApiCapabilities {
  const { capabilities, links, handles } = manifest;
  const { wallet, messaging, privacy, profile } = capabilities;
  const hosts = [new URL(links.webPrefix).hostname, ...(links.hosts ?? [])].map((host) => host.toLowerCase());
  const result: ApiCapabilities = {
    authMethods: capabilities.auth.isHeadless ? [] : capabilities.auth.methods,
    links: {
      webPrefix: links.webPrefix,
      hosts: [...new Set(hosts)],
      paymentSchemes: (wallet?.uriSchemes ?? []).map((scheme) => scheme.toLowerCase()),
      connectionSchemes: (wallet?.connections?.uriSchemes ?? []).map((scheme) => scheme.toLowerCase()),
    },
    handles,
    deletionScopes: messaging.deletion?.scopes,
    canRepeatScheduled: messaging.scheduled?.canRepeat,
    profileFields: profile?.fields,
    privacyKeys: privacy?.keys.map((key) => PRIVACY_KEYS[key]),
    creditsAsset: capabilities.credits?.asset,
    walletCard: wallet?.profileCard,
    walletCurrencies: wallet?.fiatCurrencies,
    walletTermsUrl: wallet?.termsUrl,
    canIssueWalletConnections: wallet?.connections?.canIssue,
    hasSupport: manifest.specialPeers?.support ? true : undefined,
    tierLimits: buildTierLimits(manifest),
  };
  [...API_CAPABILITY_KEYS, ...API_CAPABILITY_PART_KEYS].forEach((key) => {
    if (getByPath(capabilities, key)) result[key] = true;
  });

  return result;
}
