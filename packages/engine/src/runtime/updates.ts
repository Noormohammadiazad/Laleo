// SPDX-License-Identifier: GPL-3.0-only

import type { MessageRef, ProtocolUpdate, TypingAction } from '@laleo/protocol';

import type { ApiTypingStatus, ApiUpdateConnectionStateType } from '../api/types';
import type { Runtime } from './runtime';
import { MAIN_THREAD_ID } from '../api/types';

import { ALL_FOLDER_ID, ARCHIVED_FOLDER_ID } from '../config';
import { emitChatEntry } from './methods/chatActions';
import { emitCallParticipants } from './methods/groupCalls';
import { emitStory } from './methods/stories';
import { buildApiProfileWidget } from './normalize/bots';
import { buildApiWalletAppRequest } from './normalize/connections';
import { buildApiCallConnection, buildApiGroupCall } from './normalize/groupCalls';
import { buildApiWritingStyle } from './normalize/language';
import { buildApiCommentsInfo, buildApiDraft, buildApiReactions } from './normalize/messages';
import { buildApiCreditsAmount } from './normalize/money';
import {
  buildApiChat, buildApiChatFolder, buildApiDefaultNotifySettings, buildApiNotifySettings,
  buildApiUser, buildApiUserStatus, buildEngineIds, buildPeerLookup, buildSharedChatFields,
} from './normalize/peers';
import { buildApiPoll } from './normalize/polls';
import { buildApiChatMember } from './normalize/rights';
import { buildApiPhoneCall } from './normalize/surfaces';
import { buildApiWalletBalance, buildApiWalletState, buildApiWalletTransaction } from './normalize/wallet';
import { applyAuthUpdate } from './auth';
import { buildApiMessages, buildApiScheduledMessages, learnReferences } from './messages';
import { buildSessionData, deliverPeers } from './runtime';

const CONNECTION_STATES: Record<'connecting' | 'syncing' | 'ready' | 'offline', ApiUpdateConnectionStateType> = {
  connecting: 'connectionStateConnecting',
  syncing: 'connectionStateConnecting',
  ready: 'connectionStateReady',
  offline: 'connectionStateBroken',
};

type TypingStatusType = Exclude<ApiTypingStatus['type'], 'watchingAnimations'>;

const TYPING_STATUSES: Record<Exclude<TypingAction, 'cancel'>, TypingStatusType> = {
  typing: 'typing',
  recordingVoice: 'recordAudio',
  recordingVideo: 'recordRound',
  uploadingPhoto: 'uploadPhoto',
  uploadingVideo: 'uploadVideo',
  uploadingDocument: 'uploadFile',
  choosingSticker: 'chooseSticker',
};

// Turns one adapter update into the UI's updates
export async function applyProtocolUpdate(runtime: Runtime, update: ProtocolUpdate) {
  const { context, emitUpdate } = runtime;

  switch (update.type) {
    case 'auth':
      await applyAuthUpdate(runtime, update);
      break;

    case 'session':
      runtime.session = update.token;
      if (runtime.isReady || !update.token) {
        const sessionData = update.token ? buildSessionData(update.token) : undefined;
        emitUpdate({ '@type': 'updateSession', sessionData });
      }
      break;

    case 'connection':
      emitUpdate({ '@type': 'updateConnectionState', connectionState: CONNECTION_STATES[update.state] });
      break;

    case 'message.new': {
      deliverPeers(runtime, update.users, update.chats);
      const [message] = await buildApiMessages(runtime, [update.message], { kind: 'latest' });
      if (update.clientId && runtime.outbox.settle(update.clientId, message)) break;

      emitUpdate({
        '@type': 'newMessage', id: message.id, chatId: message.chatId, message,
      });
      break;
    }

    case 'message.pin':
      emitUpdate({
        '@type': 'updatePinnedIds',
        chatId: context.identity.toEngineId(update.chat),
        messageIds: update.ids.map((id) => context.ordering.toOrdinal(update.chat, id)).filter(Boolean),
        isPinned: update.isPinned,
      });
      break;

    case 'chat.clear':
      emitUpdate({ '@type': 'deleteHistory', chatId: context.identity.toEngineId(update.chat) });
      break;

    case 'poll':
      emitUpdate({
        '@type': 'updateMessagePoll', pollId: update.poll.id, pollUpdate: buildApiPoll(context, update.poll),
      });
      break;

    case 'comments': {
      const messageId = context.ordering.toOrdinal(update.message.chat, update.message.id);
      if (!context.capabilities.comments || messageId === undefined) break;

      emitUpdate({
        '@type': 'updateThreadInfo',
        threadInfo: buildApiCommentsInfo(
          context, context.identity.toEngineId(update.message.chat), messageId, update.comments,
        ),
      });
      break;
    }

    case 'chat.writingStyle':
      emitUpdate({
        '@type': 'updateAiChatStyle',
        chatId: context.identity.toEngineId(update.chat),
        style: update.style && buildApiWritingStyle(update.style),
      });
      break;

    case 'draft': {
      const threadId = update.thread !== undefined ? context.threads.toThreadId(update.chat, update.thread)
        : MAIN_THREAD_ID;
      if (threadId === undefined) break;

      if (update.draft) await learnReferences(runtime, update.chat, [update.draft.replyTo]);
      emitUpdate({
        '@type': 'draftMessage',
        chatId: context.identity.toEngineId(update.chat),
        threadId,
        draft: update.draft && buildApiDraft(context, update.chat, update.draft, threadId),
      });
      break;
    }

    case 'scheduled.upsert': {
      const [message] = await buildApiScheduledMessages(runtime, [update.message]);
      if (update.clientId && runtime.outbox.settle(update.clientId, message)) break;

      emitUpdate({
        '@type': 'updateScheduledMessage', id: message.id, chatId: message.chatId, message, isFromNew: true,
      });
      break;
    }

    case 'scheduled.delete':
      emitUpdate({
        '@type': 'deleteScheduledMessages',
        chatId: context.identity.toEngineId(update.chat),
        ids: update.ids.map((id) => context.scheduledOrdering.toOrdinal(update.chat, id)).filter(Boolean),
      });
      break;

    case 'transcription':
      emitUpdate({
        '@type': 'updateTranscribedAudio', transcriptionId: update.id, text: update.text, isPending: update.isPending,
      });
      break;

    case 'message.edit': {
      const [message] = await buildApiMessages(runtime, [update.message]);
      emitUpdate({
        '@type': 'updateMessage', id: message.id, chatId: message.chatId, message, isFull: true,
      });
      break;
    }

    case 'message.delete':
      groupByChat(runtime, update.refs).forEach((ids, chatId) => {
        emitUpdate({ '@type': 'deleteMessages', chatId, ids });
      });
      break;

    case 'chat.upsert': {
      const { ref } = update.chat;
      // The name and picture of a direct chat are the user's, which this update does not carry
      const chat = ref.kind === 'user' ? buildSharedChatFields(context, update.chat)
        : buildApiChat(context, update.chat, buildPeerLookup([]));
      emitUpdate({ '@type': 'updateChat', id: context.identity.toEngineId(ref), chat });
      break;
    }

    case 'chat.added': {
      const id = context.identity.toEngineId(update.entry.chat);
      await emitChatEntry(runtime, update.entry, update);
      emitUpdate({ '@type': 'updateChatJoin', id });
      break;
    }

    case 'chat.removed':
      emitUpdate({ '@type': 'updateChatLeave', id: context.identity.toEngineId(update.chat) });
      break;

    case 'chat.pin':
      emitUpdate({
        '@type': 'updateChatPinned', id: context.identity.toEngineId(update.chat), isPinned: update.isPinned,
      });
      break;

    case 'chat.archive':
      emitUpdate({
        '@type': 'updateChatListType',
        id: context.identity.toEngineId(update.chat),
        folderId: update.isArchived ? ARCHIVED_FOLDER_ID : ALL_FOLDER_ID,
      });
      break;

    case 'chat.notify': {
      const chatId = context.identity.toEngineId(update.chat);
      const settings = buildApiNotifySettings(update.settings);
      const topicId = update.thread !== undefined ? context.threads.toThreadId(update.chat, update.thread) : undefined;
      emitUpdate(topicId !== undefined ? {
        '@type': 'updateTopicNotifySettings', chatId, topicId, settings,
      } : { '@type': 'updateChatNotifySettings', chatId, settings });
      break;
    }

    case 'chat.unreadMark':
      emitUpdate({
        '@type': 'updateThreadReadState',
        chatId: context.identity.toEngineId(update.chat),
        threadId: MAIN_THREAD_ID,
        readState: { hasUnreadMark: update.isMarked },
      });
      break;

    case 'chat.member': {
      deliverPeers(runtime, update.users);
      emitUpdate({
        '@type': 'updateChatMembers',
        id: context.identity.toEngineId(update.chat),
        addedMember: buildApiChatMember(context, update.member),
      });
      break;
    }

    case 'chat.memberLeft':
      emitUpdate({
        '@type': 'updateChatMembers',
        id: context.identity.toEngineId(update.chat),
        deletedMemberId: context.identity.toEngineId(update.user),
      });
      break;

    case 'chat.requests':
      emitUpdate({
        '@type': 'updatePendingJoinRequests',
        chatId: context.identity.toEngineId(update.chat),
        recentRequesterIds: buildEngineIds(context, update.users),
        requestsPending: update.total,
      });
      break;

    case 'topic.upsert': {
      const { chat, topic } = update;
      if (!context.capabilities.topics) break;

      deliverPeers(runtime, update.users);
      const topicId = context.threads.toThreadId(chat, topic.id);
      // The UI loads the topic with its last message and read state
      if (topicId !== undefined) {
        emitUpdate({ '@type': 'updateTopic', chatId: context.identity.toEngineId(chat), topicId });
      }
      break;
    }

    case 'topic.delete':
      emitUpdate({ '@type': 'updateTopics', chatId: context.identity.toEngineId(update.chat) });
      break;

    case 'folders': {
      await runtime.folderCreation;
      const folders = update.folders.map((folder) => buildApiChatFolder(
        context, Number(runtime.folderIds.toRaw(folder.id)), folder,
      ));
      const orderedIds = folders.map(({ id }) => id);
      runtime.deliveredFolderIds.filter((id) => !orderedIds.includes(id)).forEach((id) => {
        emitUpdate({ '@type': 'updateChatFolder', id, folder: undefined });
      });
      folders.forEach((folder) => emitUpdate({ '@type': 'updateChatFolder', id: folder.id, folder }));
      emitUpdate({ '@type': 'updateChatFoldersOrder', orderedIds: [ALL_FOLDER_ID, ...orderedIds] });
      runtime.deliveredFolderIds = orderedIds;
      break;
    }

    case 'notifications':
      emitUpdate({
        '@type': 'updateDefaultNotifySettings',
        peerType: update.kind,
        settings: buildApiDefaultNotifySettings(update.settings),
      });
      break;

    case 'peer.block':
      emitUpdate({
        '@type': 'updatePeerBlocked', id: context.identity.toEngineId(update.peer), isBlocked: update.isBlocked,
      });
      break;

    case 'chat.invalidate':
      emitUpdate({ '@type': 'resetMessages', id: context.identity.toEngineId(update.chat) });
      break;

    case 'resync':
      emitUpdate({ '@type': 'requestSync' });
      break;

    case 'profileWidget':
      emitUpdate({
        '@type': 'updateBotProfileWidget',
        botId: context.identity.toEngineId(update.bot),
        widget: update.widget && buildApiProfileWidget(update.widget),
      });
      break;
    case 'user.upsert': {
      const user = buildApiUser(context, update.user);
      emitUpdate({ '@type': 'updateUser', id: user.id, user });
      if (update.user.presence && context.capabilities.presence) {
        emitUpdate({ '@type': 'updateUserStatus', userId: user.id, status: buildApiUserStatus(update.user.presence) });
      }
      break;
    }

    case 'presence':
      if (!context.capabilities.presence) break;

      emitUpdate({
        '@type': 'updateUserStatus',
        userId: context.identity.toEngineId(update.user),
        status: buildApiUserStatus(update.presence),
      });
      break;

    case 'typing':
      if (!context.capabilities.typing) break;

      emitUpdate({
        '@type': 'updateChatTypingStatus',
        id: context.identity.toEngineId(update.chat),
        threadId: update.thread !== undefined ? context.threads.toThreadId(update.chat, update.thread) : undefined,
        peerId: context.identity.toEngineId(update.user),
        typingStatus: update.action === 'cancel' ? undefined : {
          type: TYPING_STATUSES[update.action], timestamp: Date.now(),
        },
      });
      break;

    case 'read': {
      await learnReferences(runtime, update.chat, [update.upTo]);
      const lastReadId = context.ordering.toOrdinal(update.chat, update.upTo);
      const threadId = update.thread !== undefined ? context.threads.toThreadId(update.chat, update.thread)
        : MAIN_THREAD_ID;
      if (lastReadId === undefined || threadId === undefined) break;

      emitUpdate({
        '@type': 'updateThreadReadState',
        chatId: context.identity.toEngineId(update.chat),
        threadId,
        readState: update.box === 'inbox' ? {
          lastReadInboxMessageId: lastReadId, unreadCount: update.unreadCount,
        } : {
          lastReadOutboxMessageId: lastReadId,
        },
      });
      break;
    }

    case 'reactions': {
      const messageId = context.ordering.toOrdinal(update.message.chat, update.message.id);
      if (!context.capabilities.reactions || messageId === undefined) break;

      emitUpdate({
        '@type': 'updateMessageReactions',
        chatId: context.identity.toEngineId(update.message.chat),
        id: messageId,
        reactions: buildApiReactions(context, update.reactions),
      });
      break;
    }

    case 'call':
      emitUpdate({ '@type': 'updatePhoneCall', call: buildApiPhoneCall(context, update.call) });
      break;

    case 'call.signal':
      emitUpdate({ '@type': 'updatePhoneCallSignalingData', callId: update.callId, data: update.payload });
      break;

    case 'groupCall':
      emitUpdate({ '@type': 'updateGroupCall', call: buildApiGroupCall(context, update.call) });
      emitUpdate({
        '@type': 'updateGroupCallChatId',
        chatId: context.identity.toEngineId(update.call.chat),
        call: { id: update.call.isEnded ? undefined : update.call.id },
      });
      break;

    case 'groupCall.participants':
      deliverPeers(runtime, update.users);
      emitCallParticipants(runtime, update.callId, update.participants);
      break;

    case 'groupCall.connection':
      emitUpdate({
        '@type': 'updateGroupCallConnection',
        data: buildApiCallConnection(update.connection),
        presentation: Boolean(update.isScreen),
      });
      break;

    case 'app.done':
      emitUpdate({ '@type': 'updateWebViewResultSent', queryId: update.sessionId });
      break;

    case 'story.upsert':
      await emitStory(runtime, context.identity.toEngineId(update.peer), update.story);
      break;

    case 'credits.balance':
      emitUpdate({
        '@type': 'updateStarsBalance',
        balance: buildApiCreditsAmount(update.balance, context.capabilities.credits?.asset.decimals ?? 0),
      });
      break;

    case 'wallet.balance':
      emitUpdate({ '@type': 'updateWalletBalance', balance: buildApiWalletBalance(update.balance) });
      break;

    case 'wallet.transaction':
      emitUpdate({
        '@type': 'updateWalletTransaction', transaction: buildApiWalletTransaction(context, update.transaction),
      });
      break;

    case 'wallet.state':
      emitUpdate({ '@type': 'updateWalletState', wallet: buildApiWalletState(update.state) });
      break;

    case 'wallet.staking':
      emitUpdate({ '@type': 'updateWalletStaking' });
      break;

    case 'wallet.collectibles':
      emitUpdate({ '@type': 'updateWalletCollectibles' });
      break;

    case 'wallet.request':
      emitUpdate({ '@type': 'updateWalletAppRequest', request: buildApiWalletAppRequest(context, update.request) });
      break;

    case 'wallet.connections':
      emitUpdate({ '@type': 'updateWalletConnections' });
      break;

    case 'checkout':
      emitUpdate({ '@type': 'updateCheckout', checkoutId: update.checkoutId, status: update.status });
      break;
  }
}

function groupByChat({ context }: Runtime, refs: MessageRef[]) {
  const byChat = new Map<string, number[]>();
  refs.forEach(({ chat, id }) => {
    // The UI cannot show a message the runtime has never learned about
    const ordinal = context.ordering.toOrdinal(chat, id);
    if (ordinal === undefined) return;

    const chatId = context.identity.toEngineId(chat);
    byChat.set(chatId, [...(byChat.get(chatId) || []), ordinal]);
  });

  return byChat;
}
