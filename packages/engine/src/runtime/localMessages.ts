// SPDX-License-Identifier: GPL-3.0-only

import type {
  ApiAttachment, ApiAudio, ApiChat, ApiContact, ApiDice, ApiInputReplyInfo, ApiInputRichMessage,
  ApiInputSuggestedPostInfo, ApiMediaTodo, ApiMessage, ApiMessageEntity, ApiMessageForwardInfo, ApiMessagePoll,
  ApiNewMediaTodo, ApiNewPoll, ApiPeer, ApiPollResult, ApiReplyInfo, ApiSticker, ApiStory, ApiStorySkipped, ApiVideo,
} from '../api/types';
import type { ApiMessageAction } from '../api/types/messageActions';
import { ApiMessageEntityTypes, MAIN_THREAD_ID } from '../api/types';

import { LOCAL_MESSAGES_LIMIT } from '../config';
import buildUploadingMedia from '../util/buildUploadingMedia';
import { addTimestampEntities } from '../util/dates/timestamp';
import { getEmojiOnlyCountForMessage } from '../util/emoji/getEmojiOnlyCountForMessage';
import { omitUndefined } from '../util/iteratees';
import { getServerTime } from '../util/serverTime';

// Optimistic messages: what the UI shows between a send and the backend's confirmation. Local ids sit just after
// the chat's last message (`last + n / LOCAL_MESSAGES_LIMIT`), so they sort last and are never integers.

let localMessageCounter = 0;
export function getNextLocalMessageId(lastMessageId = 0) {
  return lastMessageId + (++localMessageCounter / LOCAL_MESSAGES_LIMIT);
}

export function incrementLocalMessageCounter() {
  localMessageCounter++;
}

let currentUserId!: string;

export function setLocalMessageSenderId(userId: string) {
  currentUserId = userId;
}

export function getLocalMessageSenderId() {
  return currentUserId;
}

function buildNewLocalPoll(poll: ApiNewPoll): ApiMessagePoll {
  const resultByOption = poll.correctAnswers?.length
    ? poll.summary.answers.reduce((acc, answer, index) => {
      const isCorrect = poll.correctAnswers?.includes(index);

      acc[answer.option] = {
        option: answer.option,
        votersCount: 0,
        isCorrect: isCorrect ? true : undefined,
      };

      return acc;
    }, {} as Record<string, ApiPollResult>)
    : undefined;

  return {
    mediaType: 'poll',
    summary: poll.summary,
    results: {
      resultByOption,
      solution: poll.solution,
      solutionEntities: poll.solutionEntities,
      solutionMedia: poll.solutionMedia ? buildUploadingMedia(poll.solutionMedia) : undefined,
    },
    attachedMedia: poll.attachedMedia ? buildUploadingMedia(poll.attachedMedia) : undefined,
  };
}

function buildNewLocalTodo(todo: ApiNewMediaTodo): ApiMediaTodo {
  return {
    mediaType: 'todo',
    todo: todo.todo,
  };
}

export function buildLocalMessage({
  chat,
  lastMessageId,
  text,
  entities,
  richMessage,
  replyInfo,
  suggestedPostInfo,
  attachment,
  sticker,
  gif,
  audio,
  poll,
  todo,
  contact,
  groupedId,
  scheduledAt,
  scheduleRepeatPeriod,
  sendAs,
  story,
  isInvertedMedia,
  effectId,
  isPending,
  messagePriceInStars,
  dice,
  action,
}: {
  chat: ApiChat;
  lastMessageId?: number;
  text?: string;
  entities?: ApiMessageEntity[];
  richMessage?: ApiInputRichMessage;
  replyInfo?: ApiInputReplyInfo;
  suggestedPostInfo?: ApiInputSuggestedPostInfo;
  attachment?: ApiAttachment;
  sticker?: ApiSticker;
  gif?: ApiVideo;
  audio?: ApiAudio;
  poll?: ApiNewPoll;
  todo?: ApiNewMediaTodo;
  contact?: ApiContact;
  groupedId?: string;
  scheduledAt?: number;
  scheduleRepeatPeriod?: number;
  sendAs?: ApiPeer;
  story?: ApiStory | ApiStorySkipped;
  isInvertedMedia?: true;
  effectId?: string;
  isPending?: true;
  messagePriceInStars?: number;
  dice?: string;
  action?: ApiMessageAction;
}) {
  const localId = getNextLocalMessageId(lastMessageId);
  const media = attachment && buildUploadingMedia(attachment);
  const isChannel = chat.type === 'chatTypeChannel';

  const resultReplyInfo = replyInfo && buildReplyInfo(replyInfo, chat.isForum);

  const localPoll = poll && buildNewLocalPoll(poll);
  const localTodo = todo && buildNewLocalTodo(todo);

  const localDice = dice ? {
    mediaType: 'dice',
    value: -1,
    emoticon: dice,
  } satisfies ApiDice : undefined;

  const formattedText = text && !dice ? addTimestampEntities(
    { text, entities, emojiOnlyCount: undefined },
  ) : undefined;

  const message = {
    id: localId,
    chatId: chat.id,
    content: omitUndefined({
      text: formattedText,
      richMessage,
      ...media,
      sticker,
      video: gif || media?.video,
      audio: audio || media?.audio,
      contact,
      storyData: story && { mediaType: 'storyData', ...story },
      pollId: localPoll?.summary.id,
      todo: localTodo,
      dice: localDice,
      action,
    }),
    date: scheduledAt || getServerTime(),
    isOutgoing: !isChannel,
    senderId: chat.type !== 'chatTypePrivate' ? (sendAs?.id || currentUserId) : undefined,
    replyInfo: resultReplyInfo,
    suggestedPostInfo,
    ...(groupedId && {
      groupedId,
      ...(media && (media.photo || media.video) && { isInAlbum: true }),
    }),
    ...(scheduledAt && { isScheduled: true }),
    scheduleRepeatPeriod,
    isForwardingAllowed: true,
    isInvertedMedia,
    effectId,
    ...(isPending && { sendingState: 'messageSendingStatePending' }),
    ...(messagePriceInStars && { paidMessageStars: messagePriceInStars }),
  } satisfies ApiMessage;

  const emojiOnlyCount = getEmojiOnlyCountForMessage(message.content, message.groupedId);
  if (emojiOnlyCount && message.content.text) message.content.text.emojiOnlyCount = emojiOnlyCount;

  return {
    message,
    poll: localPoll,
  };
}

export function buildLocalForwardedMessage({
  toChat,
  toThreadId,
  message,
  scheduledAt,
  scheduleRepeatPeriod,
  noAuthors,
  noCaptions,
  privateForwardName,
  isCurrentUserPremium,
  lastMessageId,
  sendAs,
  effectId,
}: {
  toChat: ApiChat;
  toThreadId?: number;
  message: ApiMessage;
  scheduledAt?: number;
  scheduleRepeatPeriod?: number;
  noAuthors?: boolean;
  noCaptions?: boolean;
  privateForwardName?: string;
  isCurrentUserPremium?: boolean;
  lastMessageId?: number;
  sendAs?: ApiPeer;
  effectId?: string;
}): ApiMessage {
  const localId = getNextLocalMessageId(lastMessageId);
  const {
    content,
    chatId: fromChatId,
    groupedId,
    isInAlbum,
    isInvertedMedia,
  } = message;

  const asIncomingInChatWithSelf = (
    toChat.id === currentUserId && (fromChatId !== toChat.id || message.forwardInfo)
  );
  const shouldHideText = Object.keys(content).length > 1 && content.text && noCaptions;
  const shouldDropCustomEmoji = !isCurrentUserPremium;
  const strippedText = content.text?.entities && shouldDropCustomEmoji ? {
    text: content.text.text,
    entities: content.text.entities.filter((entity) => entity.type !== ApiMessageEntityTypes.CustomEmoji),
  } : content.text;
  const textWithTimestamps = strippedText && addTimestampEntities(strippedText);
  const emojiOnlyCount = getEmojiOnlyCountForMessage(content, groupedId);
  if (emojiOnlyCount && textWithTimestamps) textWithTimestamps.emojiOnlyCount = emojiOnlyCount;
  const forwardInfo = buildLocalForwardInfo(message, privateForwardName, noAuthors);

  const updatedContent = {
    ...content,
    text: !shouldHideText ? textWithTimestamps : undefined,
    // A forward is a copy: no queries and no chat state, its shared state and widget id stay (tgw-format.md)
    widget: content.widget ? {
      ...content.widget,
      isCopy: true as const,
      canQuery: undefined,
      canBackgroundQuery: undefined,
      chatData: undefined,
    } : undefined,
  };

  // TODO Prepare reply info between forwarded messages locally, to prevent height jumps
  const isToMainThread = toThreadId === MAIN_THREAD_ID;
  const replyInfo: ApiReplyInfo | undefined = toThreadId && !isToMainThread ? {
    type: 'message',
    replyToMsgId: toThreadId,
    replyToTopId: toThreadId,
    isForumTopic: toChat.isForum || undefined,
  } : undefined;

  return {
    id: localId,
    chatId: toChat.id,
    content: updatedContent,
    date: scheduledAt || getServerTime(),
    scheduleRepeatPeriod,
    isOutgoing: !asIncomingInChatWithSelf && toChat.type !== 'chatTypeChannel',
    senderId: toChat.type !== 'chatTypePrivate' ? (sendAs?.id || currentUserId) : undefined,
    sendingState: 'messageSendingStatePending',
    groupedId,
    isInAlbum,
    isForwardingAllowed: true,
    replyInfo,
    isInvertedMedia,
    effectId,
    forwardInfo,
    ...(toThreadId && toChat?.isForum && { isTopicReply: true }),
    ...(scheduledAt && { isScheduled: true }),
  };
}

function buildLocalForwardInfo(
  message: ApiMessage,
  privateForwardName?: string,
  noAuthors?: boolean,
): ApiMessageForwardInfo | undefined {
  if (noAuthors || message.isOutgoing) return undefined;
  if (message.chatId === currentUserId) return message.forwardInfo;

  const date = message.forwardInfo?.date || message.date;
  if (privateForwardName !== undefined) {
    return {
      date,
      savedDate: message.date,
      isChannelPost: false,
      hiddenUserName: privateForwardName,
    };
  }

  return {
    date,
    savedDate: message.date,
    isChannelPost: false,
    fromChatId: message.chatId,
    fromMessageId: message.id,
    fromId: message.senderId,
    savedFromPeerId: message.chatId,
  };
}

function buildReplyInfo(inputInfo: ApiInputReplyInfo, isForum?: boolean): ApiReplyInfo {
  if (inputInfo.type === 'story') {
    return {
      type: 'story',
      peerId: inputInfo.peerId,
      storyId: inputInfo.storyId,
    };
  }

  if (inputInfo.type === 'ephemeral') {
    return {
      type: 'ephemeral',
      replyToMsgId: inputInfo.replyToMsgId,
    };
  }

  return {
    type: 'message',
    replyToMsgId: inputInfo.replyToMsgId,
    replyToTopId: inputInfo.replyToTopId,
    replyToPeerId: inputInfo.replyToPeerId,
    quoteText: inputInfo.quoteText,
    quoteRich: inputInfo.quoteRich,
    quoteOffset: inputInfo.quoteOffset,
    todoItemId: inputInfo.todoItemId,
    pollOption: inputInfo.pollOption,
    isForumTopic: isForum && inputInfo.replyToTopId ? true : undefined,
    isQuote: inputInfo.quoteText || inputInfo.quoteRich?.length ? true : undefined,
  };
}
