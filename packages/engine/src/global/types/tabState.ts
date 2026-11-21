import type {
  ApiAiComposeStyle,
  ApiAiComposeTone,
  ApiAiComposeToneExample,
  ApiAmount,
  ApiAttachBot,
  ApiAudio,
  ApiBirthday,
  ApiBoost,
  ApiBoostsStatus,
  ApiChannelMonetizationStatistics,
  ApiChannelStatistics,
  ApiChatInviteInfo,
  ApiChatlistInvite,
  ApiChatType,
  ApiCheckedGiftCode,
  ApiCheckout,
  ApiCheckoutStatus,
  ApiCheckoutSubject,
  ApiCollectibleInfo,
  ApiDialog,
  ApiEmojiStatusCollectible,
  ApiFeedPosition,
  ApiFeedRecommendation,
  ApiFormattedText,
  ApiGeoPoint,
  ApiGlobalMessageSearchType,
  ApiGroupStatistics,
  ApiInputAiComposeTone,
  ApiInputDraftReplyInfo,
  ApiInputInvoice,
  ApiInputRichMessage,
  ApiLanguage,
  ApiLimitTypeWithModal,
  ApiMessage,
  ApiMissingInvitedUser,
  ApiMyBoost,
  ApiNewMediaTodo,
  ApiNewPoll,
  ApiPaymentQuote,
  ApiPaymentRequest,
  ApiPhoneCall,
  ApiPostStatistics,
  ApiPremiumGiftCodeOption,
  ApiPremiumPromo,
  ApiPremiumSection,
  ApiPreparedInlineMessage,
  ApiReactionWithPaid,
  ApiReceiveTarget,
  ApiRequestPeerType,
  ApiRichText,
  ApiSavedGifts,
  ApiSavedStarGift,
  ApiSearchPostsFlood,
  ApiSponsoredMessage,
  ApiSponsoredPeer,
  ApiStarGift,
  ApiStarGiftAttribute,
  ApiStarGiftAttributeCounter,
  ApiStarGiftAttributeOriginalDetails,
  ApiStarGiftAuctionAcquiredGift,
  ApiStarGiftUnique,
  ApiStarGiftUpgradePrice,
  ApiStarGiveawayOption,
  ApiStarsSubscription,
  ApiStarsTransaction,
  ApiStarTopupOption,
  ApiSticker,
  ApiThumbnail,
  ApiTonAmount,
  ApiTypeCurrencyAmount,
  ApiTypePrepaidGiveaway,
  ApiTypeStoryView,
  ApiUniqueStarGiftValueInfo,
  ApiUrlAuthResultRequest,
  ApiUser,
  ApiVideo,
  ApiWalletAppRequest,
  ApiWalletConnectionProposal,
  ApiWalletError,
  ApiWalletTransaction,
} from '../../api/types';
import type { ParsedCheckList } from '../../components/middle/composer/helpers/parseCheckList';
import type { FoldersActions } from '../../hooks/reducers/useFoldersReducer';
import type { ReducerAction } from '../../hooks/useReducer';
import type {
  ActiveDownloads,
  ActiveEmojiInteraction,
  ChatCreationProgress,
  ChatMediaSearchParams,
  ChatRequestedTranslations,
  ConfettiStyle,
  FocusDirection,
  GiftProfileFilterOptions,
  GlobalSearchContent,
  IAnchorPosition,
  InlineBotSettings,
  LeftColumnContent,
  ManagementProgress,
  ManagementState,
  MediaViewerMedia,
  MediaViewerOrigin,
  MediaViewerPageMedia,
  MessageList,
  MessageListType,
  MiddleSearchParams,
  NewChatMembersProgress,
  PaymentState,
  PlaybackItemRef,
  PlaybackSource,
  ProfileEditProgress,
  ProfileTabType,
  ResaleGiftsFilterOptions,
  RoundVideoMode,
  ScrollTargetPosition,
  SettingsConfirmation,
  SettingsHighlight,
  SettingsScreens,
  SharedMediaType,
  ShuffleState,
  StarGiftInfo,
  StarsPaymentState,
  StoryPublisherState,
  StoryUpload,
  StoryViewerOrigin,
  TabThread,
  ThreadId,
} from '../../types';
import type { BrowserState } from '../../types/browser';
import type { RegularLangKey } from '../../types/language';
import type { WebAppMediaKind } from '../../types/webapp';
import type { SearchResultKey } from '../../util/keys/searchResultKey';
import type { RegularLangFnParameters } from '../../util/localization';
import type { ProfileCollectionKey } from '../selectors/payments';
import type { CallbackAction } from './actions';
import type { ApiNotification } from './notifications';

export type PollVote = {
  peerId: string;
  date: number;
};

export type ReactionDeletionContext = {
  peerId: string;
  count: number;
};

export type AiEditorContent = {
  type: 'text';
  text: ApiFormattedText;
} | {
  type: 'rich';
  richMessage: ApiInputRichMessage;
};

export type AiEditorResult = {
  type: 'text';
  text: ApiFormattedText;
  diffText?: ApiFormattedText;
} | {
  type: 'rich';
  richMessage: ApiInputRichMessage;
};

export type AiEditorTabBase = {
  isLoading?: boolean;
  requestId?: number;
  result?: AiEditorResult;
  error?: 'floodPremium' | 'aiError' | 'generic';
};

type ReportOptionsSection = {
  type: 'options';
  title: string;
  subtitle?: string;
  options: {
    text: string;
    option: string;
  }[];
};

type ReportCommentSection = {
  type: 'comment';
  title?: string;
  isOptional?: boolean;
  option: string;
};

export type ReportSection = ReportOptionsSection | ReportCommentSection;

export type GiftWalletOperation = 'transfer' | 'list' | 'changePrice' | 'unlist' | 'buy'
  | 'offer' | 'acceptOffer' | 'cancelOffer';

type MessageReportContext = {
  option: string;
  description: string;
  title?: string;
  sections: ReportSection[];
  isSubmitting?: boolean;
};

export type MusicPickerSharedResults = {
  generation: number;
  ids: SearchResultKey[];
  loadedCount?: number;
  nextOffsetRate?: number;
  nextOffsetId?: number;
  nextOffsetPeerId?: string;
  totalCount?: number;
  isLoading?: boolean;
  isFullyLoaded?: boolean;
};

export type MusicPickerGlobalResults = {
  query: string;
  generation: number;
  ids: string[];
  nextOffset?: string;
  isLoading?: boolean;
  isFullyLoaded?: boolean;
};

export type NewsFeedPageType = 'forYou' | 'added' | 'search';

export type NewsFeedPageItem = SearchResultKey | 'interests';

export type NewsFeedPage = {
  items: NewsFeedPageItem[];
  groupKeysByKey?: Record<SearchResultKey, SearchResultKey[]>;
  isLoading?: boolean;
  isLoaded?: boolean;
  isEndReached?: boolean;
  hasError?: boolean;
  isRefreshFailed?: boolean;
  isRefreshing?: boolean;
  shouldRefreshAfterLoad?: boolean;
  isOutdated?: boolean;
  nextOffset?: ApiFeedPosition;
  // Search asks for all results again with a growing limit, counted by what the server returned, hidden ones too
  serverItemsCount?: number;
  readMaxPosition?: ApiFeedPosition;
  // When For You left the screen, by the local clock, kept until its return is handled
  leftAt?: number;
  recommendationByKey?: Record<SearchResultKey, ApiFeedRecommendation>;
  ads?: NewsFeedAds;
  refreshCount: number;
};

export type NewsFeedAdAnchor = {
  key: SearchResultKey;
  keyAbove?: SearchResultKey;
};

export type NewsFeedAds = {
  messages: ApiSponsoredMessage[];
  firstAfterPosts?: number;
  postsBetween?: number;
  anchorByRandomId?: Record<string, NewsFeedAdAnchor>;
};

export type NewsFeedQuickPreviewPost = {
  page: NewsFeedPageType;
  messageId: number;
  groupMessageIds?: number[];
};

export type NewsFeedVisit = {
  chatId: string;
  messageIds: number[];
  recommendation: ApiFeedRecommendation;
};

export type NewsFeedSettingsScreen = 'doNotTranslate';

export type NewsFeedDismissalReason = 'channel' | 'similar';

export type NewsFeedDismissal = {
  chatId: string;
  messageId: number;
  // The dislike that hid the post, so a late answer to an earlier one leaves this card alone
  ratingId: number;
  messageIds: number[];
  reason?: NewsFeedDismissalReason;
  // A request for the card is still running, so it keeps its post until the answer
  isPending?: boolean;
  // The card was asked to leave while a request ran and leaves after it
  isFinishing?: boolean;
};

export type TabState = {
  id: number;
  isBlurred?: boolean;
  isMasterTab: boolean;
  inactiveReason?: 'auth' | 'otherClient';
  shouldPreventComposerAnimation?: boolean;
  isRichInputExpanded?: boolean;
  richMediaUploadBlockingCount?: number;
  inviteHash?: string;
  canInstall?: boolean;
  isStatisticsShown?: boolean;
  isLeftColumnShown: boolean;
  newChatMembersProgress?: NewChatMembersProgress;
  uiReadyState: 0 | 1 | 2;
  shouldInit: boolean;
  shouldSkipHistoryAnimations?: boolean;

  shouldCloseRightColumn?: boolean;
  chatInfo: {
    isOpen: boolean;
    profileTab?: ProfileTabType;
    forceScrollProfileTab?: boolean;
    isOwnProfile?: boolean;
    // The bot whose profile widget the user closed, shown over its profile (widget-sandbox sdk-v1 §2.19)
    closedBotProfileWidgetId?: string;
  };
  nextFoldersAction?: ReducerAction<FoldersActions>;
  shareFolderScreen?: {
    folderId: number;
    isFromSettings?: boolean;
    url?: string;
    isLoading?: boolean;
  };

  isCallPanelVisible?: boolean;
  multitabNextAction?: CallbackAction;
  ratingPhoneCall?: ApiPhoneCall;

  messageLists: MessageList[];
  globalThemePreviewChatId?: string;

  contentToBeScheduled?: {
    gif?: ApiVideo;
    sticker?: ApiSticker;
    poll?: ApiNewPoll;
    todo?: ApiNewMediaTodo;
    isSilent?: boolean;
    sendGrouped?: boolean;
    sendCompressed?: boolean;
    isInvertedMedia?: true;
  };

  activeChatFolder: number;
  unreadOnlyFolderIds?: number[];
  tabThreads: Record<string, Record<ThreadId, TabThread>>;
  forumPanelChatId?: string;
  communityPanelId?: string;

  focusedMessage?: {
    chatId?: string;
    threadId?: ThreadId;
    messageId?: number;
    direction?: FocusDirection;
    noHighlight?: boolean;
    isResizingContainer?: boolean;
    quote?: string;
    quoteOffset?: number;
    todoItemId?: number;
    pollOption?: string;
    scrollTargetPosition?: ScrollTargetPosition;
  };

  selectedMessages?: {
    chatId: string;
    messageIds: number[];
    reportContext?: MessageReportContext;
  };

  chatInviteModal?: {
    hash: string;
    inviteInfo: ApiChatInviteInfo;
  };

  seenByModal?: {
    chatId: string;
    messageId: number;
  };

  privacySettingsNoticeModal?: {
    chatId: string;
    isReadDate: boolean;
  };

  reactorModal?: {
    chatId: string;
    messageId: number;
  };

  aboutAdsModal?: {
    randomId: string;
    // News ads explain the ad platform instead of the channel's revenue sharing
    isNews?: boolean;
    canReport?: boolean;
    sponsorInfo?: string;
    additionalInfo?: string;
  };

  reactionPicker?: {
    chatId?: string;
    messageId?: number;
    storyPeerId?: string;
    storyId?: number;
    position?: IAnchorPosition;
    sendAsMessage?: boolean;
    isForEffects?: boolean;
  };

  shouldPlayEffectInComposer?: true;

  recoveryEmail?: string;

  inlineBots: {
    isLoading: boolean;
    byUsername: Record<string, false | InlineBotSettings>;
  };

  savedGifts: {
    collectionsByPeerId: Record<string, Record<ProfileCollectionKey, ApiSavedGifts>>;
    activeCollectionByPeerId: Record<string, number | undefined>;
    filter: GiftProfileFilterOptions;
  };

  resaleGifts: {
    gifts: ApiStarGift[];
    count: number;
    attributes?: ApiStarGiftAttribute[];
    counters?: ApiStarGiftAttributeCounter[];
    nextOffset?: string;
    attributesHash?: string;
    isLoading?: boolean;
    isAllLoaded?: boolean;
    isLoadFailed?: true;
    filter: ResaleGiftsFilterOptions;
    requestFilter?: ResaleGiftsFilterOptions;
    updateIteration: number;
  };

  leftColumn: {
    contentKey: LeftColumnContent;
    settingsScreen: SettingsScreens;
    settingsHighlight?: SettingsHighlight;
  };

  globalSearch: {
    query?: string;
    minDate?: number;
    maxDate?: number;
    currentContent?: GlobalSearchContent;
    chatId?: string;
    foundTopicIds?: number[];
    sponsoredPeer?: ApiSponsoredPeer;
    searchFlood?: ApiSearchPostsFlood;
    fetchingStatus?: {
      chats?: boolean;
      messages?: boolean;
      botApps?: boolean;
      publicPosts?: boolean;
    };
    isClosing?: boolean;
    localResults?: {
      peerIds?: string[];
    };
    globalResults?: {
      peerIds?: string[];
    };
    popularBotApps?: {
      peerIds: string[];
      nextOffset?: string;
    };
    resultsByType?: Partial<Record<ApiGlobalMessageSearchType, {
      totalCount?: number;
      nextOffsetId?: number;
      nextOffsetPeerId?: string;
      nextOffsetRate?: number;
      foundIds: SearchResultKey[];
    }>>;
  };

  newsFeed: {
    isOpen?: boolean;
    forYou: NewsFeedPage;
    added: NewsFeedPage;
    search: NewsFeedPage & { query: string };
    isChatFromFeedPending?: boolean;
    openedFromFeedChatId?: string;
    isChatAppearing?: boolean;
    pendingChannelActionChatIds?: string[];
    dismissals?: Record<SearchResultKey, NewsFeedDismissal>;
    // The News Settings screen to open on, taken by the settings once they show it
    settingsScreen?: NewsFeedSettingsScreen;
    // Languages the translation prompt offers not to translate, kept while the feed is open
    translationOffer?: string[];
    visit?: NewsFeedVisit;
  };

  activeEmojiInteractions?: ActiveEmojiInteraction[];
  activeReactions: Record<string, ApiReactionWithPaid[]>;

  middleSearch: {
    byChatThreadKey: Record<string, MiddleSearchParams | undefined>;
  };

  sharedMediaSearch: {
    byChatThreadKey: Record<string, {
      currentType?: SharedMediaType;
      resultsByType?: Partial<Record<SharedMediaType, {
        totalCount?: number;
        nextOffsetId: number;
        foundIds: number[];
      }>>;
    }>;
  };

  chatMediaSearch: {
    byChatThreadKey: Record<string, ChatMediaSearchParams>;
  };

  management: {
    progress?: ManagementProgress;
    byChatId: Record<string, ManagementState>;
  };

  paymentMessageConfirmDialogKey?: string;
  paidMessageConfirmModal?: {
    chatId: string;
    messagePriceInStars: number;
    messagesCount: number;
  };

  storyViewer: {
    isRibbonShown?: boolean;
    isArchivedRibbonShown?: boolean;
    peerId?: string;
    storyId?: number;
    isMuted: boolean;
    isSinglePeer?: boolean;
    isSingleStory?: boolean;
    isPrivate?: boolean;
    isArchive?: boolean;
    // Last viewed story id in current view session.
    // Used for better switch animation between peers.
    lastViewedByPeerId?: Record<string, number>;
    isPrivacyModalOpen?: boolean;
    isPaymentConfirmDialogOpen?: boolean;
    viewModal?: {
      storyId: number;
      views?: ApiTypeStoryView[];
      nextOffset?: string;
      isLoading?: boolean;
    };
    origin?: StoryViewerOrigin;
    // Copy of story list for current view session
    storyList?: {
      peerIds: string[];
      storyIdsByPeerId: Record<string, number[]>;
    };
  };
  storyPublisher?: StoryPublisherState;
  storyUploads?: StoryUpload[];
  isStoryDraftsOpen?: true;

  storyStealthModal?: {
    targetPeerId: string;
  } | Record<string, never>;

  selectedStoryAlbumId?: number;

  mediaViewer: {
    chatId?: string;
    threadId?: ThreadId;
    messageId?: number;
    withDynamicLoading?: boolean;
    mediaIndex?: number;
    isAvatarView?: boolean;
    isSponsoredMessage?: boolean;
    isNewsFeedPost?: boolean;
    standaloneMedia?: MediaViewerMedia[];
    pageMedia?: MediaViewerPageMedia;
    origin?: MediaViewerOrigin;
    volume: number;
    playbackRate: number;
    isMuted: boolean;
    isHidden?: boolean;
    timestamp?: number;
    shouldLandInMediaEditor?: boolean;
  };

  audioPlayer: {
    activeItem?: PlaybackItemRef;
    source?: PlaybackSource;
    playbackRate: number;
    isPlaybackRateActive?: boolean;
    timestamp?: number;
    isMuted: boolean;
    shuffle?: ShuffleState;
    pendingStep?: {
      direction: 'next' | 'prev';
      isAuto?: boolean;
    };
    // Round video leaves its message for the floating player even while the message is visible
    roundVideoMode?: RoundVideoMode;
  };

  isAudioPlaylistModalOpen?: boolean;

  loadingThread?: {
    loadingChatId: string;
    loadingMessageId: number;
  };

  isShareMessageModalShown?: boolean;

  replyingMessage: {
    fromChatId?: string;
    messageId?: number;
    quoteText?: ApiFormattedText;
    quoteRich?: ApiRichText[];
    quoteOffset?: number;
    toChatId?: string;
    toThreadId?: ThreadId;
  };

  forwardMessages: {
    fromChatId?: string;
    messageIds?: number[];
    storyId?: number;
    audioItem?: PlaybackItemRef;
    toChatId?: string;
    toThreadId?: ThreadId;
    withMyScore?: boolean;
    noAuthors?: boolean;
    noCaptions?: boolean;
  };

  pollResults: {
    chatId?: string;
    messageId?: number;
    votesByOption?: Record<string, PollVote[]>;
    offsets?: Record<string, string>;
  };

  isPaymentFormLoading?: boolean;
  payment: PaymentState;
  starsPayment: StarsPaymentState;

  priceConfirmModal?: {
    originalAmount: ApiTypeCurrencyAmount;
    newAmount: ApiTypeCurrencyAmount;
    directInfo?: {
      formId: string;
      inputInvoice: ApiInputInvoice;
    };
  };

  chatCreation?: {
    progress: ChatCreationProgress;
    error?: RegularLangKey;
  };

  profileEdit?: {
    progress: ProfileEditProgress;
    checkedUsername?: string;
    isUsernameAvailable?: boolean;
    error?: string;
  };

  notifications: ApiNotification[];
  dialogs: ApiDialog[];

  safeLinkModalUrl?: string;
  safeLinkModalIsWidget?: boolean;
  mapModal?: {
    point: ApiGeoPoint;
    zoom?: number;
  };
  historyCalendarSelectedAt?: number;
  openedStickerSetShortName?: string;
  openedCustomEmojiSetIds?: string[];

  reportAdModal?: {
    chatId?: string;
    randomId: string;
    sections: {
      title: string;
      subtitle?: string;
      options: {
        text: string;
        option: string;
      }[];
    }[];
  };

  reportModal?: {
    chatId?: string;
    messageIds: number[];
    description: string;
    peerId?: string;
    subject: 'story' | 'message';
    sections: ReportSection[];
  };

  activeDownloads: ActiveDownloads;

  statistics: {
    byChatId: Record<string, ApiChannelStatistics | ApiGroupStatistics>;
    currentMessage?: ApiPostStatistics;
    currentMessageId?: number;
    currentStory?: ApiPostStatistics;
    currentStoryId?: number;
    monetization?: ApiChannelMonetizationStatistics;
  };

  newContact?: {
    userId?: string;
    isByPhoneNumber?: boolean;
  };

  openedGame?: {
    url: string;
    chatId: string;
    messageId: number;
  };

  requestedDraft?: {
    chatId?: string;
    text: ApiFormattedText;
    files?: File[];
    filter?: ApiChatType[];
  };

  // The last press of Edit or Reply, which can repeat the target already in the composer
  composerTargetRequest?: {
    id: number;
    type: 'edit' | 'reply';
    messageList: MessageList;
  };

  requestedRichInputMedia?: {
    chatId: string;
    threadId: ThreadId;
    messageListType: MessageListType;
    audio?: ApiAudio;
    files?: File[];
  };

  pollModal?: {
    chatId: string;
    threadId?: ThreadId;
    messageListType: MessageListType;
    isQuiz?: boolean;
  };

  musicPicker?: {
    chatId: string;
    threadId: ThreadId;
    messageListType: MessageListType;
    shouldInsertToRichInput?: boolean;
    isForStory?: true;
    shared?: MusicPickerSharedResults;
    global?: MusicPickerGlobalResults;
  };

  todoListModal?: {
    chatId: string;
    messageId?: number;
    forNewTask?: boolean;
    initialCheckList?: ParsedCheckList;
  };

  preparedMessageModal?: {
    message: ApiPreparedInlineMessage;
    webAppKey: string;
    botId: string;
  };

  requestPeerModal?: {
    botId: string;
    chatId: string;
    messageId: number;
    buttonId: number;
    maxQuantity: number;
    peerType: ApiRequestPeerType;
  };

  botCreationModal?: {
    managerId: string;
    suggestedName?: string;
    suggestedUsername?: string;
    occupiedUsername?: string;
  };

  botInviteModal?: {
    botId: string;
  };

  sharePreparedMessageModal?: {
    webAppKey: string;
    message: ApiPreparedInlineMessage;
    filter: ApiChatType[];
    pendingSendArgs?: {
      peerId: string;
      threadId?: ThreadId;
      starsForSendMessage?: number;
    };
  };

  browser: BrowserState;

  botTrustRequest?: {
    botId: string;
    type: 'game' | 'webApp' | 'botApp';
    shouldRequestWriteAccess?: boolean;
    onConfirm?: CallbackAction;
  };
  requestedAttachBotInstall?: {
    bot: ApiAttachBot;
    onConfirm?: CallbackAction;
  };
  requestedAttachBotInChat?: {
    bot: ApiAttachBot;
    filter: ApiChatType[];
    startParam?: string;
  };
  requestedBotStartGroup?: {
    bot: ApiUser;
    startParam?: string;
  };
  // A start parameter from a link waits for the user to press START
  pendingBotStart?: {
    botId: string;
    param: string;
  };

  emojiStatusAccessModal?: {
    bot: ApiUser;
    webAppKey: string;
  };

  locationAccessModal?: {
    bot: ApiUser;
    webAppKey: string;
  };

  mediaAccessModal?: {
    bot: ApiUser;
    webAppKey: string;
    kinds: WebAppMediaKind[];
  };

  confetti?: {
    lastConfettiTime?: number;
    top?: number;
    left?: number;
    width?: number;
    height?: number;
    style?: ConfettiStyle;
    withStars?: boolean;
  };
  wave?: {
    lastWaveTime: number;
    startX: number;
    startY: number;
  };
  newYearCelebration?: {
    year: number;
  };

  urlAuth?: {
    button?: {
      chatId: string;
      messageId: number;
      buttonId: number;
    };
    matchCode?: string;
    request?: Omit<ApiUrlAuthResultRequest, 'type' | 'bot'> & { botId: string };
    url: string;
  };

  premiumModal?: {
    isOpen?: boolean;
    promo: ApiPremiumPromo;
    initialSection?: ApiPremiumSection;
    fromUserId?: string;
    toUserId?: string;
    isGift?: boolean;
    daysAmount?: number;
    isSuccess?: boolean;
    gift?: ApiStarGift;
  };

  aiMessageEditorModal?: {
    chatId: string;
    threadId: ThreadId;
    content: AiEditorContent;
    activeTab: 'translate' | 'style' | 'fix';
    isFromAttachment?: boolean;
    isEditing?: boolean;
    translateTab?: AiEditorTabBase & {
      selectedLanguage?: string;
      selectedTone?: ApiInputAiComposeTone;
      shouldEmojify?: boolean;
      cache?: Record<string, AiEditorResult>;
    };
    styleTab?: AiEditorTabBase & {
      selectedTone?: ApiInputAiComposeTone;
      customPrompt?: string;
      shouldEmojify?: boolean;
      cache?: Record<string, AiEditorResult>;
    };
    fixTab?: AiEditorTabBase & {
      cache?: AiEditorResult;
    };
  };

  aiToneEditorModal?: {
    toneToEdit?: ApiAiComposeTone;
  };

  aiTonePreviewModal?: {
    slug: string;
    tone?: ApiAiComposeTone;
    example?: ApiAiComposeToneExample;
    isAlreadyAdded?: boolean;
    hasExampleError?: boolean;
  };

  languageModal?: {
    requestId: number;
    langCode: string;
    language?: ApiLanguage;
    isLoading?: boolean;
    isApplying?: boolean;
    error?: 'unsupported' | 'failed';
  };

  aiMessageEditorPendingResult?: {
    content: AiEditorContent;
    chatId: string;
    threadId: ThreadId;
    shouldSend?: boolean;
    shouldSendWithAttachments?: boolean;
    isSilent?: boolean;
    scheduledAt?: number;
    scheduleRepeatPeriod?: number;
  };

  aiRewriteOnSend?: {
    chatId: string;
    threadId: ThreadId;
    messageListType: MessageListType;
    route: {
      replyInfo?: ApiInputDraftReplyInfo;
      forwardFromChatId?: string;
      forwardMessageIds?: number[];
    };
    requestId: number;
    status: 'loading' | 'applying' | 'failed';
    source: ApiFormattedText;
    result?: ApiFormattedText;
    style: ApiAiComposeStyle;
    isSilent?: boolean;
    scheduledAt?: number;
    scheduleRepeatPeriod?: number;
    confirmedStars?: number;
  };

  giveawayModal?: {
    chatId: string;
    isOpen?: boolean;
    gifts?: ApiPremiumGiftCodeOption[];
    selectedMemberIds?: string[];
    selectedChannelIds?: string[];
    prepaidGiveaway?: ApiTypePrepaidGiveaway;
    starOptions?: ApiStarGiveawayOption[];
  };

  deleteMessageModal?: {
    chatId: string;
    messageIds: number[];
    isSchedule?: boolean;
    onConfirm?: NoneToVoidFunction;
    reactionContext?: ReactionDeletionContext;
  };

  deleteMemberModal?: {
    chatId: string;
    peerId: string;
  };

  joinGroupCallModal?: {
    chatId: string;
    id: string;
    inviteHash?: string;
  };

  isBrowserCloseConfirmationModalOpen?: boolean;

  isGiftRecipientPickerOpen?: boolean;

  isQuickChatPickerOpen?: boolean;

  isFrozenAccountModalOpen?: boolean;

  starsGiftingPickerModal?: {
    isOpen?: boolean;
  };

  starsGiftModal?: {
    isCompleted?: boolean;
    isOpen?: boolean;
    forUserId?: string;
    starsGiftOptions?: ApiStarTopupOption[];
  };

  starsTransactionModal?: {
    transaction: ApiStarsTransaction;
  };
  starsSubscriptionModal?: {
    subscription: ApiStarsSubscription;
  };

  giftModal?: {
    forPeerId: string;
    gifts?: ApiPremiumGiftCodeOption[];
    selectedResaleGift?: ApiStarGift;
    isGiftMarket?: true;
    selectedGift?: ApiPremiumGiftCodeOption | ApiStarGift;
  };
  chatRefundModal?: {
    userId: string;
    starsToRefund: number;
  };

  disableSharingAboutModal?: {
    userId: string;
  };

  limitReachedModal?: {
    limit: ApiLimitTypeWithModal;
  };

  deleteFolderDialogModal?: number;

  createTopicPanel?: {
    chatId: string;
    isLoading?: boolean;
  };

  editTopicPanel?: {
    chatId: string;
    topicId: number;
    isLoading?: boolean;
  };

  requestedTranslations: {
    byChatId: Record<string, ChatRequestedTranslations>;
  };
  chatLanguageModal?: {
    chatId: string;
    messageId?: number;
    activeLanguage?: string;
  };

  chatlistModal?: {
    invite?: ApiChatlistInvite;
    removal?: {
      folderId: number;
      suggestedPeerIds?: string[];
    };
  };

  boostModal?: {
    chatId: string;
    isFeaturesOnly?: true;
    isOwner?: true;
    lockedFeature?: 'stories' | 'autoTranslation';
    booster?: {
      peerId: string;
      boosts: number;
    };
    boostStatus?: ApiBoostsStatus;
    myBoosts?: ApiMyBoost[];
    requestId?: number;
    isApplyingBoost?: true;
  };

  boostStatistics?: {
    chatId: string;
    boostStatus?: ApiBoostsStatus;
    isLoadingBoosters?: boolean;
    nextOffset?: string;
    boosts?: {
      count: number;
      list: ApiBoost[];
    };
    giftedBoosts?: {
      count: number;
      list: ApiBoost[];
    };
  };

  monetizationStatistics?: {
    chatId: string;
  };

  giftCodeModal?: {
    slug: string;
    message?: {
      chatId: string;
      messageId: number;
    };
    info: ApiCheckedGiftCode;
  };

  deleteAccountModal?: {
    selfDestructAccountDays: number;
  };

  isAgeVerificationModalOpen?: boolean;

  birthdaySetupModal?: {
    currentBirthday?: ApiBirthday;
    suggestForUserId?: string;
    isFromSuggestion?: boolean;
  };

  paidReactionModal?: {
    chatId: string;
    messageId: number;
  };

  suggestMessageModal?: {
    chatId: string;
    messageId?: number;
  };

  suggestedPostApprovalModal?: {
    chatId: string;
    messageId: number;
  };

  inviteViaLinkModal?: {
    missingUsers: ApiMissingInvitedUser[];
    chatId: string;
  };

  oneTimeMediaModal?: {
    message: ApiMessage;
  };

  collectibleInfoModal?: ApiCollectibleInfo & {
    peerId: string;
    type: 'phone' | 'username';
    collectible: string;
  };

  qrCodeModal?: {
    peerId: string;
    uniqueGifts?: ApiSavedStarGift[];
    uniqueGiftsNextOffset?: string;
  };

  walletModal?: {
    initialRecipient?: string;
    recipientUserId?: string;
    initialAmount?: bigint;
    initialComment?: string;
    isInitialCommentEncrypted?: boolean;
    shouldCloseAfterSend?: boolean;
    // Leaving the form for the main screen closes the wallet instead
    shouldCloseOnBack?: boolean;
    initialTransactionId?: string;
    initialReceiveAssetId?: string;
    shouldShowIntro?: boolean;
    isBuyPending?: boolean;
    // Shows the phrases of the account before the app passcode that protects them goes
    shouldReleaseKey?: boolean;
    shouldOpenCollectibles?: boolean;
    shouldOpenReceive?: boolean;
    // Opens on the proposal or request in `walletConnection`
    shouldOpenConnection?: boolean;
  };

  walletCardModal?: {
    userId: string;
  };

  // What the backend read from the recipient field, `false` when it recognized nothing
  walletParsedInput?: {
    input: string;
    request?: ApiPaymentRequest | false;
    isLoading?: boolean;
  };

  // How to pay the user the send form was opened for, per asset; `false` when they cannot be paid in it. With a
  // collectible, `COLLECTIBLE_REQUEST_KEY` holds where the user takes items.
  walletUserRequests?: {
    userId: string;
    requests: Record<string, ApiPaymentRequest | false>;
  };

  walletReceiveTarget?: {
    // See `buildWalletReceiveKey`
    key: string;
    target?: ApiReceiveTarget;
    error?: ApiWalletError;
  };

  // The payment, token or claim the form sent, until the form closes
  walletTransfer?: {
    status: 'pending' | 'done' | 'error';
    error?: ApiWalletError;
    transaction?: ApiWalletTransaction;
  };

  // The form's request to stake or unstake until the pool takes it; its record in the history follows it from then on
  walletStaking?: {
    status: 'pending' | 'done' | 'error';
    error?: ApiWalletError;
    // Of a refused request, so the form shows the refusal only while it shows that amount
    amount?: bigint;
  };

  // An app that wants to connect, a request of a connected one, or an operation on the connections. The requests live
  // here unlocked only while the window is open.
  walletConnection?: {
    status: 'pending' | 'ready' | 'done' | 'error';
    // The user is asked to answer `proposal` or `request`
    isReview?: true;
    proposal?: ApiWalletConnectionProposal;
    request?: ApiWalletAppRequest;
    isDeclining?: true;
    // The link of a connection the wallet made itself, shown once
    issued?: { name: string; uri: string };
    error?: ApiWalletError;
  };

  walletTransferFee?: {
    // See `buildWalletTransferFeeKey`
    key?: string;
    quote?: ApiPaymentQuote;
    // The fee of a collectible, which can be in an asset other than the one being sent
    collectibleFee?: ApiAmount;
    error?: ApiWalletError;
    isLoading?: boolean;
  };

  // A collectible about to move between the wallet and the account's received gifts
  walletGiftDeposit?: {
    collectibleAddress: string;
    fee?: ApiAmount;
    error?: ApiWalletError;
    isLoading?: boolean;
  };

  // Users the chat search found for the typed recipient name, among the own chats and elsewhere
  walletRecipientSearch?: {
    query: string;
    localUserIds: string[];
    globalUserIds: string[];
  };

  walletMnemonic?: {
    status: 'pending' | 'ready' | 'error';
    words?: string[];
    error?: ApiWalletError;
  };

  walletBackup?: {
    status: 'pending' | 'done' | 'error';
    error?: ApiWalletError;
  };

  // A key rotation that is prepared to turn the backup off. The user sees and confirms its phrase before the keys
  // change. Like all tab state, it is never saved to the cache.
  walletKeyRotation?: {
    fromAddress: string;
    words: string[];
  };

  // The removal of a phrase that the device keeps for another wallet. It requires the passcode.
  walletSavedRemoval?: {
    status: 'pending' | 'done' | 'error';
    error?: ApiWalletError;
  };

  walletReplace?: {
    status: 'pending' | 'done' | 'error';
    error?: ApiWalletError;
  };

  walletCommentDecryption?: {
    transactionId: string;
    status: 'pending' | 'error';
    error?: ApiWalletError;
  };

  checkoutModal?: {
    subject: ApiCheckoutSubject;
    checkout?: ApiCheckout;
    status?: ApiCheckoutStatus;
    error?: ApiWalletError;
    // The option being paid
    pendingOptionId?: string;
  };

  starsBalanceModal?: {
    originStarsPayment?: TabState['starsPayment'];
    originGift?: StarGiftInfo;
    originReaction?: {
      chatId: string;
      messageId: number;
      amount: number;
    };
    topup?: {
      balanceNeeded: number;
      purpose?: string;
    };
    currency?: ApiTypeCurrencyAmount['currency'];
    isWithdrawalChecking?: boolean;
    shouldReturnToWallet?: boolean;
  };

  giftInfoModal?: {
    peerId?: string;
    recipientId?: string;
    gift: ApiSavedStarGift | ApiStarGift;
    craftSlotIndex?: number;
    isFromMessage?: boolean;
  };

  giftInfoValueModal?: {
    valueInfo: ApiUniqueStarGiftValueInfo;
    gift: ApiStarGiftUnique;
  };

  lockedGiftModal?: {
    untilDate?: number;
    reason?: ApiFormattedText;
  };

  giftResalePriceComposerModal?: {
    peerId?: string;
    gift: ApiSavedStarGift | ApiStarGift;
  };

  giftTransferModal?: {
    gift: ApiSavedStarGift;
  };

  giftTransferConfirmModal?: {
    gift: ApiSavedStarGift;
    recipientId: string;
  };

  giftDescriptionRemoveModal?: {
    gift: ApiSavedStarGift;
    price: number;
    details: ApiStarGiftAttributeOriginalDetails;
  };

  giftOfferAcceptModal?: {
    peerId: string;
    messageId: number;
    gift: ApiStarGiftUnique;
    price: ApiTypeCurrencyAmount;
  };

  giftUpgradeModal?: {
    sampleAttributes: ApiStarGiftAttribute[];
    recipientId?: string;
    gift?: ApiSavedStarGift;
    prices?: ApiStarGiftUpgradePrice[];
    nextPrices?: ApiStarGiftUpgradePrice[];
    currentUpgradeStars?: number;
    minPrice?: number;
    maxPrice?: number;
  };

  giftCraftModal?: {
    regularGiftId?: string;
    regularGiftTitle?: string;
    gift1?: ApiSavedStarGift;
    gift2?: ApiSavedStarGift;
    gift3?: ApiSavedStarGift;
    gift4?: ApiSavedStarGift;
    previewAttributes?: ApiStarGiftAttribute[];
    myCraftableGifts?: ApiSavedStarGift[];
    myCraftableGiftsNextOffset?: string;
    shouldRefreshMyCraftableGifts?: boolean;
    marketCraftableGifts?: ApiStarGiftUnique[];
    marketCraftableGiftsNextOffset?: string;
    marketCraftableGiftsCount?: number;
    isMarketLoading?: boolean;
    marketFilter: ResaleGiftsFilterOptions;
    marketAttributes?: ApiStarGiftAttribute[];
    marketCounters?: ApiStarGiftAttributeCounter[];
    marketAttributesHash?: string;
    marketUpdateIteration: number;
    craftResult?: {
      success: true;
      gift: ApiStarGiftUnique;
    } | {
      success: false;
      isError?: true;
    };
  };

  giftCraftSelectModal?: {
    slotIndex: number;
    isLoading?: boolean;
  };

  giftCraftInfoModal?: {
    gift: ApiStarGiftUnique;
  };

  giftWithdrawModal?: {
    gift: ApiSavedStarGift;
    isLoading?: boolean;
    errorKey?: RegularLangFnParameters;
  };

  giftMoveToWalletModal?: {
    gift: ApiSavedStarGift;
    fee?: ApiAmount;
    isPasswordStep?: boolean;
    isLoading?: boolean;
    errorKey?: RegularLangFnParameters;
    passwordErrorKey?: RegularLangFnParameters;
  };

  gramWithdrawModal?: {
    amount: ApiTonAmount;
    isPasswordStep?: boolean;
    isLoading?: boolean;
    errorKey?: RegularLangFnParameters;
    passwordErrorKey?: RegularLangFnParameters;
  };

  giftStatusInfoModal?: {
    emojiStatus: ApiEmojiStatusCollectible;
  };

  giftPreviewModal?: {
    attributes: ApiStarGiftAttribute[];
    originGift: ApiStarGift;
    shouldShowCraftableOnStart?: boolean;
  };

  giftAuctionModal?: {
    auctionGiftId: string;
    sampleAttributes?: ApiStarGiftAttribute[];
  };

  giftAuctionBidModal?: {
    auctionGiftId: string;
    peerId?: string;
    message?: ApiFormattedText;
    shouldHideName?: boolean;
  };

  giftAuctionInfoModal?: {
    auctionGiftId: string;
  };

  aboutStarGiftModal?: {
    videoId?: string;
    videoThumbnail?: ApiThumbnail;
  };

  giftAuctionChangeRecipientModal?: {
    auctionGiftId: string;
    oldPeerId?: string;
    newPeerId?: string;
    message?: ApiFormattedText;
    shouldHideName?: boolean;
  };

  giftAuctionAcquiredModal?: {
    giftId?: string;
    giftTitle?: string;
    giftSticker?: ApiSticker;
    acquiredGifts?: ApiStarGiftAuctionAcquiredGift[];
  };

  activeGiftAuctionsModal?: true;

  starGiftPriceDecreaseInfoModal?: {
    prices: ApiStarGiftUpgradePrice[];
    currentPrice: number;
    minPrice: number;
    maxPrice: number;
  };

  suggestedStatusModal?: {
    botId: string;
    webAppKey?: string;
    customEmojiId: string;
    duration?: number;
  };

  profileRatingModal?: {
    userId: string;
    level: number;
  };

  monetizationVerificationModal?: {
    chatId: string;
    isLoading?: boolean;
    errorKey?: RegularLangFnParameters;
  };

  quickPreview?: {
    chatId: string;
    threadId?: ThreadId;
    newsFeedPost?: NewsFeedQuickPreviewPost;
  };

  isPasskeyModalOpen?: boolean;

  settingsConfirmation?: SettingsConfirmation;

  leaveGroupModal?: {
    chatId: string;
    nextOwnerId?: string;
  };

  autoDeleteTimerModal?: {
    chatId: string;
  };

  isTwoFaCheckModalOpen?: true;

  isWaitingForStarGiftUpgrade?: true;
  isWaitingForStarGiftTransfer?: true;
  insertingPeerIdMention?: string;
  shouldSaveAttachmentsCompression?: boolean;

  isAiProviderModalOpen?: boolean;

  rankModal?: {
    chatId: string;
    userId: string;
    isAdmin?: boolean;
    isOwner?: boolean;
    rank?: string;
  };
  editRankModal?: {
    chatId: string;
    userId: string;
    isAdmin?: boolean;
    isOwner?: boolean;
    rank?: string;
  };
  messageMediaEditorRequest?: {
    chatId: string;
    messageId: number;
    videoTime?: number;
  };
};
