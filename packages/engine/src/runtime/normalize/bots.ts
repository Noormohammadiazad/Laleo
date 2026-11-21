// SPDX-License-Identifier: GPL-3.0-only

import type {
  BotInfo, BotKeyboard, InlineAction, InlineButton, InlineResult, KeyboardAction, ProfileWidget, ProtocolMedia, UserRef,
  Widget,
} from '@laleo/protocol';

import type {
  ApiBotInfo, ApiBotInlineMediaResult, ApiBotProfileWidget, ApiInlineButtonAction, ApiKeyboardButtons, ApiMessage,
  ApiReplyButtonAction, ApiWidget,
} from '../../api/types';
import type { NormalizeContext } from './context';

import { compact } from '../../util/iteratees';
import { buildApiMediaContent } from './media';
import { buildApiFormattedText } from './text';

// Buttons whose action needs a capability the backend lacks are left out
export function buildApiInlineButtons(
  context: NormalizeContext, rows: InlineButton[][],
): ApiKeyboardButtons | undefined {
  const buttons = rows.map((row) => compact(row.map(({ text, style, action: protocolAction }) => {
    const action = buildApiInlineAction(context, protocolAction);
    return action && { text, style: style && { type: style }, action };
  }))).filter((row) => row.length);
  return buttons.length ? buttons : undefined;
}

function buildApiInlineAction(context: NormalizeContext, action: InlineAction): ApiInlineButtonAction | undefined {
  switch (action.type) {
    case 'url':
      return { type: 'url', url: action.url };
    case 'callback':
      return { type: 'callback', data: action.payload };
    case 'app':
      return context.capabilities.miniApps ? { type: 'webView', url: action.url } : undefined;
    case 'inlineQuery':
      return context.capabilities.bots?.inline
        ? { type: 'switchBotInline', query: action.text, isSamePeer: action.isSameChat } : undefined;
    case 'profile':
      return { type: 'userProfile', userId: context.identity.toEngineId(action.user) };
    case 'copy':
      return { type: 'copy', copyText: action.text };
    case 'pay':
      return { type: 'buy' };
    case 'signIn':
      return context.capabilities.bots?.signIn
        ? { type: 'urlAuth', url: action.url, buttonId: action.id } : undefined;
  }
}

export function buildApiKeyboardFields(context: NormalizeContext, keyboard: BotKeyboard): Partial<ApiMessage> {
  if ('isRemoved' in keyboard) return { shouldHideKeyboardButtons: true };

  return {
    keyboardButtons: keyboard.rows.map((row) => compact(row.map(({ text, style, action: protocolAction }) => {
      const action = buildApiKeyboardAction(context, protocolAction);
      return action && { text, style: style && { type: style }, action };
    }))).filter((row) => row.length),
    keyboardPlaceholder: keyboard.placeholder,
    isKeyboardSingleUse: keyboard.isOneTime,
  };
}

function buildApiKeyboardAction(
  { capabilities }: NormalizeContext, action: KeyboardAction,
): ApiReplyButtonAction | undefined {
  switch (action.type) {
    case 'text':
      return { type: 'command' };
    case 'sharePhone':
      return { type: 'requestPhone' };
    case 'createPoll':
      return capabilities.polls ? { type: 'requestPoll', isQuiz: action.isQuiz } : undefined;
    case 'sharePeers':
      return {
        type: 'requestPeer', buttonId: action.id, maxQuantity: action.maxCount, peerType: { type: action.kind },
      };
    case 'app':
      return capabilities.miniApps ? { type: 'simpleWebView', url: action.url } : undefined;
  }
}

export function buildApiBotInfo(context: NormalizeContext, bot: UserRef, info: BotInfo): ApiBotInfo {
  const botId = context.identity.toEngineId(bot);
  const { menuApp } = info;
  return {
    botId,
    description: info.description,
    commands: info.commands?.map(({ command, description }) => ({ botId, command, description })),
    menuButton: menuApp && context.capabilities.miniApps
      ? { type: 'webApp', text: menuApp.title, url: menuApp.url } : { type: 'commands' },
    privacyPolicyUrl: info.privacyPolicyUrl,
  };
}

export function buildApiInlineResult(
  context: NormalizeContext, queryId: string, result: InlineResult, date: number,
): ApiBotInlineMediaResult {
  const { media, thumbnail } = result;
  const content = media && buildApiMediaContent(context, media, date);
  const preview = thumbnail && buildApiMediaContent(context, thumbnail, date).photo;
  return {
    id: result.id,
    queryId,
    type: getInlineResultType(media),
    title: result.title,
    description: result.description,
    sticker: content?.sticker,
    document: content?.document,
    photo: content?.photo || preview,
    gif: content?.video,
    audio: content?.audio,
    sendMessage: {
      content: { ...content, text: result.text && buildApiFormattedText(context, result.text) },
    },
  };
}

function getInlineResultType(media?: ProtocolMedia) {
  if (!media) return 'article';
  if (media.type === 'video' && media.isGif) return 'gif';
  return media.type === 'document' ? 'file' : media.type;
}

export function buildApiWidget(widget: Widget): ApiWidget {
  return {
    mediaType: 'widget',
    widgetId: widget.id,
    html: widget.html,
    width: widget.width,
    height: widget.height,
    canQuery: widget.canQuery,
    canBackgroundQuery: widget.canQueryInBackground,
    chatData: widget.chatData,
    publicData: widget.sharedData,
    publicDataHash: widget.sharedData,
  };
}

export function buildApiProfileWidget(widget: ProfileWidget): ApiBotProfileWidget {
  return {
    html: widget.html,
    canQuery: widget.canQuery,
    canBackgroundQuery: widget.canQueryInBackground,
    chatData: widget.chatData,
    publicData: widget.sharedData,
    publicDataHash: widget.sharedData,
  };
}
