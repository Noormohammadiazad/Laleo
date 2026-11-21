// SPDX-License-Identifier: GPL-3.0-only

import type {
  AppLaunch, AppSource, AppTheme, AttachedApp, SignInRequest, WidgetSource,
} from '@laleo/protocol';
import { isProtocolError } from '@laleo/protocol';

import type { BotWidgetQueryAnswer } from '../../api/engine/methods';
import type {
  ApiAttachBot, ApiAttachMenuPeerType, ApiPeer, ApiThemeParameters, ApiUrlAuthResult, ApiUser,
} from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';
import { MAIN_THREAD_ID } from '../../api/types';

import { getServerTime } from '../../util/serverTime';
import { reportError, withErrorReports } from '../errors';
import { buildApiInlineResult } from '../normalize/bots';
import { buildApiDocument, buildApiPhoto } from '../normalize/media';
import { buildApiUser, buildEngineIds } from '../normalize/peers';
import {
  buildDeliveredUsers, deliverPeers, requirePeerRef, requireThread, requireUserRef,
} from '../runtime';
import { requireMessage } from './messageActions';

const ALL_CHAT_KINDS = ['ownChat', 'users', 'bots', 'groups', 'channels'] as const;
const PEER_TYPES_BY_KIND: Record<typeof ALL_CHAT_KINDS[number], ApiAttachMenuPeerType[]> = {
  ownChat: ['self'], users: ['users'], bots: ['bots'], groups: ['chats', 'groups'], channels: ['channels'],
};
const POPULAR_APPS_LIMIT = 50;
// The UI asks again for the same text after this many seconds
const INLINE_CACHE_SECONDS = 60;
const ATTACH_ICON_NAME = 'default_static';
const SVG_MIME_TYPE = 'image/svg+xml';
const LIST_HASH = '1';

// Bots, their mini apps and the widgets in their messages
export const BOT_METHODS = {
  async fetchInlineBotResults(runtime, {
    bot, chat, query, offset,
  }) {
    const { context, adapter } = runtime;
    const result = await adapter.bots?.inline?.(requireUserRef(runtime, bot.id), {
      chat: requirePeerRef(runtime, chat.id), text: query, cursor: offset || undefined,
    });
    if (!result) return undefined;

    deliverPeers(runtime, result.users);
    const { action, queryId } = result;
    return {
      isGallery: Boolean(result.isGallery),
      help: bot.botPlaceholder,
      nextOffset: result.next,
      switchPm: action && 'startParam' in action ? action : undefined,
      switchWebview: action && 'appUrl' in action ? { text: action.text, url: action.appUrl } : undefined,
      results: result.items.map((item) => buildApiInlineResult(context, queryId, item, getServerTime())),
      cacheTime: INLINE_CACHE_SECONDS,
    };
  },

  async fetchBotApp(runtime, { bot, appName }) {
    const { context, adapter } = runtime;
    const app = await adapter.miniApps?.named?.(requireUserRef(runtime, bot.id), appName);
    return app && {
      id: `${bot.id}/${app.name}`,
      shortName: app.name,
      title: app.title,
      description: app.description ?? '',
      photo: app.cover && buildApiPhoto(context, app.cover.ref, app.cover.width, app.cover.height, 0),
      shouldRequestWriteAccess: app.isMessageAccessRequested,
    };
  },

  async fetchPopularAppBots(runtime, { offset, limit = POPULAR_APPS_LIMIT }) {
    const page = await runtime.adapter.miniApps?.popular?.({ cursor: offset || undefined, limit });
    if (!page) return undefined;

    deliverPeers(runtime, page.users, page.chats);
    return { peerIds: buildEngineIds(runtime.context, page.items), nextOffset: page.next };
  },

  async fetchBotCanSendMessage(runtime, { bot }) {
    const { miniApps } = runtime.adapter;
    // A backend without this permission lets bots write as they like
    return miniApps?.canMessage ? miniApps.canMessage(requireUserRef(runtime, bot.id)) : true;
  },

  async loadAttachBots(runtime) {
    const attachments = runtime.adapter.miniApps?.attachments;
    if (!attachments) return undefined;

    const { apps, users } = await attachments.list();
    deliverPeers(runtime, users);
    const bots = apps.map((app) => buildApiAttachBot(runtime, app));
    return { hash: LIST_HASH, bots: Object.fromEntries(bots.map((bot) => [bot.id, bot])) };
  },

  async loadAttachBot(runtime, { bot }) {
    const { apps } = await runtime.adapter.miniApps?.attachments?.list() || {};
    const app = apps?.find((attached) => runtime.context.identity.toEngineId(attached.bot) === bot.id);
    return app && { bot: buildApiAttachBot(runtime, app) };
  },

  // Expected to fail once the session is over, which the app learns from the answer
  async prolongWebView(runtime, { bot, queryId }) {
    try {
      await runtime.adapter.miniApps?.keepAlive?.(requireUserRef(runtime, bot.id), queryId);
      return true;
    } catch {
      return undefined;
    }
  },

  // The app gets the error of its own request
  async invokeWebViewCustomMethod(runtime, { bot, customMethod, parameters }) {
    try {
      const result = await runtime.adapter.miniApps?.invoke?.(
        requireUserRef(runtime, bot.id), customMethod, parameters,
      );
      return result !== undefined ? { result: JSON.parse(result) as object } : { error: 'UNSUPPORTED' };
    } catch (err) {
      return { error: isProtocolError(err) ? err.code : 'FAILED' };
    }
  },

  // The app asks to save a file from an address of its own; the user confirms it with the name and the host
  checkBotDownloadFileParams: () => Promise.resolve(true as const),

  async fetchBotWidgetQueryAnswer(runtime, { chat, messageId, data }): Promise<BotWidgetQueryAnswer> {
    try {
      const result = await runtime.adapter.widgets?.query(buildWidgetSource(runtime, chat, messageId), data);
      return result !== undefined ? { result } : { error: 'TIMEOUT' };
    } catch (err) {
      return { error: isProtocolError(err) && err.code === 'RATE_LIMITED' ? 'RATE_LIMITED' : 'FAILED' };
    }
  },

  async fetchWidgetPublicData(runtime, { chat, messageId }) {
    const result = await runtime.adapter.widgets?.sharedData?.(requireMessage(runtime, chat, messageId));
    return result && { period: result.refreshSeconds, data: result.data, hash: result.data };
  },

  async fetchBotProfileWidgetPublicData(runtime, { bot }) {
    const result = await runtime.adapter.widgets?.sharedData?.(buildWidgetSource(runtime, bot));
    return result && { period: result.refreshSeconds, data: result.data, hash: result.data };
  },

  async checkUrlAuthMatchCode() {
    return Promise.resolve({ type: 'default' });
  },

  ...withErrorReports({
    async startBot(runtime, { bot, peer, startParam }) {
      const isInOwnChat = !peer || peer.id === bot.id;
      await runtime.adapter.bots?.start(requireUserRef(runtime, bot.id), {
        chat: isInOwnChat ? undefined : requirePeerRef(runtime, peer.id), param: startParam || undefined,
      });
      return true as const;
    },

    async addBotToChat(runtime, chat, bot) {
      const { missing } = await runtime.adapter.management?.addMembers(
        requirePeerRef(runtime, chat.id), [requireUserRef(runtime, bot.id)],
      ) || {};
      return buildEngineIds(runtime.context, missing).map((id) => ({ id }));
    },

    async answerCallbackButton(runtime, { chatId, messageId, data = '' }) {
      const answer = await runtime.adapter.bots?.press(requireMessage(runtime, { id: chatId }, messageId), data);
      return answer && { message: answer.text, alert: answer.isAlert, url: answer.url };
    },

    async sendInlineBotResult(runtime, {
      chat, replyInfo, resultId, queryId,
    }) {
      const ref = requirePeerRef(runtime, chat.id);
      const { replyToMsgId = undefined, replyToTopId = undefined } = replyInfo || {};
      await runtime.adapter.bots?.sendInlineResult?.({
        chat: ref,
        thread: requireThread(runtime, ref, replyToTopId ?? MAIN_THREAD_ID),
        clientId: runtime.outbox.createClientId(),
        queryId,
        resultId,
        replyTo: replyToMsgId !== undefined ? runtime.context.ordering.toNativeId(ref, replyToMsgId) : undefined,
      });
      return { isSent: true };
    },

    async sendBotRequestedPeer(runtime, {
      chat, messageId, buttonId, requestedPeers,
    }) {
      await runtime.adapter.bots?.sharePeers?.(requireMessage(runtime, chat, messageId), {
        buttonId, peers: requestedPeers.map(({ id }) => requirePeerRef(runtime, id)),
      });
      return true as const;
    },

    async allowBotSendMessages(runtime, { bot }) {
      await runtime.adapter.miniApps?.allowMessages?.(requireUserRef(runtime, bot.id));
      return true as const;
    },

    async toggleAttachBot(runtime, { bot, isEnabled }) {
      await runtime.adapter.miniApps?.attachments?.setAttached(requireUserRef(runtime, bot.id), isEnabled);
      runtime.emitUpdate({ '@type': 'updateAttachMenuBots' });
      return true;
    },

    async sendWebViewData(runtime, { bot, buttonText, data }) {
      await runtime.adapter.miniApps?.sendData?.(requireUserRef(runtime, bot.id), { buttonText, data });
    },

    // From a button of the keyboard, the results of an inline query or the main menu
    async requestSimpleWebView(runtime, {
      bot, url, theme, startParam,
    }) {
      const launch = await openApp(runtime, bot, {
        source: url ? { type: 'button', url, isKeyboard: true } : { type: 'main' }, theme, startParam,
      });
      return launch && { url: launch.url, isSameOrigin: undefined };
    },

    async requestWebView(runtime, {
      peer, bot, url, theme, startParam, isFromBotMenu,
    }) {
      const buttonSource: AppSource = url ? { type: 'button', url } : { type: 'attachment' };
      const launch = await openApp(runtime, bot, {
        source: isFromBotMenu ? { type: 'menu' } : buttonSource, peer, theme, startParam,
      });
      return launch && {
        url: launch.url, queryId: launch.sessionId, isFullScreen: Boolean(launch.isFullscreen), isSameOrigin: undefined,
      };
    },

    async requestMainWebView(runtime, {
      peer, bot, theme, startParam,
    }) {
      const launch = await openApp(runtime, bot, {
        source: { type: 'main' }, peer, theme, startParam,
      });
      return launch && {
        url: launch.url, queryId: launch.sessionId, isFullscreen: Boolean(launch.isFullscreen), isSameOrigin: undefined,
      };
    },

    async requestAppWebView(runtime, {
      peer, app, theme, startParam, isWriteAllowed,
    }) {
      const launch = await openApp(runtime, { id: app.id.slice(0, app.id.lastIndexOf('/')) }, {
        source: { type: 'named', name: app.shortName }, peer, theme, startParam, canMessage: isWriteAllowed,
      });
      return launch && { url: launch.url, isFullscreen: Boolean(launch.isFullscreen), isSameOrigin: undefined };
    },

    requestBotUrlAuth: (runtime, { chat, messageId, buttonId }) => (
      requestSignIn(runtime, { message: requireMessage(runtime, chat, messageId), buttonId })
    ),

    requestLinkUrlAuth: (runtime, { url }) => requestSignIn(runtime, { url }),

    acceptBotUrlAuth: (runtime, {
      chat, messageId, buttonId, isWriteAllowed, wasPhoneShared,
    }) => acceptSignIn(runtime, { message: requireMessage(runtime, chat, messageId), buttonId }, {
      canMessage: isWriteAllowed, canSharePhone: wasPhoneShared,
    }),

    acceptLinkUrlAuth: (runtime, { url, isWriteAllowed, wasPhoneShared }) => (
      acceptSignIn(runtime, { url }, { canMessage: isWriteAllowed, canSharePhone: wasPhoneShared })
    ),

    async declineUrlAuth(runtime, { url }) {
      await runtime.adapter.bots?.signIn?.decline?.({ url });
      return true as const;
    },
  } satisfies RuntimeMethods),
} satisfies RuntimeMethods;

async function openApp(runtime: Runtime, bot: Pick<ApiUser, 'id'>, {
  source, peer, theme, startParam, canMessage,
}: {
  source: AppSource; peer?: ApiPeer; theme?: ApiThemeParameters; startParam?: string; canMessage?: boolean;
}): Promise<AppLaunch | undefined> {
  return runtime.adapter.miniApps?.open(requireUserRef(runtime, bot.id), {
    source,
    chat: peer && requirePeerRef(runtime, peer.id),
    startParam: startParam || undefined,
    theme: theme && buildAppTheme(theme),
    canMessage,
  });
}

function buildAppTheme(theme: ApiThemeParameters): AppTheme {
  return {
    background: theme.bg_color,
    secondaryBackground: theme.secondary_bg_color,
    sectionBackground: theme.section_bg_color,
    headerBackground: theme.header_bg_color,
    separator: theme.section_separator_color,
    text: theme.text_color,
    hint: theme.hint_color,
    subtitle: theme.subtitle_text_color,
    sectionHeader: theme.section_header_text_color,
    link: theme.link_color,
    accent: theme.accent_text_color,
    button: theme.button_color,
    buttonText: theme.button_text_color,
    destructive: theme.destructive_text_color,
  };
}

function buildApiAttachBot(runtime: Runtime, app: AttachedApp): ApiAttachBot {
  return {
    id: runtime.context.identity.toEngineId(app.bot),
    shortName: app.name,
    isForAttachMenu: true,
    attachMenuPeerTypes: (app.chatKinds || ALL_CHAT_KINDS).flatMap((kind) => PEER_TYPES_BY_KIND[kind]),
    isForSideMenu: true,
    isInactive: app.isInactive,
    icons: app.icon !== undefined ? [{
      name: ATTACH_ICON_NAME,
      document: buildApiDocument(runtime.context, {
        type: 'document', ref: app.icon, fileName: app.name, size: 0, mimeType: SVG_MIME_TYPE,
      }),
    }] : [],
  };
}

async function requestSignIn(runtime: Runtime, request: SignInRequest): Promise<ApiUrlAuthResult | undefined> {
  const result = await runtime.adapter.bots?.signIn?.request(request);
  if (!result) return undefined;
  if (result.type === 'open') return { type: 'accepted', url: result.url };

  const [bot] = result.bot ? await runtime.adapter.peers.users([result.bot]) : [];
  const { selfRef } = runtime.context;
  const [self] = !bot && selfRef ? await runtime.adapter.peers.users([selfRef]) : [];
  const user = bot || self;
  if (!user) return { type: 'default' };

  buildDeliveredUsers(runtime, [user]);
  return {
    type: 'request',
    domain: result.domain,
    bot: buildApiUser(runtime.context, user),
    shouldRequestWriteAccess: result.canMessage,
    shouldRequestPhoneNumber: result.canSharePhone,
  };
}

async function acceptSignIn(
  runtime: Runtime, request: SignInRequest, grant: { canMessage?: boolean; canSharePhone?: boolean },
): Promise<ApiUrlAuthResult | undefined> {
  try {
    const result = await runtime.adapter.bots?.signIn?.accept(request, grant);
    return result && { type: 'accepted', url: result.url };
  } catch (err) {
    if (isProtocolError(err) && err.code === 'EXPIRED') return { type: 'expired' };
    reportError(runtime, err);
    return undefined;
  }
}

function buildWidgetSource(runtime: Runtime, { id }: Pick<ApiPeer, 'id'>, messageId?: number): WidgetSource {
  return messageId !== undefined ? requireMessage(runtime, { id }, messageId) : { bot: requireUserRef(runtime, id) };
}
