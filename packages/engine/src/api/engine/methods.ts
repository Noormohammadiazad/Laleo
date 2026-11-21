// SPDX-License-Identifier: GPL-3.0-only

import type {
  JoinGroupCallPayload,
} from '../../lib/vibecalls/types';
import type {
  ChatListType, ForwardMessagesParams, GiftProfileFilterOptions, ResaleGiftsFilterOptions, SendMessageParams,
  ThreadId, ThreadReadState, TranslationTone,
} from '../../types';
import type {
  RegularLangFnParameters,
} from '../../util/localization/types';
import type {
  PushData,
} from '../../util/push';
import type { UnloadRequest } from '../../util/unloadRequests';
import type {
  ApiInputReplyInfo,
} from '../types';
import type {
  ApiBotInlineMediaResult, ApiBotInlineResult, ApiBotInlineSwitchPm, ApiBotInlineSwitchWebview, ApiBotPreviewMedia,
} from '../types/bots';
import type {
  ApiGroupCall, ApiPhoneCall, ApiPhoneCallDiscardReason,
} from '../types/calls';
import type {
  ApiChat, ApiChatAdminRights, ApiChatBannedRights, ApiChatFolder, ApiChatFullInfo, ApiChatInviteJoinWebView,
  ApiChatLink, ApiChatlistExportedInvite, ApiChatlistInvite, ApiChatMember, ApiDraft, ApiMissingInvitedUser, ApiPeer,
  ApiSponsoredPeer,
} from '../types/chats';
import type {
  ApiFeedEvent, ApiFeedItem, ApiFeedPosition, ApiFeedSettings, ApiFeedSourcesSettings, ApiInterestCategory,
} from '../types/feed';
import type {
  ApiMediaFormat,
} from '../types/media';
import type {
  ApiMessageAction,
} from '../types/messageActions';
import type {
  ApiAiComposeStyle, ApiAiComposeTone, ApiAiComposeToneDefault, ApiAiComposeToneExample, ApiAudio, ApiAvailableEffect,
  ApiAvailableReaction, ApiBotApp, ApiChatReactions, ApiComposedMessageWithAI, ApiContact, ApiDocument, ApiFactCheck,
  ApiFormattedText, ApiFormattedTextWithEmojiOnlyCount, ApiGame, ApiGiveaway, ApiGiveawayResults,
  ApiGlobalMessageSearchType, ApiInputAiComposeTone, ApiInputMessageReplyInfo, ApiInputSuggestedPostInfo,
  ApiKeyboardButtons, ApiLocation, ApiMediaInvoice, ApiMediaTodo, ApiMessage, ApiMessageEntity, ApiMessageForwardInfo,
  ApiMessagePoll, ApiMessageReportResult, ApiMessagesBotApp, ApiMessageSearchContext, ApiMessageWebPage,
  ApiNewMediaTodo, ApiPaidMedia, ApiPeerReaction, ApiPhoto, ApiPreparedInlineMessage, ApiQuickReply, ApiReaction,
  ApiReactions, ApiReplyInfo, ApiReportReason, ApiSavedReactionTag, ApiSearchPostsFlood, ApiSendMessageAction,
  ApiSponsoredMessage, ApiSponsoredMessageReportResult, ApiSticker, ApiStickerSet, ApiStickerSetInfo,
  ApiStoryForwardInfo, ApiThemeParameters, ApiThreadInfo, ApiTodoItem, ApiTopicWithState, ApiTranscriptionModel,
  ApiVideo, ApiVoice, ApiWebPage, ApiWidget, MediaContent,
} from '../types/messages';
import type {
  ApiAccountConnection, ApiAppConfig, ApiAttachment, ApiAvatarUpload, ApiChatInviteImporter, ApiChatInviteInfo,
  ApiChatTheme, ApiCollectibleInfo, ApiConfig, ApiEmojiGroup, ApiError, ApiExportedInvite, ApiNotifyPeerType,
  ApiOnProgress, ApiPasskey, ApiPasskeyRegistrationOption, ApiPeerNotifySettings, ApiPromoData, ApiRestrictionReason,
  ApiSession, ApiTimezone, ApiTopPeerCategory, ApiTopPeersResult, ApiUrlAuthResult, ApiWallpaper, ApiWebSession,
} from '../types/misc';
import type {
  ApiBoost, ApiBoostsStatus, ApiCheckedGiftCode, ApiGiveawayInfo, ApiInputStorePaymentPurpose,
  ApiMyBoost, ApiPaymentCard, ApiPaymentCardError, ApiPaymentCardToken, ApiPaymentFormRegular,
  ApiPaymentFormStarGift, ApiPaymentFormStars, ApiPremiumGiftCodeOption,
  ApiPremiumPromo, ApiReceipt, ApiRequestInputInvoice, ApiStarGiveawayOption, ApiUniqueStarGiftValueInfo,
} from '../types/payments';
import type {
  ApiEmojiStatusType, ApiPeerColorOption, ApiPeerColorSet, ApiPeerProfileColorSet, ApiPeerSettings, ApiProfileTab,
  ApiRequestInputShareTheme, ApiSendAsPeerId, ApiShareThemeBackdrop,
} from '../types/peers';
import type {
  ApiInputRichMessage, ApiRichMessage,
} from '../types/richMessage';
import type {
  ApiInputPrivacyRules, ApiLanguage, ApiPrivacyKey, ApiPrivacySettings, LangPackStringValue,
} from '../types/settings';
import type {
  ApiDisallowedGiftsSettings, ApiRequestInputSavedStarGift, ApiSavedStarGift, ApiStarGiftAttribute,
  ApiStarGiftAuctionAcquiredGift, ApiStarGiftAuctionState, ApiStarGiftCollection, ApiStarGiftRegular,
  ApiStarGiftUnique, ApiStarGiftUpgradePreview, ApiStarsSubscription, ApiStarsTransaction,
  ApiStarTopupOption, ApiTonAmount, ApiTypeCurrencyAmount, ApiTypeResaleStarGifts,
} from '../types/stars';
import type {
  ApiChannelMonetizationStatistics, ApiChannelStatistics, ApiGroupStatistics, ApiMessagePublicForward,
  ApiPostStatistics, ApiStoryPublicForward, StatisticsGraph,
} from '../types/statistics';
import type {
  ApiInputStoryMediaArea, ApiMediaArea, ApiMediaAreaTransform, ApiPeerStories, ApiStealthMode, ApiStoryAlbum,
  ApiStoryMediaInput, ApiStoryPostingCheck, ApiStoryPostingResult, ApiStoryViews, ApiTypeStory, ApiTypeStoryView,
} from '../types/stories';
import type {
  ApiAttachBot, ApiBirthday, ApiUser, ApiUserFullInfo, ApiUserStatus,
} from '../types/users';
import type {
  ApiAmount, ApiCheckout, ApiCheckoutStatus, ApiCheckoutSubject, ApiPaymentQuote, ApiPaymentRequest, ApiReceiveTarget,
  ApiWalletAppRequest, ApiWalletBalance, ApiWalletCard, ApiWalletCardSticker, ApiWalletCollectible,
  ApiWalletConnection, ApiWalletConnectionProposal, ApiWalletCredentials, ApiWalletResult, ApiWalletSavedWallet,
  ApiWalletStakingInfo, ApiWalletStakingOperation, ApiWalletState, ApiWalletTransaction,
} from '../types/wallet';

// Results that carry a localized reason instead of throwing
export type WrappedError = {
  messageKey: RegularLangFnParameters;
  errorMessage?: string;
  error: Error;
};

export type ApiBotCallbackAnswer = {
  message?: string;
  alert?: boolean;
  url?: string;
};

export type BotWidgetQueryAnswer = { result?: string; error?: 'TIMEOUT' | 'RATE_LIMITED' | 'FAILED' };

export type ChatListData = {
  chatIds: string[];
  chats: ApiChat[];
  users: ApiUser[];
  userStatusesById: Record<string, ApiUserStatus>;
  draftsById: Record<string, ApiDraft>;
  threadReadStatesById?: Record<string, ThreadReadState>;
  threadInfos: ApiThreadInfo[];
  orderedPinnedIds: string[] | undefined;
  totalChatCount: number;
  messages: ApiMessage[];
  notifyExceptionById: Record<string, ApiPeerNotifySettings>;
  lastMessageByChatId: Record<string, number>;
  aiStylesById?: Record<string, ApiAiComposeStyle>;
  isLastPage?: boolean;
  nextOffsetId?: number;
  nextOffsetPeerId?: string;
  nextOffsetDate?: number;
  isFullyLoaded?: true;
};

export type FullChatData = {
  fullInfo: ApiChatFullInfo;
  chats: ApiChat[];
  userStatusesById: Record<string, ApiUserStatus>;
  groupCall?: Partial<ApiGroupCall>;
  membersCount?: number;
  isForumAsMessages?: true;
};

export type SearchResults = {
  messages: ApiMessage[];
  topics: ApiTopicWithState[];
  userStatusesById: Record<number, ApiUserStatus>;
  totalCount: number;
  nextOffsetRate?: number;
  nextOffsetPeerId?: string;
  nextOffsetId?: number;
  searchFlood?: ApiSearchPostsFlood;
};

export type EphemeralMessageParams = {
  chat: ApiChat;
  receiver: ApiUser;
  text?: string;
  entities?: ApiMessageEntity[];
  richMessage?: ApiInputRichMessage;
  replyInfo?: ApiInputReplyInfo;
  attachment?: ApiAttachment;
  sticker?: ApiSticker;
  gif?: ApiVideo;
  topMsgId?: number;
};

export type TranslateTextParams = ({
  text: ApiFormattedText[];
} | {
  chat: ApiChat;
  messageIds: number[];
  requestId: string;
}) & {
  toLanguageCode: string;
  tone?: TranslationTone;
};

export type ChannelMembersFilter = 'kicked' | 'admin' | 'recent' | 'search' | 'mentions';

export type InputCollectible = { phone: string } | { username: string };

export type SendPaymentFormResult = { completed: true } | { verificationUrl: string };

// The engine's internal contract between the UI and the runtime worker. Every method takes structured-clone-safe
// arguments and an optional progress callback last, because calls cross the worker boundary and, from other tabs,
// a `BroadcastChannel`. It started as the signatures the UI already called and evolves with the UI; it is not
// public and carries no compatibility promise. The runtime implements a growing part of it and answers the rest
// with `undefined`, which the UI treats as a failed request.
export interface EngineMethods {
  abortChatRequests(params: {
    chatId: string;
    threadId?: ThreadId | undefined;
  }): void;
  abortRequestGroup(group: string): void;
  acceptBotUrlAuth(params: {
    chat: ApiChat;
    messageId: number;
    buttonId: number;
    isWriteAllowed?: boolean | undefined;
    wasPhoneShared?: boolean | undefined;
    matchCode?: string | undefined;
  }): Promise<ApiUrlAuthResult | undefined>;
  acceptCall(params: {
    call: ApiPhoneCall;
  }): Promise<true | undefined>;
  acceptLinkUrlAuth(params: {
    url: string;
    isWriteAllowed?: boolean | undefined;
    wasPhoneShared?: boolean | undefined;
    matchCode?: string | undefined;
  }): Promise<ApiUrlAuthResult | undefined>;
  activateStealthMode(params: {
    isForPast?: true | undefined;
    isForFuture?: true | undefined;
  }): Promise<true | undefined>;
  addBotToChat(chat: ApiChat, bot: ApiUser): Promise<ApiMissingInvitedUser[] | undefined>;
  addChatMembers(chat: ApiChat, users: ApiUser[]): Promise<ApiMissingInvitedUser[] | undefined>;
  allowBotSendMessages(params: {
    bot: ApiUser;
  }): Promise<true | undefined>;
  answerCallbackButton(params: {
    chatId: string;
    messageId: number;
    data?: string;
    isGame?: boolean;
  }): Promise<ApiBotCallbackAnswer | undefined>;
  answerEphemeralCallbackButton(params: {
    chat: ApiChat;
    messageId: number;
    data?: string;
  }): Promise<ApiBotCallbackAnswer | undefined>;
  appendPollAnswer(params: {
    chat: ApiChat;
    messageId: number;
    text: string;
  }): Promise<void>;
  appendTodoList(params: {
    chat: ApiChat;
    message: ApiMessage;
    items: ApiTodoItem[];
  }): Promise<void>;
  applyBoost(params: {
    chat: ApiChat;
    slots: number[];
  }): Promise<{
    boosts: ApiMyBoost[];
  } | undefined>;
  applyGiftCode(params: {
    slug: string;
  }): Promise<true | undefined>;
  blockUser(params: {
    user: ApiUser;
    isOnlyStories?: true | undefined;
  }): Promise<boolean | undefined>;
  buildDiscardCallBeacon(params: {
    call: ApiPhoneCall;
    reason: ApiPhoneCallDiscardReason;
    duration: number;
  }): Promise<UnloadRequest | undefined>;
  buildLeaveGroupCallBeacon(params: {
    call: ApiGroupCall;
    source?: number | undefined;
  }): Promise<UnloadRequest | undefined>;
  cancelWalletKeyRotation(): Promise<void>;
  changeSessionSettings(params: {
    hash: string;
    areCallsEnabled?: boolean | undefined;
    areSecretChatsEnabled?: boolean | undefined;
    isConfirmed?: boolean | undefined;
  }): Promise<boolean | undefined>;
  changeSessionTtl(params: {
    days: number;
  }): Promise<boolean | undefined>;
  changeStarsSubscription(params: {
    peer?: ApiPeer | undefined;
    subscriptionId: string;
    isCancelled: boolean;
  }): Promise<boolean | undefined>;
  checkBotDownloadFileParams(params: {
    bot: ApiUser;
    fileName: string;
    url: string;
  }): Promise<true | undefined>;
  checkBotUsername(params: {
    username: string;
  }): Promise<{
    result: boolean | undefined;
    error: undefined;
  } | {
    result: boolean;
    error: string;
  }>;
  checkChatInvite(hash: string): Promise<{
    chat: undefined;
    invite: ApiChatInviteInfo;
    users: ApiUser[] | undefined;
  } | {
    chat: ApiChat;
    invite: undefined;
    users: undefined;
  } | undefined>;
  checkChatlistInvite(params: {
    slug: string;
  }): Promise<{
    invite: ApiChatlistInvite;
  } | undefined>;
  checkChatUsername(params: {
    chat: ApiChat;
    username: string;
  }): Promise<{
    result: boolean | undefined;
    error: undefined;
  } | {
    result: boolean;
    error: string;
  } | undefined>;
  checkGiftCode(params: {
    slug: string;
  }): Promise<{
    code: ApiCheckedGiftCode;
  } | undefined>;
  checkPassword(currentPassword: string): Promise<boolean>;
  checkSearchPostsFlood(query?: string): Promise<ApiSearchPostsFlood | undefined>;
  checkUrlAuthMatchCode(params: {
    url: string;
    matchCode: string;
  }): Promise<{
    type: string;
  }>;
  checkUsername(username: string): Promise<{
    result: boolean | undefined;
    error: undefined;
  } | {
    result: boolean;
    error: string;
  }>;
  clearPassword(currentPassword: string): Promise<boolean>;
  clearRecentReactions(): Promise<boolean | undefined>;
  clearRecentStickers(): Promise<boolean | undefined>;
  clickSponsoredMessage(params: {
    random: string;
    isMedia?: boolean | undefined;
    isFullscreen?: boolean | undefined;
  }): Promise<boolean | undefined>;
  closePoll(params: {
    chat: ApiChat;
    messageId: number;
    poll: ApiMessagePoll;
  }): Promise<void>;
  composeMessageWithAI(params: {
    text: ApiFormattedText;
    shouldProofread?: boolean | undefined;
    isEmojify?: boolean | undefined;
    translateToLang?: string | undefined;
    tone?: ApiInputAiComposeTone | undefined;
  }): Promise<{
    result?: ApiComposedMessageWithAI | undefined;
    error?: 'floodPremium' | 'aiError' | 'toneInvalid' | 'generic' | undefined;
  }>;
  composeRichMessageWithAI(params: {
    text?: ApiInputRichMessage | undefined;
    shouldProofread?: boolean | undefined;
    isEmojify?: boolean | undefined;
    translateToLang?: string | undefined;
    tone?: ApiInputAiComposeTone | undefined;
  }): Promise<{
    result?: ApiRichMessage | undefined;
    error?: 'floodPremium' | 'aiError' | 'generic' | undefined;
  } | undefined>;
  confirmWalletKeyRotation(credentials: ApiWalletCredentials): Promise<ApiWalletResult<ApiWalletState> | undefined>;
  convertStarGift(params: {
    inputSavedGift: ApiRequestInputSavedStarGift;
  }): Promise<boolean | undefined>;
  craftStarGift(params: {
    inputSavedGifts: ApiRequestInputSavedStarGift[];
  }): Promise<{
    error: string;
  } | undefined>;
  createAiTone(params: {
    title: string;
    emojiId: string;
    prompt: string;
    shouldDisplayAuthor?: boolean | undefined;
  }): Promise<ApiAiComposeTone | ApiAiComposeToneDefault | undefined>;
  createBot(params: {
    manager: ApiUser;
    name: string;
    username: string;
    isViaDeepLink?: true | undefined;
  }): Promise<ApiUser | WrappedError | undefined>;
  createChalistInvite(params: {
    folderId: number;
    title?: string | undefined;
    peers: ApiPeer[];
  }): Promise<{
    filter: ApiChatFolder;
    invite: ApiChatlistExportedInvite | undefined;
  } | undefined>;
  createChannel(params: {
    title: string;
    about?: string | undefined;
    users?: ApiUser[] | undefined;
    isBroadcast?: true | undefined;
    isMegagroup?: true | undefined;
  }): Promise<{
    channel: ApiChat;
    missingUsers: ApiMissingInvitedUser[] | undefined;
  } | undefined>;
  createCheckout(subject: ApiCheckoutSubject): Promise<ApiWalletResult<ApiCheckout> | undefined>;
  createGroupCall(params: {
    peer: ApiChat;
  }): Promise<ApiGroupCall | undefined>;
  createGroupChat(params: {
    title: string;
    users: ApiUser[];
  }): Promise<{
    chat: ApiChat | undefined;
    missingUsers: ApiMissingInvitedUser[];
  } | undefined>;
  createStoryAlbum(params: {
    peer: ApiPeer;
    title: string;
  }): Promise<ApiStoryAlbum | undefined>;
  createTopic(params: {
    chat: ApiChat;
    title: string;
    iconColor?: number | undefined;
    iconEmojiId?: string | undefined;
    sendAs?: ApiPeer | undefined;
    isTitleMissing?: true | undefined;
  }): Promise<number | undefined>;
  createWalletReceiveTarget(params: {
    asset: string;
    rail: 'address' | 'invoice';
    amount?: bigint | undefined;
    memo?: string | undefined;
  }): Promise<ApiWalletResult<ApiReceiveTarget> | undefined>;
  deactivateAllUsernames(params: {
    chat: ApiChat;
  }): Promise<boolean | undefined>;
  declineUrlAuth(params: {
    url: string;
  }): Promise<true | undefined>;
  decryptPushNotification(params: {
    payload: string;
    key: Uint8Array<ArrayBuffer>;
    userId: string;
  }): Promise<PushData | undefined>;
  decryptWalletComment(params: {
    transactionId: string;
  } & ApiWalletCredentials): Promise<ApiWalletResult<{ comment: string }> | undefined>;
  deleteAiTone(params: {
    tone: ApiInputAiComposeTone;
  }): Promise<boolean | undefined>;
  deleteCanceledStory(params: {
    peer: ApiPeer;
    storyId: number;
  }): Promise<{ isDeleted: boolean } | undefined>;
  deleteChannel(params: {
    channelId: string;
  }): Promise<true | undefined>;
  deleteChat(params: {
    chatId: string;
  }): Promise<true | undefined>;
  deleteChatFolder(id: number): Promise<void>;
  deleteChatlistInvite(params: {
    folderId: number;
    slug: string;
  }): Promise<boolean | undefined>;
  deleteChatMember(chat: ApiChat, user: ApiUser): Promise<true | undefined>;
  deleteChatUser(params: {
    chat: ApiChat;
    user: ApiUser;
    shouldRevokeHistory?: boolean | undefined;
  }): Promise<true | undefined> | undefined;
  deleteContact(params: {
    id: string;
  }): Promise<void>;
  deleteEphemeralMessage(params: {
    chat: ApiChat;
    receiver: ApiUser;
    messageId: number;
  }): Promise<boolean | undefined>;
  deleteExportedChatInvite(params: {
    peer: ApiChat;
    link: string;
  }): Promise<boolean | undefined>;
  deleteHistory(params: {
    chat: ApiChat;
    shouldDeleteForAll?: boolean | undefined;
    maxId?: number | undefined;
  }): Promise<void>;
  deleteMessages(params: {
    chat: ApiChat;
    messageIds: number[];
    shouldDeleteForAll?: boolean | undefined;
  }): Promise<void>;
  deleteParticipantHistory(params: {
    chat: ApiChat;
    peer: ApiPeer;
    isRepeat?: boolean | undefined;
  }): Promise<void>;
  deleteParticipantReaction(params: {
    chat: ApiChat;
    messageId: number;
    peer: ApiPeer;
  }): Promise<true | undefined>;
  deleteParticipantReactions(params: {
    chat: ApiChat;
    peer: ApiPeer;
  }): Promise<true | undefined>;
  deletePasskey(params: {
    id: string;
  }): Promise<true | undefined>;
  deleteProfilePhotos(photos: ApiPhoto[]): Promise<true | undefined>;
  deleteRevokedExportedChatInvites(params: {
    peer: ApiChat;
    admin: ApiUser;
  }): Promise<boolean | undefined>;
  deleteSavedHistory(params: {
    chat: ApiChat;
  }): Promise<void>;
  deleteScheduledMessages(params: {
    chat: ApiChat;
    messageIds: number[];
  }): void;
  deleteStarGift(params: {
    inputSavedGift: ApiRequestInputSavedStarGift;
  }): Promise<boolean | undefined>;
  deleteStory(params: {
    peer: ApiPeer;
    storyId: number;
  }): Promise<number[] | undefined>;
  deleteTopic(params: {
    chat: ApiChat;
    topicId: number;
  }): Promise<void>;
  destroy(noLogOut?: boolean, noClearLocalDb?: boolean): Promise<void>;
  discardCall(params: {
    call: ApiPhoneCall;
    reason: ApiPhoneCallDiscardReason;
    duration: number;
    isPageUnload?: boolean | undefined;
  }): Promise<void>;
  discardGroupCall(params: {
    call: ApiGroupCall;
  }): Promise<true | undefined>;
  disconnect(): void;
  disconnectWalletConnection(params: {
    connectionId: string;
  } & ApiWalletCredentials): Promise<ApiWalletResult<{ connectionId: string }> | undefined>;
  dismissSuggestion(suggestion: string): Promise<void>;
  downloadMedia(args: {
    url: string;
    mediaFormat: ApiMediaFormat;
    start?: number | undefined;
    end?: number | undefined;
  }, onProgress?: ApiOnProgress): Promise<{
    dataBlob: string | Blob;
    arrayBuffer: ArrayBuffer | undefined;
    mimeType: string | undefined;
    fullSize: number | undefined;
  } | undefined>;
  editChannelNews(params: {
    chat: ApiChat;
    isInNews: boolean;
  }): Promise<true | undefined>;
  editChatCreator(params: {
    chat: ApiChat;
    user: ApiUser;
    password: string;
  }): Promise<true | WrappedError | undefined>;
  editChatFolder(params: {
    id: number;
    folderUpdate: ApiChatFolder;
  }): Promise<void>;
  editChatlistInvite(params: {
    folderId: number;
    slug: string;
    title?: string | undefined;
    peers: ApiPeer[];
  }): Promise<ApiChatlistExportedInvite | undefined>;
  editChatParticipantRank(params: {
    chat: ApiChat;
    peer: ApiPeer;
    rank: string;
  }): Promise<true | undefined>;
  editChatPhoto(params: {
    chat: ApiChat;
    photo?: ApiPhoto | ApiAvatarUpload | undefined;
  }): Promise<boolean | undefined>;
  editExportedChatInvite(params: {
    peer: ApiChat;
    isRevoked?: boolean | undefined;
    link: string;
    expireDate?: number | undefined;
    usageLimit?: number | undefined;
    isRequestNeeded?: boolean | undefined;
    title?: string | undefined;
  }): Promise<{
    oldInvite: ApiExportedInvite;
    newInvite: ApiExportedInvite;
  } | undefined>;
  editGroupCallParticipant(params: {
    call: ApiGroupCall;
    participant: ApiUser;
    muted?: boolean | undefined;
    presentationPaused?: boolean | undefined;
    videoStopped?: boolean | undefined;
    videoPaused?: boolean | undefined;
    raiseHand?: boolean | undefined;
    volume?: number | undefined;
  }): Promise<true | undefined>;
  editMessage(params: {
    chat: ApiChat;
    message: ApiMessage;
    text: string;
    entities?: ApiMessageEntity[] | undefined;
    richMessage?: ApiInputRichMessage | undefined;
    attachment?: ApiAttachment | undefined;
    noWebPage?: boolean | undefined;
    isAppliedLocally?: boolean | undefined;
  }, onProgress?: ApiOnProgress): Promise<void>;
  editStory(params: {
    peer: ApiPeer;
    storyId: number;
    media?: ApiStoryMediaInput | undefined;
    mediaAreas?: ApiInputStoryMediaArea[] | undefined;
    retainedAreasTransform?: ApiMediaAreaTransform | undefined;
    caption?: ApiFormattedText | undefined;
  }, onProgress?: ApiOnProgress): Promise<{
    mediaId?: string;
    error?: string;
  } | undefined>;
  editStoryPrivacy(params: {
    peer: ApiPeer;
    id: number;
    privacy: ApiInputPrivacyRules;
  }): Promise<true | undefined>;
  editTodo(params: {
    chat: ApiChat;
    message: ApiMessage;
    todo: ApiNewMediaTodo;
  }): Promise<void>;
  editTopic(params: {
    chat: ApiChat;
    topicId: number;
    title?: string | undefined;
    iconEmojiId?: string | undefined;
    isClosed?: boolean | undefined;
    isHidden?: boolean | undefined;
  }): Promise<true | undefined>;
  exportChatInvite(params: {
    peer: ApiChat;
    expireDate?: number | undefined;
    usageLimit?: number | undefined;
    isRequestNeeded?: boolean | undefined;
    title?: string | undefined;
  }): Promise<ApiExportedInvite | undefined>;
  exportGroupCallInvite(params: {
    call: ApiGroupCall;
    canSelfUnmute: boolean;
  }): Promise<string | undefined>;
  exportMessageLink(params: {
    id: number;
    chat: ApiChat;
    shouldIncludeThread?: boolean | undefined;
    shouldIncludeGrouped?: boolean | undefined;
  }): Promise<string | undefined>;
  exportNoPaidMessagesToken(params: {
    isTemporary?: true | undefined;
    shouldRevoke?: true | undefined;
  }): Promise<{
    url: string;
    expires: number | undefined;
  } | undefined>;
  exportWalletRecoveryPhrase(params: {
    // A wallet kept on this device instead of the current one
    address?: string | undefined;
  } & ApiWalletCredentials): Promise<ApiWalletResult<{ words: string[] }> | undefined>;
  faveSticker(params: {
    sticker: ApiSticker;
    unfave?: boolean | undefined;
  }): Promise<void>;
  fetchAccountTTL(): Promise<{
    days: number;
  } | undefined>;
  fetchAdminedPersonalChannelIds(): Promise<string[] | undefined>;
  fetchAiComposeTones(params: {
    hash?: string | undefined;
  }): Promise<{
    tones: (ApiAiComposeTone | ApiAiComposeToneDefault)[];
    hash: string;
  } | undefined>;
  fetchAiTone(params: {
    tone: ApiInputAiComposeTone;
  }): Promise<{
    tones: (ApiAiComposeTone | ApiAiComposeToneDefault)[];
  } | undefined>;
  fetchAiToneExample(params: {
    tone: ApiInputAiComposeTone;
    num: number;
  }): Promise<ApiAiComposeToneExample | undefined>;
  fetchAlbums(params: {
    peer: ApiPeer;
  }): Promise<ApiStoryAlbum[] | undefined>;
  fetchAlbumStories(params: {
    peer: ApiPeer;
    albumId: number;
    offset?: number | undefined;
    limit?: number | undefined;
  }): Promise<{
    stories: Record<number, ApiTypeStory>;
    pinnedIds?: number[] | undefined;
    count: number;
  } | undefined>;
  fetchAllStories(params: {
    isFirstRequest?: boolean | undefined;
    stateHash?: string | undefined;
    isHidden?: boolean | undefined;
  }): Promise<{
    state: string;
    stealthMode: ApiStealthMode;
  } | {
    peerStories: Record<string, ApiPeerStories>;
    hasMore?: true | undefined;
    state: string;
    stealthMode: ApiStealthMode;
  } | undefined>;
  fetchAnimatedEmojiEffects(): Promise<{
    set: ApiStickerSet;
    stickers: ApiSticker[];
  } | undefined>;
  fetchAnimatedEmojis(): Promise<{
    set: ApiStickerSet;
    stickers: ApiSticker[];
  } | undefined>;
  fetchAppConfig(params: {
    hash?: number | undefined;
  }): Promise<ApiAppConfig | undefined>;
  fetchAuthorizations(): Promise<{
    authorizations: Record<number | string, ApiSession>;
    ttlDays: number;
  } | undefined>;
  fetchAvailableEffects(): Promise<{
    effects: ApiAvailableEffect[];
    emojis: ApiSticker[];
    stickers: ApiSticker[];
  } | undefined>;
  fetchAvailableReactions(): Promise<ApiAvailableReaction[] | undefined>;
  fetchBlockedUsers(params: {
    isOnlyStories?: true | undefined;
    offset?: number | undefined;
  }): Promise<{
    blockedIds: string[];
    totalCount: number;
  } | undefined>;
  fetchBoostList(params: {
    chat: ApiChat;
    isGifts?: boolean | undefined;
    offset?: string | undefined;
    limit?: number | undefined;
  }): Promise<{
    count: number;
    boostList: ApiBoost[];
    nextOffset: string | undefined;
  } | undefined>;
  fetchBoostStatus(params: {
    chat: ApiChat;
  }): Promise<ApiBoostsStatus | undefined>;
  fetchBotApp(params: {
    bot: ApiUser;
    appName: string;
  }): Promise<ApiMessagesBotApp | undefined>;
  fetchBotCanSendMessage(params: {
    bot: ApiUser;
  }): Promise<boolean | undefined>;
  fetchBotProfileWidgetPublicData(params: {
    bot: ApiUser;
    hash?: string | undefined;
  }): Promise<{
    period: number;
    data: string | undefined;
    hash: string | undefined;
  } | undefined>;
  fetchBotsRecommendations(params: {
    user: ApiChat;
  }): Promise<{
    similarBots: ApiUser[];
    count: number;
  } | undefined>;
  // Without `messageId`, the widget is the one of the bot's profile
  fetchBotWidgetQueryAnswer(params: {
    chat: ApiChat;
    messageId?: number | undefined;
    data: string;
    withWallet?: boolean | undefined;
  }): Promise<BotWidgetQueryAnswer>;
  fetchCanPostStory(params: {
    peer: ApiPeer;
  }): Promise<ApiStoryPostingCheck | undefined>;
  fetchChannelMonetizationStatistics(params: {
    peer: ApiPeer;
  }): Promise<ApiChannelMonetizationStatistics | undefined>;
  fetchChannelRecommendations(params: {
    chat?: ApiChat | undefined;
  }): Promise<{
    similarChannels: ApiChat[];
    count: number;
  } | undefined>;
  fetchChannelStatistics(params: {
    chat: ApiChat;
  }): Promise<{
    stats: ApiChannelStatistics;
    users: never[];
  } | undefined>;
  fetchChat(params: {
    type: 'user' | 'self' | 'support';
    user?: ApiUser | undefined;
    shouldRequestUpdate?: boolean | undefined;
  }): Promise<{
    chatId: string;
    peerDialog?: { aiStyle?: ApiAiComposeStyle };
  } | undefined>;
  fetchChatFolders(): Promise<{
    byId: Record<number, ApiChatFolder>;
    orderedIds: number[];
    areTagsEnabled: true | undefined;
  } | undefined>;
  fetchChatInviteImporters(params: {
    peer: ApiChat;
    link?: string | undefined;
    offsetDate?: number | undefined;
    offsetUser?: ApiUser | undefined;
    limit?: number | undefined;
    isRequested?: boolean | undefined;
  }): Promise<{
    importers: ApiChatInviteImporter[];
  } | undefined>;
  fetchChatlistInvites(params: {
    folderId: number;
  }): Promise<{
    invites: ApiChatlistExportedInvite[];
  } | undefined>;
  fetchChats(params: {
    limit: number;
    offsetDate?: number | undefined;
    offsetPeer?: ApiPeer | undefined;
    offsetId?: number | undefined;
    archived?: boolean | undefined;
    withPinned?: boolean | undefined;
    lastLocalServiceMessageId?: number | undefined;
  }): Promise<ChatListData | undefined>;
  fetchChatsToPostStories(): Promise<ApiChat[] | undefined>;
  fetchChatThemes(): Promise<{
    chatThemes: ApiChatTheme[];
  } | undefined>;
  fetchCheckCanSendGift(params: {
    giftId: string;
  }): Promise<{
    canSend: boolean;
    reason?: undefined;
  } | {
    canSend: boolean;
    reason: ApiFormattedText;
  } | undefined>;
  fetchCollectibleEmojiStatuses(params: {
    hash?: string | undefined;
  }): Promise<{
    statuses: ApiEmojiStatusType[];
    hash: string;
  } | undefined>;
  fetchCollectionInfo(collectible: InputCollectible): Promise<ApiCollectibleInfo | undefined>;
  fetchCommonChats(params: {
    user: ApiUser;
    maxId?: string | undefined;
  }): Promise<{
    chatIds: string[];
    count: number;
  } | undefined>;
  fetchCommunityFullInfo(params: {
    community: ApiChat;
  }): Promise<{
    fullInfo: ApiChatFullInfo;
    chats: ApiChat[];
  } | undefined>;
  fetchCommunityPeerDialogs(params: {
    peers: ApiChat[];
  }): Promise<void>;
  fetchConfig(): Promise<ApiConfig | undefined>;
  fetchContactList(): Promise<{
    users: ApiUser[];
    userStatusesById: Record<string, ApiUserStatus>;
  } | undefined>;
  fetchContactSignUpSetting(): Promise<boolean | undefined>;
  fetchContentSettings(): Promise<{
    isSensitiveEnabled: boolean;
    canChangeSensitive: boolean;
  } | undefined>;
  fetchCountryList(params: {
    langCode?: string | undefined;
  }): Promise<{
    phoneCodes: {
      isHidden: true | undefined;
      iso2: string;
      defaultName: string;
      name: string | undefined;
      countryCode: string;
      prefixes: string[] | undefined;
      patterns: string[] | undefined;
    }[];
    general: {
      isHidden: true | undefined;
      iso2: string;
      defaultName: string;
      name: string | undefined;
      countryCode: string;
      prefixes: string[] | undefined;
      patterns: string[] | undefined;
    }[];
  } | undefined>;
  fetchCraftStarGifts(params: {
    giftId: string;
    peerId: string;
    offset?: string | undefined;
    limit?: number | undefined;
  }): Promise<{
    gifts: ApiSavedStarGift[];
    nextOffset: string | undefined;
    count: number;
  } | undefined>;
  fetchCurrentUser(): Promise<void>;
  fetchCustomEmoji(params: {
    documentId: string[];
  }): Promise<ApiSticker[] | undefined>;
  fetchCustomEmojiSets(params: {
    hash?: string | undefined;
  }): Promise<{
    hash: string;
    sets: ApiStickerSet[];
  } | undefined>;
  fetchDefaultHistoryTtl(): Promise<number | undefined>;
  fetchDefaultStatusEmojis(): Promise<{
    set: ApiStickerSet;
    stickers: ApiSticker[];
  } | undefined>;
  fetchDefaultTagReactions(params: {
    hash?: string | undefined;
  }): Promise<{
    hash: string;
    reactions: ApiReaction[];
  } | undefined>;
  fetchDefaultTopicIcons(): Promise<{
    set: ApiStickerSet;
    stickers: ApiSticker[];
  } | undefined>;
  fetchDiceStickers(params: {
    emoji: string;
  }): Promise<{
    set: ApiStickerSet;
    stickers: ApiSticker[];
    packs: Record<string, ApiSticker[]>;
  } | undefined>;
  fetchDiscussionMessage(params: {
    chat: ApiChat;
    messageId: number;
  }): Promise<{
    messages: ApiMessage[];
    topMessages: ApiMessage[];
    threadId: number;
    threadReadState: ThreadReadState;
    threadInfo: ApiThreadInfo | undefined;
    lastMessageId: number | undefined;
    chatId: string;
    firstMessageId: number;
  } | undefined>;
  fetchEmojiGroups(params: {
    hash?: number | undefined;
  }): Promise<{
    hash: number;
    groups: ApiEmojiGroup[];
  } | undefined>;
  fetchEmojiKeywords(params: {
    language: string;
    fromVersion?: number | undefined;
  }): Promise<{
    language: string;
    version: number;
    keywords: Record<string, string[]>;
  } | undefined>;
  fetchEmojiStickerGroups(params: {
    hash?: number | undefined;
  }): Promise<{
    hash: number;
    groups: ApiEmojiGroup[];
  } | undefined>;
  fetchExportedChatInvites(params: {
    peer: ApiChat;
    admin: ApiUser;
    limit?: number | undefined;
    isRevoked?: boolean | undefined;
  }): Promise<{
    invites: ApiExportedInvite[];
  } | undefined>;
  fetchExtendedMedia(params: {
    chat: ApiChat;
    ids: number[];
  }): Promise<void>;
  fetchFactChecks(params: {
    chat: ApiChat;
    ids: number[];
  }): Promise<ApiFactCheck[] | undefined>;
  fetchFavoriteStickers(params: {
    hash?: string | undefined;
  }): Promise<{
    hash: string;
    stickers: ApiSticker[];
  } | undefined>;
  fetchFeaturedEmojiStickers(params: {
    hash?: string | undefined;
  }): Promise<{
    isPremium: boolean;
    sets: ApiStickerSet[];
  } | undefined>;
  fetchFeaturedStickers(params: {
    hash?: string | undefined;
  }): Promise<{
    hash: string;
    isPremium: boolean;
    sets: ApiStickerSet[];
  } | undefined>;
  fetchFeed(params: {
    offsetPosition?: ApiFeedPosition | undefined;
    limit: number;
    sources?: ApiFeedSourcesSettings | undefined;
  }): Promise<{
    settings: ApiFeedSettings;
    messages: ApiMessage[];
    minPosition?: ApiFeedPosition;
    readMaxPosition?: ApiFeedPosition;
  } | undefined>;
  fetchFeedHiddenChannels(params: {
    offset: string;
    limit: number;
  }): Promise<{
    chatIds: string[];
    count: number;
    nextOffset: string | undefined;
  } | undefined>;
  fetchFeedSettings(): Promise<ApiFeedSettings | undefined>;
  fetchFeedSponsoredMessages(params: {
    isForYou?: boolean | undefined;
  }): Promise<{
    messages: ApiSponsoredMessage[];
    firstAfterPosts?: number;
    postsBetween?: number;
  } | undefined>;
  fetchForYouFeed(params: {
    limit: number;
    query?: string | undefined;
    isRefresh?: boolean | undefined;
  }): Promise<{
    items: ApiFeedItem[];
    recommendationId: string | undefined;
  } | undefined>;
  fetchFullChat(chat: ApiChat): Promise<FullChatData | undefined>;
  fetchFullUser(params: {
    id: string;
  }): Promise<{
    user: ApiUser;
    fullInfo: ApiUserFullInfo;
    users: ApiUser[];
    chats: ApiChat[];
    userStatusesById: Record<string, ApiUserStatus>;
  } | undefined>;
  fetchFutureCreatorAfterLeave(params: {
    chat: ApiChat;
  }): Promise<ApiUser | undefined>;
  fetchGenericEmojiEffects(): Promise<{
    set: ApiStickerSet;
    stickers: ApiSticker[];
  } | undefined>;
  fetchGiveawayInfo(params: {
    peer: ApiPeer;
    messageId: number;
  }): Promise<ApiGiveawayInfo | undefined>;
  fetchGlobalPrivacySettings(): Promise<{
    shouldArchiveAndMuteNewNonContact: boolean;
    shouldHideReadMarks: boolean;
    shouldNewNonContactPeersRequirePremium: boolean;
    nonContactPeersPaidStars: number | undefined;
    shouldDisplayGiftsButton: boolean;
    disallowedGifts: ApiDisallowedGiftsSettings | undefined;
  } | undefined>;
  fetchGroupCallParticipants(params: {
    call: ApiGroupCall;
    offset?: string | undefined;
  }): Promise<void>;
  fetchGroupsForDiscussion(): Promise<(ApiChat | undefined)[] | undefined>;
  fetchGroupStatistics(params: {
    chat: ApiChat;
  }): Promise<{
    stats: ApiGroupStatistics;
  } | undefined>;
  fetchInlineBotResults(params: {
    bot: ApiUser;
    chat: ApiChat;
    query: string;
    offset?: string | undefined;
  }): Promise<{
    isGallery: boolean;
    help: string | undefined;
    nextOffset: string | undefined;
    switchPm: ApiBotInlineSwitchPm | undefined;
    switchWebview: ApiBotInlineSwitchWebview | undefined;
    results: (ApiBotInlineMediaResult | ApiBotInlineResult)[];
    cacheTime: number;
  } | undefined>;
  fetchInterestCategories(): Promise<{
    categories: ApiInterestCategory[];
    selectedIds: number[];
  } | undefined>;
  fetchIsChannelInNews(params: {
    chat: ApiChat;
  }): Promise<boolean | undefined>;
  fetchJoinedCommunities(): Promise<{
    communities: ApiChat[];
  } | undefined>;
  fetchLangDifference(params: {
    langPack: string;
    langCode: string;
    fromVersion: number;
  }): Promise<{
    langCode: string;
    fromVersion: number;
    version: number;
    strings: Record<string, LangPackStringValue>;
    keysToRemove: string[];
  } | undefined>;
  fetchLangPack(params: {
    langPack: string;
    langCode: string;
  }): Promise<{
    langCode: string;
    fromVersion: number;
    version: number;
    strings: Record<string, LangPackStringValue>;
    keysToRemove: string[];
  } | undefined>;
  fetchLangStrings(params: {
    langPack: string;
    langCode: string;
    keys: string[];
  }): Promise<{
    keysToRemove: string[];
    strings: Record<string, LangPackStringValue>;
  } | undefined>;
  fetchLanguage(params: {
    langPack: string;
    langCode: string;
  }): Promise<ApiLanguage | undefined>;
  fetchLanguages(): Promise<ApiLanguage[] | undefined>;
  fetchLeaveChatlistSuggestions(params: {
    folderId: number;
  }): Promise<string[] | undefined>;
  fetchMembers(params: {
    chat: ApiChat;
    memberFilter?: ChannelMembersFilter | undefined;
    offset?: number | undefined;
    query?: string | undefined;
    topMsgId?: number | undefined;
  }): Promise<{
    members: ApiChatMember[] | undefined;
    userStatusesById: Record<string, ApiUserStatus>;
  } | undefined>;
  fetchMergedResaleGifts(params: {
    giftIds: string[];
    offset?: string | undefined;
    limit?: number | undefined;
    attributesHash?: string | undefined;
    filter: ResaleGiftsFilterOptions;
  }): Promise<ApiTypeResaleStarGifts | WrappedError | undefined>;
  fetchMessage(params: {
    chat: ApiChat;
    messageId: number;
  }): Promise<'MESSAGE_DELETED' | {
    message: ApiMessage;
  } | undefined>;
  fetchMessagePublicForwards(params: {
    chat: ApiChat;
    messageId: number;
    offset?: string | undefined;
    limit?: number | undefined;
  }): Promise<{
    forwards?: ApiMessagePublicForward[] | undefined;
    count?: number | undefined;
    nextOffset?: string | undefined;
  } | undefined>;
  fetchMessageReactions(params: {
    ids: number[];
    chat: ApiChat;
  }): void;
  fetchMessageReactionsList(params: {
    chat: ApiChat;
    messageId: number;
    reaction?: ApiReaction | undefined;
    offset?: string | undefined;
  }): Promise<{
    nextOffset: string | undefined;
    reactions: ApiPeerReaction[];
    count: number;
  } | undefined>;
  fetchMessages(params: {
    chat: ApiChat;
    threadId?: ThreadId | undefined;
    offsetId?: number | undefined;
    isSavedDialog?: boolean | undefined;
    addOffset?: number | undefined;
    limit: number;
  }): Promise<{
    messages: ApiMessage[];
    users: ApiUser[];
    chats: ApiChat[];
    count: number;
    topics: ApiTopicWithState[];
  } | undefined>;
  fetchMessagesById(params: {
    chat: ApiChat;
    messageIds: number[];
  }): Promise<ApiMessage[] | undefined>;
  fetchMessageStatistics(params: {
    chat: ApiChat;
    messageId: number;
  }): Promise<ApiPostStatistics | undefined>;
  fetchMessageSummary(params: {
    chat: ApiChat;
    id: number;
    toLanguageCode?: string | undefined;
    tone?: string | undefined;
  }): Promise<ApiFormattedText | undefined>;
  fetchMessageViews(params: {
    chat: ApiChat;
    ids: number[];
    shouldIncrement?: boolean | undefined;
  }): Promise<{
    viewsInfo: {
      id: number;
      views: number | undefined;
      forwards: number | undefined;
      threadInfo: ApiThreadInfo | undefined;
    }[];
  } | undefined>;
  fetchMonetizationRevenueWithdrawalUrl(params: {
    peer: ApiPeer;
    currentPassword: string;
  }): Promise<WrappedError | {
    url: string;
  } | undefined>;
  fetchMyBoosts(): Promise<{
    boosts: ApiMyBoost[];
  } | undefined>;
  fetchNearestCountry(): Promise<string | undefined>;
  fetchNotificationExceptions(): Promise<Record<string, ApiPeerNotifySettings> | undefined>;
  fetchNotifyDefaultSettings(): Promise<{
    users: ApiPeerNotifySettings;
    groups: ApiPeerNotifySettings;
    channels: ApiPeerNotifySettings;
  } | undefined>;
  fetchOutboxReadDate(params: {
    chat: ApiChat;
    messageId: number;
  }): Promise<{
    date: number;
  } | undefined>;
  fetchPaidMessagesRevenue(params: {
    user: ApiUser;
    shouldRefundCharged?: boolean | undefined;
  }): Promise<number | undefined>;
  fetchPaidMessagesStarsAmount(user: ApiUser): Promise<number | undefined>;
  fetchPaidReactionPrivacy(): Promise<true | undefined>;
  fetchPasskeys(): Promise<{
    passkeys: ApiPasskey[];
  } | undefined>;
  fetchPeerColors(hash?: number): Promise<{
    colors: Record<number, ApiPeerColorOption<ApiPeerColorSet>>;
    hash: number | undefined;
  } | undefined>;
  fetchPeerProfileColors(hash?: number): Promise<{
    colors: Record<number, ApiPeerColorOption<ApiPeerProfileColorSet>>;
    hash: number | undefined;
  } | undefined>;
  fetchPeerProfileStories(params: {
    peer: ApiPeer;
    offsetId?: number | undefined;
  }): Promise<{
    count: number;
    stories: Record<number, ApiTypeStory>;
    pinnedIds: number[] | undefined;
  } | undefined>;
  fetchPeerSettings(peer: ApiPeer): Promise<{
    settings: ApiPeerSettings;
  } | undefined>;
  fetchPeerStories(params: {
    peer: ApiPeer;
  }): Promise<{
    stories: Record<number, ApiTypeStory>;
    lastReadStoryId: number | undefined;
  } | undefined>;
  fetchPeerStoriesByIds(params: {
    peer: ApiPeer;
    ids: number[];
  }): Promise<{
    stories: Record<number, ApiTypeStory>;
    pinnedIds?: undefined;
  } | {
    pinnedIds: number[] | undefined;
    stories: Record<number, ApiTypeStory>;
  } | undefined>;
  fetchPinnedDialogs(params: {
    listType: ChatListType;
  }): Promise<{
    dialogIds: string[];
    messages: ApiMessage[];
    chats: ApiChat[];
    users: ApiUser[];
  } | undefined>;
  fetchPinnedMessages(params: {
    chat: ApiChat;
    threadId: ThreadId;
  }): Promise<{
    messages: ApiMessage[];
  } | undefined>;
  fetchPopularAppBots(params: {
    offset?: string | undefined;
    limit?: number | undefined;
  }): Promise<{
    peerIds: string[];
    nextOffset: string | undefined;
  } | undefined>;
  fetchPremiumGifts(): Promise<{
    set: ApiStickerSet;
    stickers: ApiSticker[];
  } | undefined>;
  fetchPremiumPromo(): Promise<{
    promo: ApiPremiumPromo;
  } | undefined>;
  fetchPreparedInlineMessage(params: {
    bot: ApiUser;
    id: string;
  }): Promise<ApiPreparedInlineMessage | undefined>;
  fetchPreviewMedias(params: {
    bot: ApiUser;
  }): Promise<ApiBotPreviewMedia[] | undefined>;
  fetchPrivacySettings(privacyKey: ApiPrivacyKey): Promise<{
    rules: ApiPrivacySettings;
  } | undefined>;
  fetchProfilePhotos(params: {
    peer: ApiPeer;
    offset?: number | undefined;
    limit?: number | undefined;
  }): Promise<{
    count: number;
    photos: ApiPhoto[];
    nextOffsetId: number | undefined;
  } | undefined>;
  fetchPromoData(): Promise<ApiPromoData | undefined>;
  fetchQuickReplies(): Promise<{
    messages: ApiMessage[];
    quickReplies: ApiQuickReply[];
  } | undefined>;
  fetchRecentEmojiStatuses(hash?: string): Promise<{
    hash: string;
    emojiStatuses: ApiSticker[] | undefined;
  } | undefined>;
  fetchRecentReactions(params: {
    hash?: string | undefined;
  }): Promise<{
    hash: string;
    reactions: ApiReaction[];
  } | undefined>;
  fetchRecentStickers(params: {
    hash?: string | undefined;
  }): Promise<{
    hash: string;
    stickers: ApiSticker[];
  } | undefined>;
  fetchRecommendedChatFolders(): Promise<ApiChatFolder[] | undefined>;
  fetchResaleGifts(params: {
    giftId: string;
    offset?: string | undefined;
    limit?: number | undefined;
    attributesHash?: string | undefined;
    filter?: ResaleGiftsFilterOptions | undefined;
    forCraft?: boolean | undefined;
  }): Promise<ApiTypeResaleStarGifts | undefined>;
  fetchRichMessage(params: {
    chat: ApiChat;
    messageId: number;
  }): Promise<{
    message: ApiMessage;
  } | undefined>;
  fetchSavedChats(params: {
    parentPeer: ApiPeer;
    limit: number;
    offsetDate?: number | undefined;
    offsetPeer?: ApiPeer | undefined;
    offsetId?: number | undefined;
    withPinned?: boolean | undefined;
  }): Promise<ChatListData | undefined>;
  fetchSavedGifs(params: {
    hash?: string | undefined;
  }): Promise<{
    hash: string;
    gifs: ApiVideo[];
  } | undefined>;
  fetchSavedMusic(params: {
    user: ApiUser;
    offset: number;
    limit: number;
  }): Promise<{
    audios: ApiAudio[];
    count: number;
  } | undefined>;
  fetchSavedMusicIds(): Promise<string[] | undefined>;
  fetchSavedReactionTags(params: {
    hash?: string | undefined;
  }): Promise<{
    hash: string;
    tags: ApiSavedReactionTag[];
  } | undefined>;
  fetchSavedStarGifts(params: {
    peer: ApiPeer;
    offset?: string | undefined;
    limit?: number | undefined;
    filter?: GiftProfileFilterOptions | undefined;
    collectionId?: number | undefined;
  }): Promise<{
    gifts: ApiSavedStarGift[];
    nextOffset: string | undefined;
  } | undefined>;
  fetchSavedWallets(): Promise<ApiWalletSavedWallet[] | undefined>;
  fetchScheduledHistory(params: {
    chat: ApiChat;
  }): Promise<{
    messages: ApiMessage[];
  } | undefined>;
  fetchSeenBy(params: {
    chat: ApiChat;
    messageId: number;
  }): Promise<Record<string, number> | undefined>;
  fetchSendAs(params: {
    isForPaidReactions?: true | undefined;
    chat: ApiChat;
  }): Promise<ApiSendAsPeerId[] | undefined>;
  fetchShareThemeBackdrops(hash?: number): Promise<{
    backdrops: ApiShareThemeBackdrop[];
    hash: number;
  } | undefined>;
  fetchSimBindState(): Promise<void>;
  fetchSponsoredMessages(params: {
    peer: ApiPeer;
  }): Promise<{
    messages: ApiSponsoredMessage[];
  } | undefined>;
  fetchSponsoredPeer(params: {
    query: string;
  }): Promise<ApiSponsoredPeer | undefined>;
  fetchStarGiftActiveAuctions(): Promise<{
    auctions: ApiStarGiftAuctionState[];
  } | undefined>;
  fetchStarGiftAuctionAcquiredGifts(params: {
    giftId: string;
  }): Promise<{
    gifts: ApiStarGiftAuctionAcquiredGift[];
  } | undefined>;
  fetchStarGiftAuctionState(params: {
    giftId?: string | undefined;
    slug?: string | undefined;
    version?: number | undefined;
  }): Promise<ApiStarGiftAuctionState | undefined>;
  fetchStarGiftCollections(params: {
    peer: ApiPeer;
    hash?: string | undefined;
  }): Promise<{
    collections: ApiStarGiftCollection[];
  } | undefined>;
  fetchStarGifts(): Promise<{
    gifts: ApiStarGiftRegular[];
    chats: ApiChat[];
    users: ApiUser[];
  } | undefined>;
  fetchStarGiftUpgradeAttributes(params: {
    giftId: string;
  }): Promise<{
    attributes: ApiStarGiftAttribute[];
  } | undefined>;
  fetchStarGiftUpgradePreview(params: {
    giftId: string;
  }): Promise<ApiStarGiftUpgradePreview | undefined>;
  fetchStarGiftWithdrawalUrl(params: {
    inputGift: ApiRequestInputSavedStarGift;
    password: string;
  }): Promise<WrappedError | {
    url: string;
  } | undefined>;
  fetchStarsGiftOptions(params: {
    chat?: ApiChat | undefined;
  }): Promise<ApiStarTopupOption[] | undefined>;
  fetchStarsGiveawayOptions(): Promise<ApiStarGiveawayOption[] | undefined>;
  fetchStarsStatus(params?: {
    isTon?: boolean | undefined;
  }): Promise<{
    nextHistoryOffset: string | undefined;
    history: ApiStarsTransaction[] | undefined;
    nextSubscriptionOffset: string | undefined;
    subscriptions: ApiStarsSubscription[] | undefined;
    balance: ApiTypeCurrencyAmount;
  } | undefined>;
  fetchStarsSubscriptions(params: {
    offset?: string | undefined;
    limit?: number | undefined;
    peer?: ApiPeer | undefined;
  }): Promise<{
    nextOffset: string | undefined;
    subscriptions: ApiStarsSubscription[];
    balance: ApiTypeCurrencyAmount;
  } | undefined>;
  fetchStarsTopupOptions(): Promise<ApiStarTopupOption[] | undefined>;
  fetchStarsTransactions(params: {
    peer?: ApiPeer | undefined;
    offset?: string | undefined;
    limit?: number | undefined;
    isInbound?: boolean | undefined;
    isOutbound?: boolean | undefined;
    isTon?: boolean | undefined;
    shouldIgnoreErrors?: boolean | undefined;
  }): Promise<{
    nextOffset: string | undefined;
    history: ApiStarsTransaction[] | undefined;
    balance: ApiTypeCurrencyAmount;
  } | undefined>;
  fetchStatisticsAsyncGraph(params: {
    token: string;
    x?: number | undefined;
    isPercentage?: boolean | undefined;
  }): Promise<StatisticsGraph | undefined>;
  fetchStickers(params: {
    stickerSetInfo: ApiStickerSetInfo;
  }): Promise<{
    set: ApiStickerSet;
    stickers: ApiSticker[];
    packs: Record<string, ApiSticker[]>;
  } | undefined>;
  fetchStickerSets(params: {
    hash?: string | undefined;
  }): Promise<{
    hash: string;
    sets: ApiStickerSet[];
  } | undefined>;
  fetchStickersForEmoji(params: {
    emoji: string;
    hash?: string | undefined;
  }): Promise<{
    stickers: ApiSticker[];
    hash: string;
  } | undefined>;
  fetchStoriesArchive(params: {
    peer: ApiPeer;
    offsetId?: number | undefined;
  }): Promise<{
    count: number;
    stories: Record<number, ApiTypeStory>;
    pinnedIds: number[] | undefined;
  } | undefined>;
  fetchStoriesMaxIds(params: { peers: ApiPeer[] }): Promise<{ maxId?: number }[] | undefined>;
  fetchStoriesViews(params: {
    peer: ApiPeer;
    storyIds: number[];
  }): Promise<{
    views: ApiStoryViews;
  } | undefined>;
  fetchStoryLink(params: {
    peer: ApiPeer;
    storyId: number;
  }): Promise<string | undefined>;
  fetchStoryPublicForwards(params: {
    chat: ApiChat;
    storyId: number;
    offset?: string | undefined;
    limit?: number | undefined;
  }): Promise<{
    publicForwards: (ApiMessagePublicForward | ApiStoryPublicForward)[] | undefined;
    count?: number | undefined;
    nextOffset?: string | undefined;
  } | undefined>;
  fetchStoryStatistics(params: {
    chat: ApiChat;
    storyId: number;
  }): Promise<ApiPostStatistics | undefined>;
  fetchStoryViewList(params: {
    peer: ApiPeer;
    storyId: number;
    areJustContacts?: true | undefined;
    areReactionsFirst?: true | undefined;
    query?: string | undefined;
    limit?: number | undefined;
    offset?: string | undefined;
  }): Promise<{
    views: ApiTypeStoryView[];
    nextOffset: string | undefined;
    reactionsCount: number;
    viewsCount: number;
  } | undefined>;
  fetchStoryWeather(params: {
    botUsername: string;
    latitude: number;
    longitude: number;
  }): Promise<{
    emoji: string;
    temperatureC: number;
  } | undefined>;
  fetchTemporaryPaymentPassword(password: string): Promise<WrappedError | {
    value: string;
    validUntil: number;
  } | undefined>;
  fetchTimezones(hash?: number): Promise<{
    timezones: ApiTimezone[];
    hash: number;
  } | undefined>;
  fetchTonAvailableBalance(): Promise<ApiTonAmount | undefined>;
  fetchTonGifts(): Promise<{
    set: ApiStickerSet;
    stickers: ApiSticker[];
  } | undefined>;
  fetchTopicById(params: {
    chat: ApiChat;
    topicId: number;
  }): Promise<{
    topic: ApiTopicWithState;
    messages: ApiMessage[];
  } | undefined>;
  fetchTopics(params: {
    chat: ApiChat;
    query?: string | undefined;
    offsetTopicId?: number | undefined;
    offsetId?: number | undefined;
    offsetDate?: number | undefined;
    limit?: number | undefined;
    shouldIgnoreErrors?: boolean | undefined;
  }): Promise<{
    topics: ApiTopicWithState[];
    messages: ApiMessage[];
    count: number;
    shouldOrderByCreateDate?: boolean | undefined;
    draftsById: Record<number, ApiDraft | undefined>;
  } | undefined>;
  fetchTopicsByIds(params: {
    chat: ApiChat;
    topicIds: number[];
    shouldIgnoreErrors?: boolean | undefined;
  }): Promise<{
    topics: ApiTopicWithState[];
    messages: ApiMessage[];
  } | undefined>;
  fetchTopPeers(params: {
    category: ApiTopPeerCategory;
  }): Promise<ApiTopPeersResult | undefined>;
  fetchTopReactions(params: {
    hash?: string | undefined;
  }): Promise<{
    hash: string;
    reactions: ApiReaction[];
  } | undefined>;
  fetchTranscriptionLangs(params: {
    peer?: ApiPeer | undefined;
  }): Promise<string[] | undefined>;
  fetchTranscriptionModels(params: {
    version: number;
  }): Promise<ApiTranscriptionModel[] | undefined>;
  fetchUniqueStarGift(params: {
    slug: string;
  }): Promise<ApiStarGiftUnique | WrappedError | undefined>;
  fetchUniqueStarGiftValueInfo(params: {
    slug: string;
  }): Promise<ApiUniqueStarGiftValueInfo | undefined>;
  fetchUnreadMentions(params: {
    chat: ApiChat;
    threadId?: ThreadId | undefined;
    offsetId?: number | undefined;
    addOffset?: number | undefined;
    maxId?: number | undefined;
    minId?: number | undefined;
  }): Promise<{
    totalCount: number;
    messages: ApiMessage[];
    topics: ApiTopicWithState[];
  } | undefined>;
  fetchUnreadPollVotes(params: {
    chat: ApiChat;
    threadId?: ThreadId | undefined;
    offsetId?: number | undefined;
    addOffset?: number | undefined;
    maxId?: number | undefined;
    minId?: number | undefined;
  }): Promise<{
    totalCount: number;
    messages: ApiMessage[];
    topics: ApiTopicWithState[];
  } | undefined>;
  fetchUnreadReactions(params: {
    chat: ApiChat;
    threadId?: ThreadId | undefined;
    offsetId?: number | undefined;
    addOffset?: number | undefined;
    maxId?: number | undefined;
    minId?: number | undefined;
  }): Promise<{
    totalCount: number;
    messages: ApiMessage[];
    topics: ApiTopicWithState[];
  } | undefined>;
  fetchUsers(params: {
    users: ApiUser[];
  }): Promise<{
    users: ApiUser[];
    userStatusesById: Record<string, ApiUserStatus>;
  } | undefined>;
  fetchWalletBalances(params: {
    fiatCurrency?: string | undefined;
  }): Promise<ApiWalletBalance[] | undefined>;
  fetchWalletCollectibleRequest(params: {
    user: ApiUser;
  }): Promise<ApiPaymentRequest | undefined>;
  fetchWalletCollectibles(params: {
    offset?: string | undefined;
    limit?: number | undefined;
  }): Promise<{
    collectibles: ApiWalletCollectible[];
    nextOffset: string | undefined;
  } | undefined>;
  // The connected apps, and their requests that wait for an answer
  fetchWalletConnections(): Promise<{
    connections: ApiWalletConnection[];
    requests: ApiWalletAppRequest[];
  } | undefined>;
  fetchWalletKeyRotationFee(): Promise<ApiAmount | undefined>;
  fetchWalletOwners(params: {
    addresses: string[];
  }): Promise<{
    peerIdsByAddress: Record<string, string>;
    users: ApiUser[];
  } | undefined>;
  fetchWalletStaking(): Promise<ApiWalletStakingInfo | undefined>;
  fetchWalletState(): Promise<ApiWalletState | undefined>;
  fetchWalletTopUpUrl(params: {
    assetId: string;
    fiatCurrency?: string | undefined;
  }): Promise<ApiWalletResult<{ url: string }> | undefined>;
  fetchWalletTransactions(params: {
    assetId?: string | undefined;
    offset?: string | undefined;
    limit?: number | undefined;
  }): Promise<{
    transactions: ApiWalletTransaction[];
    nextOffset: string | undefined;
  } | undefined>;
  fetchWalletUserRequest(params: {
    user: ApiUser;
    assetId: string;
  }): Promise<ApiPaymentRequest | undefined>;
  fetchWallpapers(): Promise<{
    wallpapers: ApiWallpaper[];
  } | undefined>;
  fetchWebAuthorizations(): Promise<{
    webAuthorizations: Record<number | string, ApiWebSession>;
  } | undefined>;
  fetchWebPage(params: {
    url: string;
    hash?: number | undefined;
  }): Promise<ApiWebPage | undefined>;
  fetchWebPagePreview(params: {
    text: ApiFormattedText;
  }): Promise<ApiWebPage | undefined>;
  fetchWidgetPublicData(params: {
    chat: ApiChat;
    messageId: number;
    hash?: string | undefined;
  }): Promise<{
    period: number;
    data: string | undefined;
    hash: string | undefined;
  } | undefined>;
  findFirstMessageIdAfterDate(params: {
    chat: ApiChat;
    timestamp: number;
  }): Promise<number | undefined>;
  forgetWalletKeys(): Promise<ApiWalletState | undefined>;
  forwardApiMessages(params: ForwardMessagesParams): Promise<void>;
  forwardMessages(params: ForwardMessagesParams): Promise<void>;
  forwardMessagesLocal(params: ForwardMessagesParams): Promise<{
    messageIds: number[];
    localMessages: ApiMessage[];
  }>;
  fulfillStarsSubscription(params: {
    peer?: ApiPeer | undefined;
    subscriptionId: string;
  }): Promise<boolean | undefined>;
  getChatByPhoneNumber(phoneNumber: string): Promise<{
    chat: ApiChat;
    user: ApiUser | undefined;
  } | undefined>;
  getChatByUsername(username: string, referrer?: string): Promise<{
    chat: ApiChat;
    user: ApiUser | undefined;
  } | undefined>;
  getGroupCall(params: {
    call: Partial<ApiGroupCall>;
  }): Promise<{
    groupCall: ApiGroupCall;
  } | undefined>;
  getPasswordInfo(): Promise<{
    hint: string | undefined;
    hasPassword: boolean;
  } | undefined>;
  getPaymentForm(inputInvoice: ApiRequestInputInvoice, theme?: ApiThemeParameters): Promise<ApiPaymentFormRegular
  | ApiPaymentFormStars | ApiPaymentFormStarGift | { error: string } | undefined>;
  getPremiumGiftCodeOptions(params: {
    chat?: ApiChat | undefined;
  }): Promise<ApiPremiumGiftCodeOption[] | undefined>;
  getReceipt(chat: ApiChat, msgId: number): Promise<{
    receipt: ApiReceipt;
  } | undefined>;
  hideAllChatJoinRequests(params: {
    peer: ApiChat;
    isApproved: boolean;
    link?: string | undefined;
  }): Promise<true | undefined>;
  hideChatJoinRequest(params: {
    peer: ApiChat;
    user: ApiUser;
    isApproved: boolean;
  }): Promise<true | undefined>;
  hidePeerSettingsBar(peer: ApiPeer): Promise<boolean | undefined>;
  identifyWalletPhrase(params: {
    words: string[];
  }): Promise<{ address: string } | undefined>;
  importChatInvite(params: {
    hash: string;
    theme?: ApiThemeParameters | undefined;
  }): Promise<ApiChatInviteJoinWebView | {
    type: 'ok';
    chat: ApiChat;
  } | undefined>;
  importContact(params: {
    phone?: string | undefined;
    firstName?: string | undefined;
    lastName?: string | undefined;
  }): Promise<string | undefined>;
  importContactToken(params: {
    token: string;
  }): Promise<ApiUser | WrappedError | undefined>;
  importNoPaidMessagesToken(params: {
    user: ApiUser;
    token: string;
  }): Promise<ApiUser | WrappedError | undefined>;
  incrementLocalMessagesCounter(): void;
  initPasskeyRegistration(): Promise<ApiPasskeyRegistrationOption | undefined>;
  installStickerSet(params: {
    stickerSetId: string;
  }): Promise<void>;
  inviteUsersToBot(params: {
    bot: ApiUser;
    users: ApiUser[];
  }): Promise<{
    isInvited: boolean;
    errorMessage?: string;
  } | WrappedError | undefined>;
  invokeWebViewCustomMethod(params: {
    bot: ApiUser;
    customMethod: string;
    parameters: string;
  }): Promise<{
    result: object;
  } | {
    error: string;
  }>;
  // Makes a connection of the wallet's own, whose link the user pastes into an app
  issueWalletConnection(params: {
    name: string;
  } & ApiWalletCredentials): Promise<ApiWalletResult<{
    connection: ApiWalletConnection;
    uri: string;
  }> | undefined>;
  issueWalletToken(params: {
    assetId: string;
    amount: bigint;
    memo?: string | undefined;
  } & ApiWalletCredentials): Promise<ApiWalletResult<ApiWalletTransaction> | undefined>;
  joinChannel(params: {
    channelId: string;
    theme?: ApiThemeParameters | undefined;
    isForNews?: boolean | undefined;
  }): Promise<ApiChatInviteJoinWebView | {
    type: 'ok';
  } | undefined>;
  joinChatlistInvite(params: {
    slug: string;
    peers: ApiChat[];
  }): Promise<true | undefined>;
  joinGroupCall(params: {
    call: ApiGroupCall;
    inviteHash?: string | undefined;
    params: JoinGroupCallPayload;
    joinAs?: ApiPeer | undefined;
  }): Promise<ApiGroupCall | undefined>;
  joinGroupCallPresentation(params: {
    call: ApiGroupCall;
    params: JoinGroupCallPayload;
  }): Promise<true | undefined>;
  keepWalletPhrase(params: {
    words: string[];
  } & ApiWalletCredentials): Promise<ApiWalletResult<ApiWalletState> | undefined>;
  launchPrepaidGiveaway(params: {
    chat: ApiChat;
    giveawayId: string;
    paymentPurpose: ApiInputStorePaymentPurpose;
  }): Promise<true | undefined>;
  leaveChannel(params: {
    chat: ApiChat;
  }): Promise<true | undefined>;
  leaveChatlist(params: {
    folderId: number;
    peers: ApiChat[];
  }): Promise<true | undefined>;
  leaveGroupCall(params: {
    call: ApiGroupCall;
    isPageUnload?: boolean | undefined;
    source?: number | undefined;
  }): Promise<true | undefined> | undefined;
  leaveGroupCallPresentation(params: {
    call: ApiGroupCall;
  }): Promise<true | undefined>;
  loadAttachBot(params: {
    bot: ApiUser;
  }): Promise<{
    bot: ApiAttachBot;
  } | undefined>;
  loadAttachBots(params: {
    hash?: string | undefined;
  }): Promise<{
    hash: string;
    bots: Record<number | string, ApiAttachBot>;
  } | undefined>;
  loadPollOptionResults(params: {
    chat: ApiChat;
    messageId: number;
    option?: string | undefined;
    offset?: string | undefined;
    limit?: number | undefined;
    shouldResetVoters?: boolean | undefined;
  }): Promise<{
    count: number;
    votes: {
      peerId: string;
      date: number;
    }[];
    nextOffset: string | undefined;
    shouldResetVoters: boolean | undefined;
  } | undefined>;
  markMessageListRead(params: {
    chat: ApiChat;
    threadId: ThreadId;
    maxId?: number | undefined;
  }): Promise<void>;
  markMessagesRead(params: {
    chat: ApiChat;
    messageIds: number[];
  }): Promise<void>;
  markStoryRead(params: {
    peer: ApiPeer;
    storyId: number;
  }): Promise<number[] | undefined>;
  migrateChat(chat: ApiChat): Promise<ApiChat | undefined>;
  moveGiftToWallet(params: {
    giftId: string;
    shouldKeepOnProfile?: boolean | undefined;
  } & ApiWalletCredentials): Promise<ApiWalletResult<{ giftId: string }> | undefined>;
  moveWalletCollectibleToGifts(params: {
    address: string;
  } & ApiWalletCredentials): Promise<ApiWalletResult<ApiWalletTransaction> | undefined>;
  openWalletConnectionLink(params: {
    uri: string;
  }): Promise<ApiWalletResult<ApiWalletConnectionProposal> | undefined>;
  parseWalletInput(input: string): Promise<ApiPaymentRequest | undefined>;
  payCheckout(params: {
    checkoutId: string;
    optionId: string;
    cardToken?: string | undefined;
  }): Promise<ApiWalletResult<{ status: ApiCheckoutStatus }> | undefined>;
  pinMessage(params: {
    chat: ApiChat;
    messageId: number;
    isUnpin: boolean;
    isOneSide?: boolean | undefined;
    isSilent?: boolean | undefined;
  }): Promise<void>;
  postStory(params: {
    peer: ApiPeer;
    media: ApiStoryMediaInput;
    caption?: ApiFormattedText | undefined;
    privacy: ApiInputPrivacyRules;
    period: number;
    isPinned?: boolean | undefined;
    isNoForwards?: boolean | undefined;
    albumIds?: number[] | undefined;
    mediaAreas?: ApiInputStoryMediaArea[] | undefined;
    music?: ApiAudio | undefined;
    fwdFrom?: { peer: ApiPeer; storyId: number } | undefined;
    randomId: string;
  }, onProgress?: ApiOnProgress): Promise<ApiStoryPostingResult | undefined>;
  prepareWalletKeyRotation(credentials: ApiWalletCredentials): Promise<
    ApiWalletResult<{ words: string[] }> | undefined>;
  prolongWebView(params: {
    isSilent?: boolean | undefined;
    peer: ApiPeer;
    bot: ApiUser;
    queryId: string;
    replyInfo?: ApiInputMessageReplyInfo | undefined;
    sendAs?: ApiPeer | undefined;
  }): Promise<boolean | undefined>;
  provideAuthCode(code: string): void;
  provideAuthPassword(password: string): void;
  provideAuthPhoneNumber(phoneNumber: string): void;
  provideAuthRegistration(registration: {
    firstName: string;
    lastName: string;
  }): void;
  provideRecoveryEmailCode(code: string): void;
  quoteWalletCollectible(params: {
    address: string;
    request: ApiPaymentRequest;
  }): Promise<ApiWalletResult<{ fee?: ApiAmount }> | undefined>;
  // `address`: a collectible that moves to the gifts; `giftId`: a gift that moves to the wallet
  quoteWalletGiftMove(params: { address: string } | { giftId: string }): Promise<
    ApiWalletResult<{ fee?: ApiAmount }> | undefined>;
  quoteWalletPayment(params: {
    request: ApiPaymentRequest;
    amount: bigint;
  }): Promise<ApiWalletResult<ApiPaymentQuote> | undefined>;
  rateFeedPost(params: {
    chat: ApiChat;
    messageId: number;
    isLike: boolean;
  }): Promise<true | undefined>;
  readAllMentions(params: {
    chat: ApiChat;
    threadId?: ThreadId | undefined;
  }): Promise<void>;
  readAllPollVotes(params: {
    chat: ApiChat;
    threadId?: ThreadId | undefined;
  }): Promise<void>;
  readAllReactions(params: {
    chat: ApiChat;
    threadId?: ThreadId | undefined;
  }): Promise<void>;
  readFeed(params: {
    maxPosition: ApiFeedPosition;
  }): Promise<true | undefined>;
  receivedCall(params: {
    call: ApiPhoneCall;
  }): Promise<boolean | undefined>;
  registerDevice(params: {
    token: string;
    otherIds: string[];
    secret: Uint8Array<ArrayBuffer>;
    connection?: ApiAccountConnection | undefined;
  }): Promise<boolean | undefined>;
  registerPasskey(credentialJson: RegistrationResponseJSON): Promise<ApiPasskey | undefined>;
  removeRecentSticker(params: {
    sticker: ApiSticker;
  }): Promise<boolean | undefined> | undefined;
  removeSavedWallet(params: {
    address: string;
  } & ApiWalletCredentials): Promise<ApiWalletResult<{ address: string }> | undefined>;
  reorderUsernames(params: {
    usernames: string[];
    chatId?: string | undefined;
  }): Promise<boolean | undefined>;
  replaceWallet(params: {
    // Words import a wallet, `savedAddress` restores one kept here; without either the backend creates one
    words?: string[] | undefined;
    savedAddress?: string | undefined;
    shouldSaveCurrent?: boolean | undefined;
  } & ApiWalletCredentials): Promise<ApiWalletResult<ApiWalletState> | undefined>;
  reportChannelSpam(params: {
    peer: ApiPeer;
    chat: ApiChat;
    messageIds: number[];
  }): Promise<boolean | undefined>;
  reportEphemeralMessage(params: {
    chat: ApiChat;
    messageId: number;
    option: string;
    description: string;
  }): Promise<ApiMessageReportResult | undefined>;
  reportFeedEvent(params: {
    event: ApiFeedEvent;
  }): Promise<void>;
  reportMessageReaction(params: {
    chat: ApiChat;
    messageId: number;
    reactorPeer: ApiPeer;
  }): Promise<true | undefined>;
  reportMessages(params: {
    peer: ApiPeer;
    messageIds: number[];
    description: string;
    option: string;
  }): Promise<{
    result: ApiMessageReportResult;
    error: undefined;
  } | {
    result: undefined;
    error: string;
  } | undefined>;
  reportMessagesDelivery(params: {
    chat: ApiChat;
    messageIds: number[];
  }): Promise<boolean | undefined>;
  reportNotSpam(user: ApiUser): Promise<true | undefined>;
  reportPeer(params: {
    peer: ApiPeer;
    reason: ApiReportReason;
    description?: string | undefined;
  }): Promise<boolean | undefined>;
  reportProfilePhoto(params: {
    peer: ApiPeer;
    photo: ApiPhoto;
    reason: ApiReportReason;
    description?: string | undefined;
  }): Promise<boolean | undefined>;
  reportSpam(userOrChat: ApiPeer): Promise<true | undefined>;
  reportSponsoredMessage(params: {
    randomId: string;
    option: string;
  }): Promise<ApiSponsoredMessageReportResult | undefined>;
  reportStory(params: {
    peer: ApiPeer;
    storyId: number;
    description: string;
    option: string;
  }): Promise<{
    result: ApiMessageReportResult;
    error: undefined;
  } | {
    result: undefined;
    error: string;
  } | undefined>;
  requestAppWebView(params: {
    peer: ApiPeer;
    app: ApiBotApp;
    startParam?: string | undefined;
    mode?: string | undefined;
    theme?: ApiThemeParameters | undefined;
    isWriteAllowed?: boolean | undefined;
  }): Promise<{
    url: string;
    isFullscreen: boolean;
    isSameOrigin: true | undefined;
  } | undefined>;
  requestBotUrlAuth(params: {
    chat: ApiChat;
    buttonId: number;
    messageId: number;
  }): Promise<ApiUrlAuthResult | undefined>;
  requestCall(params: {
    user: ApiUser;
    isVideo?: boolean | undefined;
  }): Promise<ApiPhoneCall | undefined>;
  requestChatUpdate(params: {
    chat: ApiChat;
    lastLocalMessage?: ApiMessage | undefined;
    noLastMessage?: boolean | undefined;
  }): Promise<{ aiStyle?: ApiAiComposeStyle } | undefined>;
  requestLinkUrlAuth(params: {
    url: string;
  }): Promise<ApiUrlAuthResult | undefined>;
  requestMainWebView(params: {
    peer: ApiPeer;
    bot: ApiUser;
    startParam?: string | undefined;
    mode?: string | undefined;
    theme?: ApiThemeParameters | undefined;
  }): Promise<{
    url: string;
    queryId: string | undefined;
    isFullscreen: boolean;
    isSameOrigin: true | undefined;
  } | undefined>;
  requestSimpleWebView(params: {
    bot: ApiUser;
    url?: string | undefined;
    theme?: ApiThemeParameters | undefined;
    startParam?: string | undefined;
    isFromSwitchWebView?: boolean | undefined;
    isFromSideMenu?: boolean | undefined;
  }): Promise<{
    url: string;
    isSameOrigin: true | undefined;
  } | undefined>;
  requestWebView(params: {
    isSilent?: boolean | undefined;
    peer: ApiPeer;
    bot: ApiUser;
    url?: string | undefined;
    startParam?: string | undefined;
    replyInfo?: ApiInputMessageReplyInfo | undefined;
    theme?: ApiThemeParameters | undefined;
    sendAs?: ApiPeer | undefined;
    isFromBotMenu?: boolean | undefined;
    isFullscreen?: boolean | undefined;
  }): Promise<{
    url: string;
    queryId: string | undefined;
    isFullScreen: boolean;
    isSameOrigin: true | undefined;
  } | undefined>;
  rescheduleMessage(params: {
    chat: ApiChat;
    message: ApiMessage;
    scheduledAt: number;
    scheduleRepeatPeriod?: number | undefined;
  }): Promise<void>;
  resetTopPeerRating(params: {
    category: ApiTopPeerCategory;
    peer: ApiPeer;
  }): Promise<boolean | undefined>;
  resolveBusinessChatLink(params: {
    slug: string;
  }): Promise<{
    chatLink: ApiChatLink;
  } | undefined>;
  resolveStarGiftOffer(params: {
    offerMsgId: number;
    shouldDecline?: boolean | undefined;
  }): Promise<true | undefined>;
  respondWalletAppRequest(params: {
    requestId: string;
    isApproved: boolean;
  } & ApiWalletCredentials): Promise<ApiWalletResult<{ requestId: string }> | undefined>;
  // `connection` is set for an approved proposal
  respondWalletConnection(params: {
    proposalId: string;
    isApproved: boolean;
  } & ApiWalletCredentials): Promise<ApiWalletResult<{ connection?: ApiWalletConnection }> | undefined>;
  restartAuth(): void;
  restartAuthWithPasskey(credentialJson: AuthenticationResponseJSON): void;
  restartAuthWithQr(): void;
  saveAiTone(params: {
    tone: ApiInputAiComposeTone;
    unsave?: boolean | undefined;
  }): Promise<boolean | undefined>;
  saveCloseFriends(userIds: string[]): Promise<true | undefined>;
  saveDefaultSendAs(params: {
    sendAs: ApiPeer;
    chat: ApiChat;
  }): Promise<boolean | undefined>;
  saveDraft(params: {
    chat: ApiChat;
    draft?: ApiDraft | undefined;
    // Name the thread or the user whose draft is cleared
    replyInfo?: ApiInputReplyInfo | undefined;
    monoforumPeer?: ApiPeer | undefined;
  }): Promise<boolean | undefined>;
  saveGif(params: {
    gif: ApiVideo;
    shouldUnsave?: boolean | undefined;
  }): Promise<true | undefined> | undefined;
  saveMusic(params: {
    audio: ApiAudio;
    shouldRemove?: boolean | undefined;
    afterAudio?: ApiAudio | undefined;
  }): Promise<true | undefined> | undefined;
  saveStarGift(params: {
    inputGift: ApiRequestInputSavedStarGift;
    shouldUnsave?: boolean | undefined;
  }): Promise<boolean | undefined>;
  searchChats(params: {
    query: string;
  }): Promise<{
    accountResultIds: string[];
    globalResultIds: string[];
  } | undefined>;
  searchCustomEmojiByEmoticons(params: {
    emoticons: string[];
  }): Promise<{
    documentIds: string[];
  } | undefined>;
  searchEmojiStickerSets(params: {
    query: string;
  }): Promise<{
    hash: string;
    sets: ApiStickerSet[];
  } | undefined>;
  searchGifs(params: {
    query: string;
    offset?: string | undefined;
    username?: string | undefined;
  }): Promise<{
    nextOffset: string | undefined;
    gifs: ApiVideo[];
  } | undefined>;
  searchMessagesGlobal(params: {
    query: string;
    offsetRate?: number | undefined;
    offsetPeer?: ApiPeer | undefined;
    offsetId?: number | undefined;
    limit: number;
    type?: ApiGlobalMessageSearchType | undefined;
    context?: ApiMessageSearchContext | undefined;
    minDate?: number | undefined;
    maxDate?: number | undefined;
  }): Promise<SearchResults | undefined>;
  searchMessagesInChat(params: {
    peer: ApiPeer;
    isSavedDialog?: boolean | undefined;
    savedTag?: ApiReaction | undefined;
    type?: 'text' | 'media' | 'channels' | 'documents' | 'gif' | 'audio' | 'voice' | 'profilePhoto' | 'links'
      | 'publicPosts' | 'polls' | undefined;
    query?: string | undefined;
    threadId?: ThreadId | undefined;
    offsetId?: number | undefined;
    addOffset?: number | undefined;
    limit: number;
    minDate?: number | undefined;
    maxDate?: number | undefined;
    fromPeer?: ApiPeer | undefined;
  }): Promise<SearchResults | undefined>;
  searchPublicPosts(params: {
    hashtag?: string | undefined;
    query?: string | undefined;
    offsetRate?: number | undefined;
    offsetPeer?: ApiPeer | undefined;
    offsetId?: number | undefined;
    limit?: number | undefined;
  }): Promise<SearchResults | undefined>;
  searchStickers(params: {
    query: string;
    hash?: string | undefined;
  }): Promise<{
    hash: string;
    sets: ApiStickerSet[];
  } | undefined>;
  searchStickersGlobal(params: {
    query: string;
    emoticon?: string | undefined;
    langCode: string;
    offset?: number | undefined;
    isEmoji?: boolean | undefined;
  }): Promise<{
    stickers: ApiSticker[];
    nextOffset: number | undefined;
  } | undefined>;
  sendBotRequestedPeer(params: {
    chat: ApiChat;
    messageId: number;
    buttonId: number;
    requestedPeers: ApiPeer[];
  }): Promise<true | undefined>;
  sendEmojiInteraction(params: {
    chat: ApiChat;
    messageId: number;
    emoticon: string;
    timestamps: number[];
  }): Promise<boolean | undefined>;
  sendEphemeralMessage(params: EphemeralMessageParams & {
    localMessage?: ApiMessage | undefined;
  }, onProgress?: ApiOnProgress): Promise<{
    previousLocalId: number;
    id: number;
    ephemeralBotId?: string | undefined;
    ephemeralId?: number | undefined;
    ephemeralReceiverId?: string | undefined;
    anchorMsgId?: number | undefined;
    ephemeralRandomId?: string | undefined;
    ephemeralTopMsgId?: number | undefined;
    isEphemeral?: true | undefined;
    chatId: string;
    content: MediaContent;
    date: number;
    isOutgoing: boolean;
    ttlPeriod?: number | undefined;
    senderId?: string | undefined;
    replyInfo?: ApiReplyInfo | undefined;
    suggestedPostInfo?: ApiInputSuggestedPostInfo | undefined;
    sendingState?: 'messageSendingStatePending' | 'messageSendingStateFailed' | undefined;
    forwardInfo?: ApiMessageForwardInfo | undefined;
    isDeleting?: boolean | undefined;
    viewsCount?: number | undefined;
    forwardsCount?: number | undefined;
    isEdited?: boolean | undefined;
    editDate?: number | undefined;
    isMentioned?: boolean | undefined;
    isMediaUnread?: boolean | undefined;
    groupedId?: string | undefined;
    isInAlbum?: boolean | undefined;
    hasUnreadMention?: boolean | undefined;
    inlineButtons?: ApiKeyboardButtons | undefined;
    keyboardButtons?: ApiKeyboardButtons | undefined;
    keyboardPlaceholder?: string | undefined;
    isKeyboardSingleUse?: boolean | undefined;
    isKeyboardSelective?: boolean | undefined;
    isKeyboardFullHeight?: boolean | undefined;
    viaBotId?: string | undefined;
    viaBusinessBotId?: string | undefined;
    guestChatViaId?: string | undefined;
    postAuthorTitle?: string | undefined;
    isScheduled?: boolean | undefined;
    scheduleRepeatPeriod?: number | undefined;
    shouldHideKeyboardButtons?: boolean | undefined;
    isHideKeyboardSelective?: boolean | undefined;
    isFromScheduled?: boolean | undefined;
    isSilent?: boolean | undefined;
    isPinned?: boolean | undefined;
    seenByDates?: Record<string, number> | undefined;
    isProtected?: boolean | undefined;
    isForwardingAllowed?: boolean | undefined;
    transcriptionId?: string | undefined;
    isTranscriptionError?: boolean | undefined;
    reactors?: {
      nextOffset?: string | undefined;
      count: number;
      reactions: ApiPeerReaction[];
    } | undefined;
    reactions?: ApiReactions | undefined;
    hasComments?: boolean | undefined;
    readDate?: number | undefined;
    savedPeerId?: string | undefined;
    senderBoosts?: number | undefined;
    factCheck?: ApiFactCheck | undefined;
    effectId?: string | undefined;
    isInvertedMedia?: true | undefined;
    isVideoProcessingPending?: true | undefined;
    areReactionsPossible?: true | undefined;
    reportDeliveryUntilDate?: number | undefined;
    paidMessageStars?: number | undefined;
    restrictionReasons?: ApiRestrictionReason[] | undefined;
    summaryLanguageCode?: string | undefined;
    fromRank?: string | undefined;
    isTypingDraft?: boolean | undefined;
    typingDraft?: {
      canStop?: true | undefined;
      shouldKeepOnStop?: true | undefined;
    } | undefined;
    shouldSkipTypingAnimation?: true | undefined;
    wasTypingDraft?: boolean | undefined;
  } | undefined>;
  sendEphemeralMessageLocal(params: EphemeralMessageParams): ApiMessage;
  sendInlineBotResult(params: {
    chat: ApiChat;
    replyInfo?: ApiInputMessageReplyInfo | undefined;
    resultId: string;
    queryId: string;
    sendAs?: ApiPeer | undefined;
    isSilent?: boolean | undefined;
    scheduleDate?: number | undefined;
    allowPaidStars?: number | undefined;
  }): Promise<{ isSent: boolean; error?: string } | undefined>;
  sendMessage(params: SendMessageParams, onProgress?: ApiOnProgress): Promise<void>;
  sendMessageAction(params: {
    peer: ApiPeer;
    threadId?: ThreadId | undefined;
    action: ApiSendMessageAction;
  }): Promise<boolean | undefined>;
  sendMessageLocal(params: SendMessageParams): Promise<{
    paidMessageStars?: number | undefined;
    sendingState?: 'messageSendingStatePending' | undefined;
    scheduleRepeatPeriod: number | undefined;
    isForwardingAllowed: true;
    isInvertedMedia: true | undefined;
    effectId: string | undefined;
    isScheduled?: true | undefined;
    isInAlbum?: true | undefined;
    groupedId?: string | undefined;
    id: number;
    chatId: string;
    content: {
      sticker: ApiSticker | undefined;
      video: ApiVideo | undefined;
      audio: ApiAudio | undefined;
      contact: ApiContact | undefined;
      storyData: {
        '@type'?: 'story' | undefined;
        id: number;
        peerId: string;
        date: number;
        expireDate: number;
        content: MediaContent;
        isInProfile?: boolean | undefined;
        isEdited?: boolean | undefined;
        isForCloseFriends?: boolean | undefined;
        isForContacts?: boolean | undefined;
        isForSelectedContacts?: boolean | undefined;
        isPublic?: boolean | undefined;
        isOut?: true | undefined;
        noForwards?: boolean | undefined;
        views?: ApiStoryViews | undefined;
        visibility?: ApiPrivacySettings | undefined;
        sentReaction?: ApiReaction | undefined;
        mediaAreas?: ApiMediaArea[] | undefined;
        forwardInfo?: ApiStoryForwardInfo | undefined;
        fromId?: string | undefined;
        music?: ApiAudio | undefined;
        mediaType: 'storyData';
      } | {
        '@type'?: 'storySkipped' | undefined;
        id: number;
        peerId: string;
        isForCloseFriends?: boolean | undefined;
        date: number;
        expireDate: number;
        mediaType: 'storyData';
      } | undefined;
      pollId: string | undefined;
      todo: ApiMediaTodo | undefined;
      dice: {
        mediaType: 'dice';
        value: number;
        emoticon: string;
      } | undefined;
      action: ApiMessageAction | undefined;
      text: ApiFormattedTextWithEmojiOnlyCount | undefined;
      richMessage: ApiInputRichMessage | ApiRichMessage | undefined;
      photo?: ApiPhoto | undefined;
      document?: ApiDocument | undefined;
      widget?: ApiWidget | undefined;
      webPage?: ApiMessageWebPage | undefined;
      voice?: ApiVoice | undefined;
      invoice?: ApiMediaInvoice | undefined;
      location?: ApiLocation | undefined;
      game?: ApiGame | undefined;
      giveaway?: ApiGiveaway | undefined;
      giveawayResults?: ApiGiveawayResults | undefined;
      paidMedia?: ApiPaidMedia | undefined;
      ttlSeconds?: number | undefined;
    };
    date: number;
    isOutgoing: boolean;
    senderId: string | undefined;
    replyInfo: ApiReplyInfo | undefined;
    suggestedPostInfo: ApiInputSuggestedPostInfo | undefined;
  }> | undefined;
  sendPaidReaction(params: {
    chat: ApiChat;
    messageId: number;
    count: number;
    isPrivate?: boolean | undefined;
    peerId?: string | undefined;
  }): Promise<true | undefined>;
  sendPaymentForm(params: {
    inputInvoice: ApiRequestInputInvoice;
    formId: string;
    credentials: any;
    requestedInfoId?: string | undefined;
    shippingOptionId?: string | undefined;
    savedCredentialId?: string | undefined;
    temporaryPassword?: string | undefined;
    tipAmount?: number | undefined;
  }): Promise<SendPaymentFormResult | undefined>;
  sendPollVote(params: {
    chat: ApiChat;
    messageId: number;
    options: string[];
  }): Promise<void>;
  sendQuickReply(params: {
    chat: ApiChat;
    shortcutId: number;
  }): Promise<void>;
  sendReaction(params: {
    chat: ApiChat;
    messageId: number;
    reactions?: ApiReaction[] | undefined;
    shouldAddToRecent?: boolean | undefined;
  }): Promise<true | undefined>;
  sendScheduledMessages(params: {
    chat: ApiChat;
    ids: number[];
  }): Promise<void>;
  sendSignalingData(params: {
    data: string;
    call: ApiPhoneCall;
  }): Promise<boolean | undefined>;
  sendStarPaymentForm(params: {
    formId: string;
    inputInvoice: ApiRequestInputInvoice;
  }): Promise<{
    channelId: string;
    completed?: undefined;
  } | {
    completed: boolean;
    channelId?: undefined;
  } | undefined>;
  sendStoryReaction(params: {
    peer: ApiPeer;
    storyId: number;
    reaction?: ApiReaction | undefined;
    shouldAddToRecent?: boolean | undefined;
  }): Promise<true | undefined>;
  sendWalletCollectible(params: {
    address: string;
    request: ApiPaymentRequest;
    memo?: string | undefined;
  } & ApiWalletCredentials): Promise<ApiWalletResult<ApiWalletTransaction> | undefined>;
  sendWalletPayment(params: {
    request: ApiPaymentRequest;
    amount: bigint;
    memo?: string | undefined;
    isMemoPrivate?: boolean | undefined;
  } & ApiWalletCredentials): Promise<ApiWalletResult<ApiWalletTransaction> | undefined>;
  sendWalletStaking(params: {
    operation: ApiWalletStakingOperation;
    amount: bigint;
    isAll?: boolean | undefined;
  } & ApiWalletCredentials): Promise<ApiWalletResult<ApiWalletTransaction> | undefined>;
  sendWatchingEmojiInteraction(params: {
    chat: ApiChat;
    emoticon: string;
  }): Promise<boolean | undefined>;
  sendWebViewData(params: {
    bot: ApiUser;
    buttonText: string;
    data: string;
  }): Promise<void>;
  setAccountMainProfileTab(params: {
    tab: ApiProfileTab;
  }): Promise<true | undefined>;
  setAccountTTL(params: {
    days: number;
  }): Promise<true | undefined>;
  setAiChatStyle(params: {
    peer: ApiPeer;
    style?: ApiAiComposeStyle | undefined;
  }): Promise<true | undefined>;
  setBotInfo(params: {
    bot: ApiUser;
    langCode: string;
    name?: string | undefined;
    about?: string | undefined;
    description?: string | undefined;
  }): Promise<true | undefined>;
  setCallRating(params: {
    call: ApiPhoneCall;
    rating: number;
    comment: string;
  }): Promise<true | undefined>;
  setChannelMainProfileTab(params: {
    chat: ApiChat;
    tab: ApiProfileTab;
  }): Promise<true | undefined>;
  setChatEnabledReactions(params: {
    chat: ApiChat;
    enabledReactions?: ApiChatReactions | undefined;
    reactionsLimit?: number | undefined;
  }): Promise<true | undefined>;
  setChatUsername(params: {
    chat: ApiChat;
    username: string;
  }): Promise<boolean | undefined>;
  setDefaultHistoryTtl(params: {
    period: number;
  }): Promise<true | undefined>;
  setDefaultReaction(params: {
    reaction: ApiReaction;
  }): Promise<boolean | undefined>;
  setDiscussionGroup(params: {
    channel: ApiChat;
    chat?: ApiChat | undefined;
  }): Promise<true | undefined>;
  setFeedChannelHidden(params: {
    chat: ApiChat;
    isHidden: boolean;
  }): Promise<true | undefined>;
  setFeedExpandedView(params: {
    isExpanded: boolean;
  }): Promise<ApiFeedSettings | undefined>;
  setFeedForYouSettings(params: {
    translateToLang?: string | undefined;
    doNotTranslateLangs?: string[] | undefined;
  }): Promise<ApiFeedSettings | undefined>;
  setFeedSelectedTab(params: {
    isAdded: boolean;
  }): Promise<ApiFeedSettings | undefined>;
  setHistoryTtl(params: {
    peer: ApiPeer;
    period: number;
  }): Promise<true | undefined>;
  setInterestCategories(params: {
    categoryIds: number[];
  }): Promise<true | undefined>;
  setLanguageCode(params: {
    langCode: string;
  }): Promise<void>;
  setOpenedChannelIds(channelIds: string[]): void;
  setPrivacySettings(privacyKey: ApiPrivacyKey, rules: ApiInputPrivacyRules): Promise<{
    rules: ApiPrivacySettings;
  } | undefined>;
  setShareTheme(params: {
    peer: ApiPeer;
    theme?: ApiRequestInputShareTheme | undefined;
  }): Promise<boolean | undefined>;
  setStoriesBlocklist(params: {
    peers: ApiPeer[];
    limit: number;
  }): Promise<true | undefined>;
  setViewForumAsMessages(params: {
    chat: ApiChat;
    isEnabled: boolean;
  }): Promise<true | undefined>;
  setWalletBackup(params: {
    isEnabled: boolean;
    words?: string[] | undefined;
  } & ApiWalletCredentials): Promise<ApiWalletResult<ApiWalletState> | undefined>;
  setWalletCardStickers(params: {
    stickers: ApiWalletCardSticker[];
    backgroundAddress?: string | undefined;
  }): Promise<ApiWalletResult<ApiWalletCard> | undefined>;
  setWalletCollectibleOnProfile(params: {
    address: string;
    isOnProfile: boolean;
  }): Promise<ApiWalletResult<{ isOnProfile: boolean }> | undefined>;
  sortChatFolders(ids: number[]): Promise<boolean | undefined>;
  startBot(params: {
    bot: ApiUser;
    peer?: ApiPeer | undefined;
    startParam?: string | undefined;
  }): Promise<true | undefined>;
  suggestBirthday(params: {
    user: ApiUser;
    birthday: ApiBirthday;
  }): Promise<true | undefined>;
  terminateAllAuthorizations(): Promise<boolean | undefined>;
  terminateAllWebAuthorizations(): Promise<boolean | undefined>;
  terminateAuthorization(hash: string): Promise<boolean | undefined>;
  terminateWebAuthorization(hash: string): Promise<boolean | undefined>;
  tokenizePaymentCard(params: {
    card: ApiPaymentCard;
  }): Promise<ApiPaymentCardToken | { error: ApiPaymentCardError } | undefined>;
  toggleAttachBot(params: {
    bot: ApiUser;
    isWriteAllowed?: boolean | undefined;
    isEnabled: boolean;
  }): Promise<boolean | undefined>;
  toggleAutoTranslation(params: {
    chat: ApiChat;
    isEnabled: boolean;
  }): Promise<true | undefined>;
  toggleChatArchived(params: {
    chat: ApiChat;
    folderId: number;
  }): Promise<true | undefined>;
  toggleChatPinned(params: {
    chat: ApiChat;
    shouldBePinned: boolean;
  }): Promise<void>;
  toggleCommunityCollapsedInDialogs(params: {
    community: ApiChat;
    isCollapsed?: boolean | undefined;
  }): Promise<boolean>;
  toggleDialogFilterTags(isEnabled: boolean): Promise<boolean | undefined>;
  toggleDialogUnread(params: {
    chat: ApiChat;
    hasUnreadMark?: true | undefined;
  }): Promise<void>;
  toggleForum(params: {
    chat: ApiChat;
    isEnabled: boolean;
  }): Promise<true | undefined>;
  toggleIsProtected(params: {
    chat: ApiChat;
    isProtected: boolean;
  }): Promise<true | undefined>;
  toggleJoinRequest(params: {
    chat: ApiChat;
    isEnabled: boolean;
    guardBot?: ApiUser | undefined;
    shouldClearGuardBot?: boolean | undefined;
    shouldApplyToInvites?: boolean | undefined;
  }): Promise<true | undefined>;
  toggleJoinToSend(chat: ApiChat, isEnabled: boolean): Promise<true | undefined>;
  toggleNoForwards(params: {
    user: ApiUser;
    isEnabled: boolean;
    requestMsgId?: number | undefined;
  }): Promise<true | undefined>;
  toggleNoPaidMessagesException(params: {
    user: ApiUser;
    shouldRefundCharged?: boolean | undefined;
  }): Promise<boolean | undefined>;
  toggleParticipantsHidden(params: {
    chat: ApiChat;
    isEnabled: boolean;
  }): Promise<true | undefined>;
  togglePeerTranslations(params: {
    chat: ApiChat;
    isEnabled: boolean;
  }): Promise<boolean | undefined>;
  togglePinnedTopic(params: {
    chat: ApiChat;
    topicId: number;
    isPinned: boolean;
  }): Promise<true | undefined>;
  togglePreHistoryHidden(params: {
    chat: ApiChat;
    isEnabled: boolean;
  }): Promise<true | undefined>;
  toggleSavedDialogPinned(params: {
    chat: ApiChat;
    shouldBePinned: boolean;
  }): Promise<void>;
  toggleSavedGiftPinned(params: {
    inputSavedGifts: ApiRequestInputSavedStarGift[];
    peer: ApiPeer;
  }): Promise<true | undefined>;
  toggleSignatures(params: {
    chat: ApiChat;
    areSignaturesEnabled: boolean;
    areProfilesEnabled: boolean;
  }): Promise<true | undefined>;
  toggleSponsoredMessages(params: {
    enabled: boolean;
  }): Promise<true | undefined>;
  toggleStoriesHidden(params: {
    peer: ApiPeer;
    isHidden: boolean;
  }): Promise<boolean | undefined>;
  toggleStoryInProfile(params: {
    peer: ApiPeer;
    storyId: number;
    isInProfile?: boolean | undefined;
  }): Promise<number[] | undefined>;
  toggleStoryPinnedToTop(params: {
    peer: ApiPeer;
    storyIds: number[];
  }): Promise<boolean | undefined>;
  toggleSuggestedPostApproval(params: {
    chat: ApiChat;
    messageId: number;
    reject?: boolean;
    scheduleDate?: number;
    rejectComment?: string;
  }): Promise<unknown>;
  toggleTodoCompleted(params: {
    chat: ApiChat;
    messageId: number;
    completedIds: number[];
    incompletedIds: number[];
  }): Promise<void>;
  toggleUserEmojiStatusPermission(params: {
    bot: ApiUser;
    isEnabled: boolean;
  }): Promise<true | undefined>;
  toggleUsername(params: {
    username: string;
    isActive: boolean;
    chatId?: string | undefined;
  }): Promise<boolean | undefined>;
  transcribeAudio(params: {
    chat: ApiChat;
    messageId: number;
  }): Promise<string | undefined>;
  transferStarGift(params: {
    inputSavedGift: ApiRequestInputSavedStarGift;
    toPeer: ApiPeer;
  }): Promise<true | undefined>;
  translateFeedPosts(params: {
    posts: { chat: ApiChat; messageId: number }[];
    toLanguageCode: string;
  }): Promise<ApiFormattedText[] | undefined>;
  translateRichMessage(params: {
    chat: ApiChat;
    messageIds: number[];
    requestId: string;
    toLanguageCode: string;
    tone?: 'neutral' | 'formal' | 'casual' | undefined;
  }): Promise<{
    richMessage: ApiRichMessage | undefined;
  }[] | undefined>;
  translateText(params: TranslateTextParams): Promise<ApiFormattedText[] | undefined>;
  unblockUser(params: {
    user: ApiUser;
    isOnlyStories?: true | undefined;
  }): Promise<boolean | undefined>;
  uninstallStickerSet(params: {
    stickerSetId: string;
  }): Promise<void>;
  unlockWalletAppRequest(params: {
    requestId: string;
  } & ApiWalletCredentials): Promise<ApiWalletResult<ApiWalletAppRequest> | undefined>;
  unpinAllMessages(params: {
    chat: ApiChat;
    threadId?: ThreadId | undefined;
  }): Promise<void>;
  unregisterDevice(params: {
    token: string;
    otherIds: string[];
    connection?: ApiAccountConnection | undefined;
  }): Promise<boolean | undefined>;
  updateAiTone(params: {
    tone: ApiInputAiComposeTone;
    title?: string | undefined;
    emojiId?: string | undefined;
    prompt?: string | undefined;
    shouldDisplayAuthor?: boolean | undefined;
  }): Promise<ApiAiComposeTone | ApiAiComposeToneDefault | undefined>;
  updateBirthday(birthday?: ApiBirthday): Promise<true | undefined>;
  updateChatAbout(chat: ApiChat, about: string): Promise<void>;
  updateChatAdmin(params: {
    chat: ApiChat;
    user: ApiUser;
    adminRights: ApiChatAdminRights;
    rank?: string | undefined;
  }): Promise<true | undefined>;
  updateChatDefaultBannedRights(params: {
    chat: ApiChat;
    bannedRights: ApiChatBannedRights;
  }): Promise<true | undefined>;
  updateChatMemberBannedRights(params: {
    chat: ApiChat;
    peer: ApiPeer;
    bannedRights: ApiChatBannedRights;
    untilDate?: number | undefined;
  }): Promise<true | undefined>;
  updateChatNotifySettings(params: {
    chat: ApiChat;
    settings: Partial<ApiPeerNotifySettings>;
  }): void;
  updateChatTitle(chat: ApiChat, title: string): Promise<void>;
  updateContact(params: {
    id: string;
    phoneNumber?: string | undefined;
    firstName?: string | undefined;
    lastName?: string | undefined;
    shouldSharePhoneNumber?: boolean | undefined;
    note?: ApiFormattedText | undefined;
  }): Promise<true | undefined>;
  updateContactNote(user: ApiUser, note: ApiFormattedText): Promise<true | undefined>;
  updateContactSignUpNotification(isSilent: boolean): Promise<boolean | undefined>;
  updateContentSettings(isEnabled: boolean): Promise<boolean | undefined>;
  updateEmojiStatus(emojiStatus: ApiEmojiStatusType): Promise<true | undefined>;
  updateGlobalPrivacySettings(params: {
    shouldArchiveAndMuteNewNonContact?: boolean | undefined;
    shouldHideReadMarks?: boolean | undefined;
    shouldNewNonContactPeersRequirePremium?: boolean | undefined;
    nonContactPeersPaidStars?: number | null | undefined;
    shouldDisplayGiftsButton?: boolean | undefined;
    disallowedGifts?: ApiDisallowedGiftsSettings | undefined;
  }): Promise<{
    shouldArchiveAndMuteNewNonContact: boolean;
    shouldHideReadMarks: boolean;
    shouldNewNonContactPeersRequirePremium: boolean;
    nonContactPeersPaidStars: number | undefined;
    shouldDisplayGiftsButton: boolean | undefined;
    disallowedGifts: ApiDisallowedGiftsSettings | undefined;
  } | undefined>;
  updateIsOnline(isOnline: boolean): Promise<void>;
  updateNotificationSettings(peerType: ApiNotifyPeerType, arg1: {
    isMuted?: boolean | undefined;
    shouldShowPreviews?: boolean | undefined;
  }): Promise<boolean | undefined>;
  updatePaidMessagesPrice(params: {
    chat?: ApiChat | undefined;
    paidMessagesStars: number;
  }): Promise<true | undefined>;
  updatePassword(currentPassword: string, password: string, hint?: string, email?: string): Promise<boolean>;
  updatePersonalChannel(channel?: ApiChat): Promise<true | undefined>;
  updatePrivateLink(params: {
    chat: ApiChat;
    usageLimit?: number | undefined;
    expireDate?: number | undefined;
  }): Promise<string | undefined>;
  updateProfile(params: {
    firstName?: string | undefined;
    lastName?: string | undefined;
    about?: string | undefined;
  }): Promise<true | undefined>;
  updateProfilePhoto(photo?: ApiPhoto, isFallback?: boolean): Promise<{
    photo: ApiPhoto;
  } | undefined>;
  updateRecoveryEmail(currentPassword: string, email: string): Promise<boolean>;
  updateSavedReactionTag(params: {
    reaction: ApiReaction;
    title?: string | undefined;
  }): Promise<true | undefined>;
  updateStarGiftPrice(params: {
    inputSavedGift: ApiRequestInputSavedStarGift;
    price: ApiTypeCurrencyAmount;
  }): Promise<true | undefined>;
  updateTopicMutedState(params: {
    chat: ApiChat;
    topicId: number;
    mutedUntil: number;
  }): void;
  updateUsername(username: string): Promise<true | undefined>;
  upgradeStarGift(params: {
    inputSavedGift: ApiRequestInputSavedStarGift;
    shouldKeepOriginalDetails?: true | undefined;
  }): Promise<true | undefined>;
  uploadContactProfilePhoto(params: {
    photo?: ApiAvatarUpload | undefined;
    isSuggest?: boolean | undefined;
    user: ApiUser;
  }): Promise<{
    photo: ApiPhoto;
  } | {
    photo: undefined;
  } | undefined>;
  uploadProfilePhoto(params: {
    photo: ApiAvatarUpload;
    isFallback?: boolean | undefined;
    bot?: ApiUser | undefined;
  }): Promise<{
    photo: ApiPhoto;
  } | undefined>;
  uploadRichMedia(params: {
    chat: ApiChat;
    attachment: ApiAttachment;
  }, onProgress: ApiOnProgress): Promise<ApiPhoto | ApiDocument | ApiVideo | ApiAudio | undefined>;
  uploadWallpaper(file: File): Promise<{
    wallpaper: ApiWallpaper;
  } | undefined>;
  validateRequestedInfo(params: {
    inputInvoice: ApiRequestInputInvoice;
    requestInfo: AnyLiteral;
    shouldSave?: boolean;
  }): Promise<{ id: string; shippingOptions: any } | { error: ApiError } | undefined>;
  verifyTransferOwnership(params: {
    chat: ApiChat;
    user: ApiUser;
  }): Promise<WrappedError | {
    canTransfer: boolean;
    errorMessage?: undefined;
  } | {
    errorMessage: string;
    canTransfer?: undefined;
  } | undefined>;
  viewSponsoredMessage(params: {
    random: string;
  }): Promise<void>;
  viewStory(params: {
    peer: ApiPeer;
    storyId: number;
  }): Promise<boolean | undefined>;
  withdrawTonRevenueToWallet(params: {
    password: string;
  }): Promise<true | WrappedError | undefined>;
}
