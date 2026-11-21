// SPDX-License-Identifier: GPL-3.0-only

import type {
  CommentsSummary, PeerRef, ProtocolMessage, ProtocolReaction, ReactionSummary, ReadState, SavedDraft,
} from '@laleo/protocol';

import type {
  ApiCommentsInfo, ApiDraft, ApiMessage, ApiMessageForwardInfo, ApiReaction, ApiReactions, ApiReplyInfo, MediaContent,
} from '../../api/types';
import type { ThreadReadState } from '../../types';
import type { NormalizeContext } from './context';
import { MAIN_THREAD_ID } from '../../api/types';

import { GENERAL_TOPIC_ID } from '../../config';
import { getEmojiOnlyCountForMessage } from '../../util/emoji/getEmojiOnlyCountForMessage';
import { parseSequenceId } from '../ordering';
import { buildApiArticle, buildApiWebPage, buildApiWebPageId } from './articles';
import { buildApiInlineButtons, buildApiKeyboardFields, buildApiWidget } from './bots';
import { buildApiMessageAction } from './events';
import { buildApiMediaContent } from './media';
import { buildApiAmount } from './money';
import { buildApiPoll, buildApiTodo } from './polls';
import { buildApiFormattedText } from './text';

// The order index must know the message already, see `buildApiMessages`. `isScheduled` marks messages of the scheduled
// list, whose ids are of another space.
export function buildApiMessage(
  context: NormalizeContext, message: ProtocolMessage, isScheduled?: true,
): ApiMessage {
  const { capabilities, identity, ordering } = context;
  const { ref: { chat, id } } = message;
  const isBroadcastPost = message.sender?.kind === 'channel';

  return {
    id: (isScheduled ? context.scheduledOrdering : ordering).toOrdinal(chat, id)!,
    chatId: identity.toEngineId(chat),
    date: message.date,
    isOutgoing: Boolean(message.isOutgoing),
    senderId: message.sender && identity.toEngineId(message.sender),
    content: buildContent(context, message),
    replyInfo: buildReplyInfo(context, message),
    forwardInfo: message.forward && buildForwardInfo(context, message),
    viaBotId: message.viaBot && identity.toEngineId(message.viaBot),
    postAuthorTitle: isBroadcastPost ? message.authorTitle : undefined,
    fromRank: !isBroadcastPost ? message.authorTitle : undefined,
    groupedId: message.albumId,
    isInAlbum: message.albumId !== undefined ? true : undefined,
    isEdited: message.editedAt !== undefined ? true : undefined,
    editDate: message.editedAt,
    isPinned: message.isPinned,
    isMentioned: message.isMentioned,
    hasUnreadMention: message.hasUnreadMention,
    reactions: capabilities.reactions && message.reactions
      ? buildApiReactions(context, message.reactions) : undefined,
    areReactionsPossible: message.event && message.reactions && capabilities.reactions ? true : undefined,
    viewsCount: message.viewCount,
    summaryLanguageCode: capabilities.summaries ? message.summaryLanguage : undefined,
    forwardsCount: message.shareCount,
    hasComments: capabilities.comments && message.comments ? true : undefined,
    isForwardingAllowed: message.isForwardingRestricted ? undefined : true,
    isSilent: message.isSilent,
    isScheduled,
    ttlPeriod: capabilities.messaging.autoDelete ? message.autoDeleteSeconds : undefined,
    scheduleRepeatPeriod: message.repeatSeconds,
    inlineButtons: capabilities.bots && message.buttons && buildApiInlineButtons(context, message.buttons),
    ...(capabilities.bots && message.keyboard && buildApiKeyboardFields(context, message.keyboard)),
  };
}

function buildContent(context: NormalizeContext, message: ProtocolMessage): MediaContent {
  const { capabilities } = context;
  const {
    text, media, payment, walletRequest, poll, todo, article, linkPreview, widget, event,
  } = message;
  const content: MediaContent = {
    ...(media && !event && buildApiMediaContent(context, media, message.date)),
    // An empty text would show as a message that the app cannot display
    text: text?.text ? buildApiFormattedText(context, text) : undefined,
  };

  // Set only when present: a message counts as emoji-only when its content has no other key
  if (poll && capabilities.polls) content.pollId = poll.id;
  if (todo && capabilities.todos) content.todo = buildApiTodo(context, todo);
  if (article && capabilities.articles) content.richMessage = buildApiArticle(context, article);
  if (widget && capabilities.widgets) content.widget = buildApiWidget(widget);
  if (linkPreview) content.webPage = { id: buildApiWebPageId(linkPreview.url) };
  if (event) content.action = buildApiMessageAction(context, { ...message, event });
  if (payment && capabilities.wallet) {
    content.action = {
      mediaType: 'action',
      type: 'walletPayment',
      amount: buildApiAmount(payment.amount),
      transactionId: payment.transactionId,
      peerAddress: payment.target,
      comment: payment.memo,
      hasEncryptedComment: payment.isMemoPrivate,
    };
  }
  if (walletRequest && capabilities.wallet?.connections) {
    content.action = {
      mediaType: 'action',
      type: 'walletAppRequest',
      requestId: walletRequest.id,
      expires: walletRequest.expiresAt,
      appName: walletRequest.appName,
      isAccepted: walletRequest.status === 'approved' || undefined,
      isDeclined: walletRequest.status === 'declined' || undefined,
    };
  }

  const emojiOnlyCount = getEmojiOnlyCountForMessage(content, message.albumId);
  if (emojiOnlyCount && content.text) content.text.emojiOnlyCount = emojiOnlyCount;

  return content;
}

function buildReplyInfo(
  context: NormalizeContext, {
    ref: { chat }, replyTo, replyQuote, replyToStory, thread,
  }: ProtocolMessage,
): ApiReplyInfo | undefined {
  const { capabilities, identity, ordering, threads } = context;
  if (replyToStory && capabilities.stories) {
    return { type: 'story', peerId: identity.toEngineId(replyToStory.peer), storyId: parseSequenceId(replyToStory.id) };
  }

  const isForum = threads.hasTopics(chat);
  const replyToMsgId = replyTo !== undefined ? ordering.toOrdinal(chat, replyTo) : undefined;
  const threadId = thread !== undefined ? threads.toThreadId(chat, thread) : undefined;
  // The UI takes a message without a topic as one of the general topic
  const isInTopic = isForum && threadId !== undefined && threadId !== GENERAL_TOPIC_ID;
  if (replyToMsgId === undefined && !isInTopic && (isForum || threadId === undefined)) return undefined;

  return {
    type: 'message',
    replyToMsgId: replyToMsgId ?? (isForum ? undefined : threadId),
    replyToTopId: isInTopic || !isForum ? threadId : undefined,
    isForumTopic: isInTopic ? true : undefined,
    isQuote: replyQuote ? true : undefined,
    quoteText: replyQuote && buildApiFormattedText(context, replyQuote),
  };
}

function buildForwardInfo(
  { identity, ordering }: NormalizeContext, { forward, sender, ref }: ProtocolMessage,
): ApiMessageForwardInfo {
  const { message, ...origin } = forward!;
  const originChatId = message && identity.toEngineId(message.chat);
  const isChannelPost = origin.sender?.kind === 'channel';
  // The copy of a post in the group with its comments speaks for the channel
  const isLinkedPost = isChannelPost && ref.chat.kind !== 'user' && sender?.kind === 'channel'
    && sender.id === origin.sender!.id && ref.chat.id !== sender.id;

  return {
    date: origin.date,
    isChannelPost,
    fromId: origin.sender && identity.toEngineId(origin.sender),
    fromChatId: originChatId ?? (origin.sender && identity.toEngineId(origin.sender)),
    fromMessageId: message && ordering.toOrdinal(message.chat, message.id),
    channelPostId: isChannelPost && message ? ordering.toOrdinal(message.chat, message.id) : undefined,
    isLinkedChannelPost: isLinkedPost ? true : undefined,
    hiddenUserName: origin.sender ? undefined : origin.senderName,
    postAuthorTitle: origin.authorTitle,
  };
}

// What the UI keeps beside a message and finds by an id in it
export function buildApiMessageEntities(context: NormalizeContext, message: ProtocolMessage) {
  const { capabilities, identity, ordering } = context;
  const {
    ref, poll, linkPreview, comments,
  } = message;
  const chatId = identity.toEngineId(ref.chat);
  const messageId = ordering.toOrdinal(ref.chat, ref.id);

  return {
    poll: poll && capabilities.polls ? buildApiPoll(context, poll) : undefined,
    webPage: linkPreview && buildApiWebPage(context, linkPreview),
    threadInfo: comments && capabilities.comments && messageId !== undefined
      ? buildApiCommentsInfo(context, chatId, messageId, comments) : undefined,
  };
}

export function buildApiCommentsInfo(
  { identity }: NormalizeContext, originChannelId: string, originMessageId: number, comments: CommentsSummary,
): ApiCommentsInfo {
  return {
    isCommentsInfo: true,
    originChannelId,
    originMessageId,
    chatId: identity.toEngineId(comments.chat),
    messagesCount: comments.count,
    recentReplierIds: comments.recent?.map((peer) => identity.toEngineId(peer)),
    hasUnread: comments.hasUnread,
  };
}

export function buildThreadReadState(
  context: NormalizeContext, chat: PeerRef, read: ReadState, lastMessage?: ProtocolMessage,
): ThreadReadState {
  const toOrdinal = (id: string) => context.ordering.toOrdinal(chat, id);
  // The interface takes a chat without a mark for one that was never read, and opens it at its first message
  const lastReadInboxId = read.lastReadInboxId ?? (!read.unreadCount ? lastMessage?.ref.id : undefined);
  return {
    unreadCount: read.unreadCount,
    lastReadInboxMessageId: lastReadInboxId !== undefined ? toOrdinal(lastReadInboxId) : undefined,
    lastReadOutboxMessageId: read.lastReadOutboxId !== undefined ? toOrdinal(read.lastReadOutboxId) : undefined,
    unreadMentionsCount: read.unreadMentionIds?.length || undefined,
    unreadMentions: read.unreadMentionIds?.length ? read.unreadMentionIds.map(toOrdinal).filter(Boolean) : undefined,
    unreadReactionsCount: read.unreadReactionIds?.length || undefined,
    unreadReactions: read.unreadReactionIds?.length ? read.unreadReactionIds.map(toOrdinal).filter(Boolean) : undefined,
    hasUnreadMark: read.hasUnreadMark,
  };
}

export function buildApiDraft(
  context: NormalizeContext, chat: PeerRef, { text, replyTo, date }: SavedDraft, threadId: number = MAIN_THREAD_ID,
): ApiDraft {
  const replyToTopId = threadId !== MAIN_THREAD_ID ? threadId : undefined;
  const replyToMsgId = replyTo !== undefined ? context.ordering.toOrdinal(chat, replyTo) : undefined;
  return {
    text: buildApiFormattedText(context, text),
    replyInfo: replyToMsgId ?? replyToTopId ? {
      type: 'message', replyToMsgId: (replyToMsgId ?? replyToTopId)!, replyToTopId,
    } : undefined,
    date,
  };
}

export function buildApiReactions(context: NormalizeContext, summary: ReactionSummary): ApiReactions {
  return {
    canSeeList: summary.isListVisible,
    results: summary.results.map(({ reaction, count, chosenOrder }) => ({
      reaction: buildApiReaction(context, reaction),
      count,
      chosenOrder,
    })),
  };
}

export function buildProtocolReaction(context: NormalizeContext, reaction: ApiReaction): ProtocolReaction | undefined {
  if (reaction.type === 'emoji') return { emoji: reaction.emoticon };

  const ref = reaction.type === 'custom' ? context.media.toRef(reaction.documentId) : undefined;
  return ref !== undefined ? { customEmoji: ref } : undefined;
}

export function buildApiReaction(context: NormalizeContext, reaction: ProtocolReaction): ApiReaction {
  return 'emoji' in reaction
    ? { type: 'emoji', emoticon: reaction.emoji }
    : { type: 'custom', documentId: context.media.toEngineId(reaction.customEmoji) };
}
