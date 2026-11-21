// SPDX-License-Identifier: GPL-3.0-only

import type {
  CAPABILITY_MEMBERS, CapabilityKey, LaleoAdapter, MessageOrdering, WalletCapability,
} from '@laleo/protocol';

import type { AssetLoader } from './assets';
import type { MemoryState } from './state';
import type { DemoOptions } from './world/tour';

import { createAccountPort, createContactsPort, createPeersPort } from './ports/account';
import { createAuthPort } from './ports/auth';
import { createBotsPort, createMiniAppsPort, createWidgetsPort } from './ports/bots';
import { createChatsPort, createFoldersPort } from './ports/chats';
import { createFeedPort } from './ports/feed';
import { createGroupCallsPort } from './ports/groupCalls';
import { createArticlesPort, createBusinessPort, createStatisticsPort } from './ports/insights';
import {
  createAssistantPort, createSummariesPort, createTranscriptionPort, createTranslationPort,
} from './ports/language';
import { createManagementPort } from './ports/management';
import { createMediaPort } from './ports/media';
import { createMessagesPort } from './ports/messages';
import {
  createCreditsPort, createGiftsPort, createPaymentsPort, createTiersPort, createWalletPort,
} from './ports/money';
import { createPollsPort, createTodosPort } from './ports/polls';
import { createSearchPort } from './ports/search';
import {
  createBlockingPort, createNotificationsPort, createPrivacyPort, createProfilePort, createReportingPort,
} from './ports/settings';
import { createStoriesPort } from './ports/stories';
import { createCallsPort } from './ports/surfaces';
import {
  createGifsPort, createReactionsPort, createStickersPort, createTypingPort,
} from './ports/symbols';
import { createCommentsPort, createTopicsPort } from './ports/topics';
import { createWalletExtras } from './ports/walletExtras';
import { buildTourScript } from './world/tour';
import { omitCapabilities, omitData, omitPorts } from './disabled';
import { MEMORY_ADAPTER_MANIFEST } from './manifest';
import { sortByDateAndId, wrapContext, wrapPort } from './opaqueIds';
import { runScriptEvent, SCRIPT_EVENT_NAMES } from './script';
import { emit, getNow } from './state';
import { buildWorld } from './world';

import { loadAssets } from './assets';

type OptionalCapability = Exclude<CapabilityKey, 'auth' | 'messaging'>;
export type CapabilityPartKey = Exclude<keyof typeof CAPABILITY_MEMBERS, OptionalCapability>
  | `wallet.${keyof WalletCapability}` | 'calls.isVideoSupported' | 'groupCalls.isVideoSupported';

export type MemoryAdapterOptions = {
  // Unix seconds the world's history is written against; defaults to the current time
  epoch?: number;
  // Capabilities to leave out of the manifest, together with their ports and data; also parts of one, such as
  // `messaging.edits` or `wallet.collectibles`
  disabledCapabilities?: (OptionalCapability | CapabilityPartKey)[];
  // `sequence` by default. In the other modes message ids are opaque strings that say nothing about their order.
  ordering?: MessageOrdering;
  loadAsset?: AssetLoader;
  // For visitors rather than tests: a pinned chat shows them around, and people answer what they write
  demo?: DemoOptions;
};

export type MemoryAdapter = LaleoAdapter & {
  // Plays the scripted events of `SCRIPT_EVENT_NAMES`; returns `false` for an unknown name
  runEvent: (name: string) => boolean;
};

export { SCRIPT_EVENT_NAMES };

// A seeded, deterministic backend that lives in memory: two hundred chats with Persian, Arabic and English history,
// generated media, polls, topics, a bot with an app, stories, calls, plans, credits, gifts, checkouts and a wallet with
// four assets, collectibles and keys. Demos, fixtures and tests run the engine against it.
export function createMemoryAdapter(options: MemoryAdapterOptions = {}): MemoryAdapter {
  const { ordering = MEMORY_ADAPTER_MANIFEST.ordering } = options;
  const disabled = new Set<string>(options.disabledCapabilities);
  const manifest = omitCapabilities({ ...MEMORY_ADAPTER_MANIFEST, ordering }, disabled);
  const hasOpaqueIds = ordering !== 'sequence';
  const state: MemoryState = {
    epoch: options.epoch ?? getNow(),
    ordering,
    uploads: new Map(),
    calls: new Map(),
    privateMemos: new Map(),
    webPrefix: manifest.links.webPrefix,
    demo: options.demo,
    blocked: new Map(),
    notifications: { users: {}, groups: {}, channels: {} },
  };

  const folders = createFoldersPort(state);

  function convertIds<T extends object>(port: T) {
    return hasOpaqueIds ? wrapPort(port) : port;
  }

  return omitPorts({
    manifest,

    async start(context) {
      state.context = hasOpaqueIds ? wrapContext(context) : context;
      context.clock.setServerOffset(0);
      emit(state, { type: 'connection', state: 'connecting' });

      await loadAssets(options.loadAsset);
      if (!state.world) {
        state.world = buildWorld(state.epoch, state.demo && buildTourScript(state.demo, state.webPrefix));
        omitData(state.world, disabled);
        if (ordering === 'timestamp') state.world.chats.forEach(sortByDateAndId);
      }

      emit(state, context.session ? { type: 'auth', state: 'ready' } : { type: 'auth', state: 'unauthorized' });
      emit(state, { type: 'connection', state: 'ready' });
    },

    stop() {
      state.context = undefined;
      return Promise.resolve();
    },

    runEvent: (name) => runScriptEvent(state, name),

    auth: createAuthPort(state),
    account: createAccountPort(state),
    peers: createPeersPort(state),
    chats: convertIds(createChatsPort(state)),
    messages: convertIds(createMessagesPort(state)),
    media: createMediaPort(state),
    management: createManagementPort(state),
    topics: convertIds(createTopicsPort(state)),
    comments: convertIds(createCommentsPort(state)),
    search: convertIds(createSearchPort(state)),
    typing: createTypingPort(),
    reactions: convertIds(createReactionsPort(state)),
    polls: convertIds(createPollsPort(state)),
    todos: convertIds(createTodosPort(state)),
    stickers: createStickersPort(state),
    gifs: createGifsPort(),
    folders,
    contacts: createContactsPort(state),
    profile: createProfilePort(state),
    privacy: createPrivacyPort(),
    blocking: createBlockingPort(state),
    reporting: createReportingPort(),
    notifications: createNotificationsPort(state),
    feed: convertIds(createFeedPort(state, folders.list)),
    stories: convertIds(createStoriesPort(state)),
    calls: createCallsPort(state),
    groupCalls: createGroupCallsPort(state),
    bots: convertIds(createBotsPort(state)),
    miniApps: createMiniAppsPort(state),
    widgets: convertIds(createWidgetsPort(state)),
    articles: convertIds(createArticlesPort(state)),
    statistics: convertIds(createStatisticsPort(state)),
    business: convertIds(createBusinessPort(state)),
    translation: createTranslationPort(state),
    summaries: convertIds(createSummariesPort(state)),
    transcription: convertIds(createTranscriptionPort(state)),
    assistant: createAssistantPort(state),
    tiers: createTiersPort(),
    credits: createCreditsPort(state),
    gifts: createGiftsPort(state),
    payments: convertIds(createPaymentsPort(state)),
    wallet: { ...createWalletPort(state), ...createWalletExtras(state) },
  });
}
