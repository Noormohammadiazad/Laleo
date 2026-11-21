// SPDX-License-Identifier: GPL-3.0-only

import type { AdapterManifest } from '@laleo/protocol';
import { PROTOCOL_VERSION } from '@laleo/protocol';

import { CONNECTION_SCHEME } from './world/connections';
import { CREDITS_ASSET, FIAT_CURRENCIES, PLUS_TIER_ID } from './world/money';
import { PERSON_IDS } from './world/people';
import { CARD_LIMITS } from './world/walletExtras';

const DAY = 86400;

// The memory adapter implements every capability the protocol defines
export const MEMORY_ADAPTER_MANIFEST: AdapterManifest = {
  protocol: 'memory',
  protocolVersion: PROTOCOL_VERSION,
  ordering: 'sequence',
  capabilities: {
    auth: {
      methods: ['qr', 'phone', 'passkey'],
      phone: { codeChannels: ['app'], defaultCountry: 'NL' },
      password: { hasHint: true },
      registration: { fields: ['firstName', 'lastName'] },
      qr: { refreshSeconds: 30 },
    },
    messaging: {
      maxLength: 4096,
      edits: { timeLimitSeconds: 60 * DAY },
      deletion: { scopes: ['self', 'everyone'], memberHistory: true },
      forwards: { maxBatch: 100 },
      pins: true,
      drafts: true,
      scheduled: { canRepeat: true },
      readReceipts: true,
      links: true,
      linkPreviews: true,
      dates: true,
      autoDelete: true,
      sendAs: true,
      noForwards: true,
    },
    selfChat: true,
    groups: { maxMembers: 200 },
    channels: true,
    management: { invites: true, memberTitles: true },
    topics: true,
    comments: { linking: true },
    chatList: {
      pins: true, archive: true, mutes: true, unreadMarks: true,
    },
    presence: true,
    typing: true,
    search: { global: true, publicPosts: true },
    reactions: { defaultEmoji: '❤', moderation: true },
    polls: true,
    todos: true,
    stickers: { search: true, customEmoji: true, makerHandle: 'toolbox_bot' },
    gifs: { search: true },
    folders: { edits: true, tags: true },
    contacts: { edits: true, closeFriends: true, notes: true },
    sessions: { termination: true, lifetime: true, options: true },
    webSessions: true,
    profile: {
      fields: ['name', 'about', 'avatar', 'handle'], birthday: true, channel: true, music: true, handleOrder: true,
    },
    accountPassword: { recoveryEmail: true },
    accountDeletion: true,
    privacy: {
      keys: ['phone', 'findByPhone', 'presence', 'avatar', 'about', 'forwards', 'invites', 'calls', 'peerToPeerCalls',
        'voiceMessages', 'birthday', 'gifts', 'music'],
      autoArchive: true,
      readTime: true,
    },
    blocking: true,
    reporting: true,
    notifications: { contactJoined: true },
    emojiStatus: true,
    wallpapers: { uploads: true },
    recommendations: true,
    stories: {
      posting: true, kept: true, weather: true, stealth: true,
    },
    feed: { recommended: true, interests: true, feedOnly: true },
    calls: { isVideoSupported: true },
    groupCalls: { isVideoSupported: true },
    bots: { inline: true, signIn: true },
    miniApps: { attachments: true },
    widgets: true,
    articles: true,
    statistics: true,
    business: true,
    translation: { chatSwitch: true },
    summaries: true,
    transcription: true,
    assistant: { tones: true, chatStyles: true },
    tiers: {},
    credits: { asset: CREDITS_ASSET, usdCentsPerThousand: 1300 },
    gifts: { acceptance: true },
    payments: { optionKinds: ['balance', 'request', 'card', 'external'] },
    wallet: {
      hasRecoveryPhrase: true,
      backup: true,
      keyRotation: true,
      multiWallet: true,
      collectibles: true,
      connections: { uriSchemes: [CONNECTION_SCHEME], canIssue: true },
      profileCard: CARD_LIMITS,
      profileBalance: true,
      staking: true,
      topUp: true,
      privateMemos: true,
      fiatCurrencies: Object.keys(FIAT_CURRENCIES),
      uriSchemes: ['lightning', 'testcoin'],
    },
  },
  limits: {
    folders: { base: 10, tiers: { [PLUS_TIER_ID]: 20 } },
    bioLength: { base: 70, tiers: { [PLUS_TIER_ID]: 140 } },
    pollAnswers: 12,
  },
  specialPeers: { support: { kind: 'user', id: PERSON_IDS.helperBot } },
  // Reserved test domains: nothing outside the app resolves them
  links: { webPrefix: 'https://laleo.test/', trustedHosts: ['help.laleo.example'] },
  handles: {
    pattern: '[a-z][a-z0-9_]*', minLength: 3, maxLength: 32, minEditableLength: 4, hasDomainHandles: true,
  },
};
