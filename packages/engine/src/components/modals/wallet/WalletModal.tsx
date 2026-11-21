import {
  memo, onFullyIdle, useEffect, useMemo, useRef, useState,
} from '../../../lib/teact/teact';
import { getActions, getGlobal, withGlobal } from '../../../global';

import type {
  ApiWalletBalance, ApiWalletCollectible, ApiWalletConnection, ApiWalletStakingInfo, ApiWalletTransaction,
} from '../../../api/types';
import type { TabState } from '../../../global/types';
import type { AnimationLevel } from '../../../types';
import type { RegularLangKey } from '../../../types/language';
import type { CardEditorRef } from './helpers/cardEditing';
import { SettingsScreens } from '../../../types';
import { WalletScreen } from './types';

import { TON_CURRENCY_CODE, WALLET_FIRST_TRANSFER_SUGGESTION } from '../../../config';
import { getIsWalletTransferSubmitted, WALLET_ERROR_LANG_KEYS } from '../../../global/helpers';
import {
  selectCanExportWalletPhrase, selectCapability, selectIsWalletKeyMissing,
  selectShouldLoopStickers, selectTabState, selectWalletAddress, selectWalletBalances, selectWalletStaking,
  selectWalletTransactions,
} from '../../../global/selectors';
import { selectSharedSettings } from '../../../global/selectors/sharedState';
import buildClassName from '../../../util/buildClassName';
import { formatAssetAmount, formatAssetNumber } from '../../../util/localization/format';
import { resolveTransitionName } from '../../../util/resolveTransitionName';
import { getPendingStake } from './helpers/staking';
import useWalletConnectionFlows from './useWalletConnectionFlows';
import useWalletCredentials from './useWalletCredentials';
import useWalletKeyFlows from './useWalletKeyFlows';
import useWalletNavigation from './useWalletNavigation';
import useWalletSendFlow from './useWalletSendFlow';
import useWalletStakingFlow from './useWalletStakingFlow';

import useInterval from '../../../hooks/schedulers/useInterval';
import useIsServerTimeReached from '../../../hooks/schedulers/useIsServerTimeReached';
import useTimeout from '../../../hooks/schedulers/useTimeout';
import useCurrentOrPrev from '../../../hooks/useCurrentOrPrev';
import useEffectOnce from '../../../hooks/useEffectOnce';
import useEffectWithPrevDeps from '../../../hooks/useEffectWithPrevDeps';
import useFlag from '../../../hooks/useFlag';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';
import useResizeObserver from '../../../hooks/useResizeObserver';

import GramIcon from '../../common/icons/GramIcon';
import Icon from '../../common/icons/Icon';
import Button from '../../ui/Button';
import ConfirmDialog from '../../ui/ConfirmDialog';
import DropdownMenu from '../../ui/DropdownMenu';
import Link from '../../ui/Link';
import MenuItem from '../../ui/MenuItem';
import Spinner from '../../ui/Spinner';
import Transition from '../../ui/Transition';
import WalletAddressGroups from './WalletAddressGroups';
import WalletAddressQrModal from './WalletAddressQrModal';
import WalletAssetScreen from './WalletAssetScreen';
import WalletCollectibleScreen from './WalletCollectibleScreen';
import WalletConnectedAppScreen from './WalletConnectedAppScreen';
import WalletConnectedAppsScreen from './WalletConnectedAppsScreen';
import WalletConnectionScreen from './WalletConnectionScreen';
import WalletCurrencyScreen from './WalletCurrencyScreen';
import WalletDeleteScreen from './WalletDeleteScreen';
import WalletDisableBackupScreen from './WalletDisableBackupScreen';
import WalletEnterPhraseScreen from './WalletEnterPhraseScreen';
import WalletHowItWorksModal from './WalletHowItWorksModal';
import WalletIntroScreen from './WalletIntroScreen';
import WalletIssueTokenScreen from './WalletIssueTokenScreen';
import WalletMainScreen, { COLLECTIBLES_TAB_INDEX, TRANSACTIONS_TAB_INDEX } from './WalletMainScreen';
import WalletMoveToGiftsDialog from './WalletMoveToGiftsDialog';
import WalletPasscodeRequiredScreen from './WalletPasscodeRequiredScreen';
import WalletPasswordScreen from './WalletPasswordScreen';
import WalletPhraseInfoScreen from './WalletPhraseInfoScreen';
import WalletPhraseScreen from './WalletPhraseScreen';
import WalletReceiveFlowScreen from './WalletReceiveFlowScreen';
import WalletReleaseKeyScreen from './WalletReleaseKeyScreen';
import WalletReplaceScreen from './WalletReplaceScreen';
import WalletSendAmountScreen from './WalletSendAmountScreen';
import WalletSendFlight from './WalletSendFlight';
import WalletSendRecipientScreen from './WalletSendRecipientScreen';
import WalletSettingsScreen from './WalletSettingsScreen';
import WalletSlide from './WalletSlide';
import WalletStakingAmountScreen from './WalletStakingAmountScreen';
import WalletStakingIntroModal from './WalletStakingIntroModal';
import WalletStakingPendingScreen from './WalletStakingPendingScreen';
import WalletStakingScreen from './WalletStakingScreen';
import WalletTransactionScreen from './WalletTransactionScreen';
import Modal, {
  ModalCloseButton, ModalHeader, ModalHeaderAction, ModalTitle,
} from '@gili/modal/Modal';

import styles from './WalletModal.module.scss';

export type OwnProps = {
  modal: TabState['walletModal'];
};

type StateProps = {
  canExportPhrase?: boolean;
  // The backup is off and the phrase is not on this device, so the wallet cannot sign
  isKeyMissing?: boolean;
  hasLocalSecret?: boolean;
  hasAppPasscode?: boolean;
  address?: string;
  balances?: ApiWalletBalance[];
  canTopUp?: boolean;
  canMoveCollectibles?: boolean;
  transactions?: ApiWalletTransaction[];
  walletReceiveTarget?: TabState['walletReceiveTarget'];
  collectibles?: ApiWalletCollectible[];
  walletTransfer?: TabState['walletTransfer'];
  walletStaking?: TabState['walletStaking'];
  walletMnemonic?: TabState['walletMnemonic'];
  walletBackup?: TabState['walletBackup'];
  walletKeyRotation?: TabState['walletKeyRotation'];
  walletReplace?: TabState['walletReplace'];
  walletSavedRemoval?: TabState['walletSavedRemoval'];
  walletCommentDecryption?: TabState['walletCommentDecryption'];
  walletConnection?: TabState['walletConnection'];
  connections?: ApiWalletConnection[];
  decryptedComments?: Record<string, string>;
  animationLevel: AnimationLevel;
  isStakingAvailable?: boolean;
  // Absent while staking is off for the user
  staking?: ApiWalletStakingInfo;
};

// The amount screens keep the white surface the amount stands on
const SURFACE_SCREENS = new Set([WalletScreen.SendAmount, WalletScreen.Stake, WalletScreen.Unstake]);

const SCREEN_TITLE_KEYS: Partial<Record<WalletScreen, RegularLangKey>> = {
  [WalletScreen.Main]: 'WalletTitle',
  [WalletScreen.Receive]: 'WalletReceiveTitle',
  [WalletScreen.Currency]: 'WalletBuyCurrency',
  [WalletScreen.Send]: 'WalletSendTitle',
  [WalletScreen.SendAmount]: 'WalletSendTitle',
  [WalletScreen.Transaction]: 'WalletTransactionTitle',
  [WalletScreen.Collectible]: 'WalletCollectibleTitle',
  [WalletScreen.Asset]: 'WalletAsset',
  [WalletScreen.IssueToken]: 'WalletIssueToken',
  [WalletScreen.Settings]: 'WalletSettingsTitle',
  [WalletScreen.Connection]: 'WalletConnectScreenTitle',
  [WalletScreen.ConnectedApps]: 'WalletConnectedApps',
  [WalletScreen.Password]: 'CheckPasswordTitle',
  [WalletScreen.Passcode]: 'WalletPasscodeTitle',
  [WalletScreen.Staking]: 'WalletStakingTitle',
  [WalletScreen.Stake]: 'WalletStakeTitle',
  [WalletScreen.Unstake]: 'WalletUnstakeTitle',
  [WalletScreen.StakingPending]: 'WalletStakingTitle',
};

// The updates of the backend come at once; the poll is the fallback for a lost one
const POLL_INTERVAL = 30000;
// The pool pays the pending amount out some time after its round closes, and no update tells when. The position is
// asked for once this long after the close, and then with the regular poll.
const STAKING_PAYOUT_CHECK_DELAY = 15000;

const WalletModal = ({
  balances, canMoveCollectibles, canTopUp, connections, modal, canExportPhrase, isKeyMissing, hasLocalSecret,
  hasAppPasscode, address, transactions, collectibles, walletConnection, walletReceiveTarget, walletTransfer,
  walletStaking, walletMnemonic, walletBackup, walletKeyRotation, walletReplace, walletSavedRemoval,
  walletCommentDecryption, decryptedComments, animationLevel, isStakingAvailable, staking,
}: OwnProps & StateProps) => {
  const {
    clearWalletConnection, clearWalletReceiveTarget, clearWalletTransfer, forgetWalletKeys, loadWalletBalances,
    openWalletModal, closeWalletModal, loadWalletState, loadWalletTransactions, openOnrampSession, decryptWalletComment,
    clearWalletCommentDecryption, openSettingsScreen, openUrl, openStarsBalanceModal, loadWalletCollectibles,
    dismissWalletIntro, dismissSuggestion, saveWalletCardDraft, clearWalletReceiveRequest, loadWalletStaking,
  } = getActions();

  const lang = useLang();

  // The diamonds share one model; it is fetched while the user looks at the balance, before any screen draws one
  useEffectOnce(() => {
    onFullyIdle(() => {
      if (!selectShouldLoopStickers(getGlobal())) return;

      void import('../../../lib/diamond/model').then(({ loadModel }) => loadModel()).catch(() => undefined);
    });
  });

  // Kept through the closing animation, or the slide would swing to the main screen as the dialog fades out
  const rootScreen = useCurrentOrPrev(
    modal && (modal.shouldOpenConnection ? WalletScreen.Connection
      : modal.initialTransactionId ? (modal.shouldShowIntro ? WalletScreen.Intro : WalletScreen.Transaction)
        : WalletScreen.Main), true,
  ) ?? WalletScreen.Main;
  const navigation = useWalletNavigation(rootScreen);
  const {
    screen, stack, direction, isInstant, push, back, reset,
  } = navigation;

  const credentials = useWalletCredentials({
    navigation,
    hasLocalSecret,
    hasAppPasscode,
    walletTransfer,
    walletStaking,
    walletMnemonic,
    walletBackup,
    walletReplace,
    walletSavedRemoval,
    walletCommentDecryption,
    walletConnection,
  });
  const { intent: credentialIntent, drop: dropCredentials } = credentials;

  const keysFlows = useWalletKeyFlows({
    navigation,
    credentials,
    hasAppPasscode,
    hasLocalSecret,
    walletMnemonic,
    walletBackup,
    walletKeyRotation,
    walletReplace,
    walletSavedRemoval,
    ownAddress: address,
  });
  const { pendingReplace, wrongPhrase, handleImportOwnWallet } = keysFlows;

  const connectionFlows = useWalletConnectionFlows({ navigation, credentials, walletConnection });
  const selectedConnection = connections?.find(({ id }) => id === connectionFlows.selectedConnectionId);
  const shownConnection = useCurrentOrPrev(selectedConnection, true);
  const issuedLink = useCurrentOrPrev(walletConnection?.issued, true);

  const [isPhraseWhyOpen, openPhraseWhy, closePhraseWhy] = useFlag();
  const [isHowItWorksOpen, openHowItWorks, closeHowItWorks] = useFlag();

  const [selectedTransactionId, setSelectedTransactionId] = useState<string | undefined>();
  const [selectedCollectibleAddress, setSelectedCollectibleAddress] = useState<string | undefined>();
  const [selectedAssetId, setSelectedAssetId] = useState<string | undefined>();
  const [activeTab, setActiveTab] = useState(0);

  const [isSendFlightReady, setIsSendFlightReady] = useState(false);

  // The collectibles tab hides the row the diamond lands in
  const handleSendFlightStart = useLastCallback(() => {
    setActiveTab(TRANSACTIONS_TAB_INDEX);
  });

  const handleTokenIssued = useLastCallback((transactionId: string) => {
    setSelectedTransactionId(transactionId);
    push(WalletScreen.Transaction);
  });

  const sendFlow = useWalletSendFlow({
    modal,
    navigation,
    credentials,
    isKeyMissing,
    address,
    collectibles,
    walletTransfer,
    isFlightReady: isSendFlightReady,
    canMoveCollectibles,
    onKeyMissing: handleImportOwnWallet,
    onTokenIssued: handleTokenIssued,
    onFlightStart: handleSendFlightStart,
  });
  const { draft: sendDraft, isSendScreen } = sendFlow;

  const hasWallet = Boolean(address);
  const isOpen = Boolean(modal);
  const hasStaking = Boolean(staking);

  const stakingFlow = useWalletStakingFlow({
    navigation,
    credentials,
    isOpen,
    isKeyMissing,
    balance: balances?.find(({ asset }) => asset.id === staking?.asset.id)?.available,
    staking,
    walletStaking,
    isFlightReady: isSendFlightReady,
    onKeyMissing: handleImportOwnWallet,
    onFlightStart: handleSendFlightStart,
  });

  // The dialog explains staking: as an offer from the card, or as information from the amount screen. The kind stays
  // while the dialog closes, so its button does not change under the animation.
  const [stakingIntent, setStakingIntent] = useState<'offer' | 'info'>();
  const shownStakingIntent = useCurrentOrPrev(stakingIntent, true);
  const shownStaking = useCurrentOrPrev(staking, true);

  // Its button would lead to a screen that staking turned off removes at once
  useEffect(() => {
    if (!hasStaking) setStakingIntent(undefined);
  }, [hasStaking]);

  // Names the screen whose slide is scrolled, so a screen that opens fresh starts without the header edge
  const [scrolledScreen, setScrolledScreen] = useState<WalletScreen | undefined>();
  const isScrolled = scrolledScreen === screen;
  const handleSlideScrolledChange = useLastCallback((isSlideScrolled: boolean) => {
    setScrolledScreen(isSlideScrolled ? screen : undefined);
  });

  useInterval(() => {
    loadWalletState();
    loadWalletBalances();
    loadWalletTransactions({ shouldRefresh: true });

    if (collectibles) {
      loadWalletCollectibles({ shouldRefresh: true });
    }
  }, isOpen ? POLL_INTERVAL : undefined);

  // The position needs the address and the staking switch, which can come after the wallet opens. A replaced wallet
  // clears the position of the old one, so a new address loads it at once as well.
  const canLoadStaking = isOpen && hasWallet && Boolean(isStakingAvailable);

  useEffect(() => {
    if (canLoadStaking) loadWalletStaking();
  }, [canLoadStaking, address]);

  useInterval(() => {
    loadWalletStaking();
  }, canLoadStaking ? POLL_INTERVAL : undefined, true);

  const pendingStake = staking?.pending;
  const isStakingPayoutDue = useIsServerTimeReached(getPendingStake(staking)?.roundClosesAt);

  useTimeout(loadWalletStaking, isOpen && isStakingPayoutDue ? STAKING_PAYOUT_CHECK_DELAY : undefined);

  // The payout lands in the balance and the history, which load once it has come
  useEffectWithPrevDeps(([prevPendingStake]) => {
    if (!isOpen || pendingStake === undefined || prevPendingStake === undefined || pendingStake >= prevPendingStake) {
      return;
    }

    loadWalletBalances();
    loadWalletTransactions({ shouldRefresh: true });
  }, [pendingStake, isOpen]);

  // As in the iOS app, card edits wait for a pause, but leaving the wallet saves them at once
  useEffect(() => {
    if (!isOpen) return undefined;

    return saveWalletCardDraft;
  }, [isOpen]);

  // Screens like Receive have nothing to show without an address, so the modal falls back to the main screen
  useEffect(() => {
    if (isOpen && !address) reset();
  }, [isOpen, address, reset]);

  // Keyed on the values, so a new `modal` object with the same ones does not run the effect again
  const shouldReleaseKey = modal?.shouldReleaseKey;
  const initialTransactionId = modal?.initialTransactionId;
  const shouldOpenCollectibles = modal?.shouldOpenCollectibles;
  const shouldOpenReceive = modal?.shouldOpenReceive || Boolean(modal?.initialReceiveAssetId);
  const initialReceiveAssetId = modal?.initialReceiveAssetId;
  const hasCollectibles = Boolean(collectibles?.length);

  // The main screen falls back to the transactions tab while there are no collectibles, and they load with the screen,
  // so the collectibles tab is chosen once they arrive
  useEffect(() => {
    if (shouldOpenCollectibles && hasCollectibles) setActiveTab(COLLECTIBLES_TAB_INDEX);
  }, [shouldOpenCollectibles, hasCollectibles]);

  useEffect(() => {
    if (shouldReleaseKey) {
      push(WalletScreen.ReleaseKey);
      return;
    }

    // Something outside the wallet offered to add funds; the address shows once it is known
    if (shouldOpenReceive && address) {
      setSelectedAssetId(initialReceiveAssetId);
      push(WalletScreen.Receive);
      clearWalletReceiveRequest();
      return;
    }

    if (initialTransactionId) setSelectedTransactionId(initialTransactionId);
  }, [shouldReleaseKey, shouldOpenReceive, initialReceiveAssetId, address, initialTransactionId, push]);

  const handleCloseAnimationEnd = useLastCallback(() => {
    reset();
    credentials.reset();
    keysFlows.reset();
    connectionFlows.reset();
    closePhraseWhy();
    setSelectedTransactionId(undefined);
    setSelectedCollectibleAddress(undefined);
    setSelectedAssetId(undefined);
    clearWalletReceiveTarget();
    sendFlow.reset();
    stakingFlow.reset();
    setStakingIntent(undefined);
    setActiveTab(0);
  });

  // A request already out keeps its flow until the answer lands, or the form could be sent again.
  // Reading the phrase or a comment changes nothing on the server, so leaving just drops the answer.
  const isReading = credentials.intent === 'phrase' || credentials.intent === 'decrypt';
  const isRequestPending = (credentials.flow?.status === 'pending' && !isReading)
    || walletConnection?.status === 'pending';

  const handleClose = useLastCallback(() => {
    if (isRequestPending) return;

    closeWalletModal();
  });

  // Opened from a wallet card, the form has only the main screen below it, and the user did not come from there
  const shouldBackClose = Boolean(modal?.shouldCloseOnBack && stack.length === 2);

  const handleBack = useLastCallback(() => {
    if (isRequestPending) return;

    if (shouldBackClose) {
      closeWalletModal();
      return;
    }

    credentials.handleBack();
    keysFlows.handleBack();
    connectionFlows.handleBack();

    // A late decryption answer is dropped; without a request its `PASSWORD_MISSING` cannot open the password screen
    if (screen === WalletScreen.Transaction) {
      clearWalletCommentDecryption();
      credentials.drop();
    }

    sendFlow.handleBack();
    stakingFlow.handleBack();
    back();
  });

  const handleOpenSettings = useLastCallback(() => {
    push(WalletScreen.Settings);
  });

  const handleProtectAccount = useLastCallback(() => {
    openSettingsScreen({ screen: SettingsScreens.TwoFaDisabled });
    closeWalletModal();
  });

  const handleOpenEarnings = useLastCallback(() => {
    closeWalletModal();
    openStarsBalanceModal({ currency: TON_CURRENCY_CODE, shouldReturnToWallet: true });
  });

  const handleOpenPasscodeSettings = useLastCallback(() => {
    openSettingsScreen({ screen: hasAppPasscode ? SettingsScreens.PasscodeEnabled : SettingsScreens.PasscodeDisabled });
    closeWalletModal();
  });

  const handleReleaseKeyRemove = useLastCallback(() => {
    forgetWalletKeys();
  });

  const selectedTransaction = useMemo(
    () => transactions?.find(({ id }) => id === selectedTransactionId),
    [transactions, selectedTransactionId],
  );
  const selectedBalance = balances?.find(({ asset }) => asset.id === selectedAssetId);

  const handleDecryptComment = useLastCallback(() => {
    clearWalletCommentDecryption();

    const transactionId = selectedTransaction!.id;
    credentials.ask({ intent: 'decrypt', run: (entered) => decryptWalletComment({ transactionId, ...entered }) });
  });

  // The decrypted text lands in the transaction details, so the password screen that unlocked it makes way
  const decryptedComment = selectedTransaction ? decryptedComments?.[selectedTransaction.id] : undefined;

  useEffect(() => {
    if (!decryptedComment || credentialIntent !== 'decrypt'
      || (screen !== WalletScreen.Password && screen !== WalletScreen.Passcode)) {
      return;
    }

    dropCredentials();
    back();
  }, [decryptedComment, screen, credentialIntent, dropCredentials, back]);

  const headerBalanceRef = useRef<HTMLButtonElement>();
  // The card editor of the wallet screen, which the gift screen asks to make and animate its changes
  const cardEditorRef: CardEditorRef = useRef();
  const [headerBalanceWidth, setHeaderBalanceWidth] = useState(0);

  const handleOpenInExplorer = useLastCallback(() => {
    // The backend names the explorer, so the open-link prompt is skipped
    openUrl({ url: selectedTransaction!.url!, shouldSkipModal: true });
  });

  // Dismissing the intro re-roots the modal on the transfer screen and tells the server not to offer it again
  const handleIntroDone = useLastCallback(() => {
    dismissWalletIntro();
    dismissSuggestion({ suggestion: WALLET_FIRST_TRANSFER_SUGGESTION });
  });

  const isTransactionRoot = stack.length === 1;
  // A request opened on its own has no screens to move between, so the dialog takes the height of its content
  const isAutoHeight = screen === WalletScreen.Connection && stack.length === 1;
  const handleOpenWallet = useLastCallback(() => {
    openWalletModal();
  });

  const handleOpenTransaction = useLastCallback((transaction: ApiWalletTransaction) => {
    // Like Android, a gift moved from the own gifts opens as the gift itself while the wallet holds it
    const ownedGift = transaction.peer.type === 'gifts' && transaction.collectible
      ? collectibles?.find(({ address: itemAddress }) => itemAddress === transaction.collectible!.address)
      : undefined;
    if (ownedGift) {
      handleOpenCollectible(ownedGift);
      return;
    }

    setSelectedTransactionId(transaction.id);
    push(WalletScreen.Transaction);
  });

  const selectedCollectible = useMemo(
    () => collectibles?.find(({ address: itemAddress }) => itemAddress === selectedCollectibleAddress),
    [collectibles, selectedCollectibleAddress],
  );

  const handleOpenCollectible = useLastCallback((collectible: ApiWalletCollectible) => {
    setSelectedCollectibleAddress(collectible.address);
    push(WalletScreen.Collectible);
  });

  const handleOpenAsset = useLastCallback((assetId: string) => {
    setSelectedAssetId(assetId);
    push(WalletScreen.Asset);
  });

  // From an asset or the send form, only that asset is received; from the main screen, the user picks one
  const handleOpenReceive = useLastCallback(() => {
    clearWalletReceiveTarget();
    if (isSendScreen) {
      setSelectedAssetId(sendDraft.request?.asset.id);
    } else if (screen !== WalletScreen.Asset) {
      setSelectedAssetId(undefined);
    }
    push(WalletScreen.Receive);
  });

  const handleReceiveAssetSelect = useLastCallback((assetId: string) => {
    clearWalletReceiveTarget();
    setSelectedAssetId(assetId);
  });

  const handleOpenIssueToken = useLastCallback(() => {
    clearWalletTransfer();
    push(WalletScreen.IssueToken);
  });

  const handleOpenBuy = useLastCallback(() => {
    openOnrampSession({ assetId: receiveAssetId });
  });

  const handleOpenCurrency = useLastCallback(() => {
    push(WalletScreen.Currency);
  });

  // With nothing staked, the card offers staking first, or only explains it while the pool takes no stakes
  const handleOpenStaking = useLastCallback(() => {
    if (!staking) return;

    if (staking.staked > 0n) {
      push(WalletScreen.Staking);
    } else {
      setStakingIntent(staking.isHalted || staking.areDepositsClosed ? 'info' : 'offer');
    }
  });

  const handleOpenStakingPending = useLastCallback(() => {
    push(WalletScreen.StakingPending);
  });

  const handleOpenStakingInfo = useLastCallback(() => {
    setStakingIntent('info');
  });

  const handleStakingIntroClose = useLastCallback(() => {
    setStakingIntent(undefined);
  });

  const handleStakingIntroStake = useLastCallback(() => {
    setStakingIntent(undefined);
    stakingFlow.handleOpenStake();
  });

  // Memoized: the phrase screen is a memo component, and a new node each render would re-render it while the user types
  const isOwnPhraseExpected = Boolean(pendingReplace?.isOwnExpected);
  const enterPhraseSubtitle = useMemo(() => (
    isOwnPhraseExpected
      ? lang('WalletSecretPhraseSubtitle', {
        why: <Link isPrimary onClick={openPhraseWhy}>{lang('WalletSecretPhraseWhy')}</Link>,
      }, { withNodes: true })
      : lang(pendingReplace ? 'WalletImportPhraseSubtitle' : 'WalletEnterPhraseSubtitle')
  ), [isOwnPhraseExpected, pendingReplace, lang, openPhraseWhy]);

  const screenTitleKey = isSendScreen && sendDraft.collectibleAddress
    ? 'WalletSendCollectibleTitle' : SCREEN_TITLE_KEYS[screen];
  const transitionName = resolveTransitionName('layers', animationLevel, isInstant);

  // A wallet of one asset with one address shows it on the accent background right away. With more to choose from, the
  // screen is a form.
  const receiveAssetId = selectedAssetId ?? (balances?.length === 1 ? balances[0].asset.id : undefined);
  const isReceiveAccent = balances?.length === 1 && !balances[0].rails.includes('invoice');
  const getIsAccent = (key: WalletScreen) => key === WalletScreen.Receive && isReceiveAccent;

  const sendRequest = sendDraft.request;
  const sendBalance = sendRequest && !sendDraft.collectibleAddress && sendRequest.rail !== 'token'
    ? balances?.find(({ asset }) => asset.id === sendRequest.asset.id) : undefined;
  const hasHeaderBalance = screen === WalletScreen.SendAmount && Boolean(sendBalance);
  const canSendMax = Boolean(sendBalance && (sendRequest!.rail === 'address' || sendRequest!.amount === undefined));
  const isSendSubmitted = getIsWalletTransferSubmitted(walletTransfer);
  useResizeObserver(headerBalanceRef, (entry) => {
    setHeaderBalanceWidth(entry.borderBoxSize[0].inlineSize);
  }, !hasHeaderBalance);

  const header = (
    <ModalHeader
      className={buildClassName(
        styles.header,
        getIsAccent(screen) && styles.headerOnAccent,
        SURFACE_SCREENS.has(screen) && styles.headerOnSurface,
        isScrolled && !getIsAccent(screen) && styles.headerScrolled,
      )}
      noMask
    >
      <ModalCloseButton
        className={styles.headerButton}
        onBack={stack.length > 1 && !shouldBackClose ? handleBack : undefined}
      />
      <ModalTitle>
        <div
          className={buildClassName(
            styles.headerTitleBox,
            // The balance is measured after its first frame, and the title would cover it there
            hasHeaderBalance && !headerBalanceWidth && styles.headerTitleBoxUnmeasured,
          )}
          style={hasHeaderBalance ? `--header-action-width: ${headerBalanceWidth}px` : undefined}
        >
          <Transition
            name={isInstant ? 'none' : 'slideVerticalFade'}
            // Both send screens have the same title, which must not slide out and back in
            activeKey={isSendScreen ? WalletScreen.Send : screen}
            direction={direction}
            className={styles.headerTitle}
          >
            {screenTitleKey ? <span className={styles.headerTitleText}>{lang(screenTitleKey)}</span> : ' '}
          </Transition>
        </div>
      </ModalTitle>
      {screen === WalletScreen.Main && hasWallet && (
        <ModalHeaderAction>
          <Button
            round
            color="translucent"
            size="tiny"
            ariaLabel={lang('WalletSettingsTitle')}
            onClick={handleOpenSettings}
          >
            <Icon name="settings" />
          </Button>
        </ModalHeaderAction>
      )}
      {hasHeaderBalance && (
        <ModalHeaderAction>
          <button
            ref={headerBalanceRef}
            type="button"
            className={styles.headerBalance}
            title={canSendMax ? lang('WalletSendMax') : undefined}
            onClick={isSendSubmitted || !canSendMax ? undefined : sendFlow.handleSendMax}
          >
            <span className={styles.headerBalanceLabel}>{lang('StarsBalance')}</span>
            <span className={styles.headerBalanceAmount}>
              {balances!.length > 1 ? formatAssetAmount(lang, sendBalance.available, sendBalance.asset, true) : (
                <>
                  <GramIcon />
                  {formatAssetNumber(lang, sendBalance.available, sendBalance.asset.decimals, true)}
                </>
              )}
            </span>
          </button>
        </ModalHeaderAction>
      )}
      {screen === WalletScreen.Transaction && (
        <ModalHeaderAction>
          <DropdownMenu
            className={buildClassName(styles.headerMenu, 'with-menu-transitions')}
            trigger={HeaderMenuButton}
            positionX="right"
          >
            {Boolean(selectedTransaction?.url) && (
              <MenuItem icon="search" onClick={handleOpenInExplorer}>{lang('WalletViewInExplorer')}</MenuItem>
            )}
            <MenuItem icon="help" onClick={openHowItWorks}>{lang('WalletWhatIsWallet')}</MenuItem>
          </DropdownMenu>
        </ModalHeaderAction>
      )}
    </ModalHeader>
  );

  function renderScreen(isActive: boolean, isFrom: boolean, key: WalletScreen) {
    return (
      <WalletSlide
        isRoot={key === rootScreen}
        isActive={isActive}
        className={buildClassName(
          styles.slide,
          'custom-scroll',
          getIsAccent(key) && styles.slideAccent,
          SURFACE_SCREENS.has(key) && styles.slideSurface,
        )}
        contentClassName={styles.slideContent}
        onBack={handleBack}
        onScrolledChange={handleSlideScrolledChange}
      >
        {renderScreenContent(key, isActive)}
      </WalletSlide>
    );
  }

  function renderScreenContent(key: WalletScreen, isActive: boolean) {
    switch (key) {
      case WalletScreen.Receive:
        return (
          <WalletReceiveFlowScreen
            balances={balances}
            assetId={receiveAssetId}
            isOnAccent={isReceiveAccent}
            receiveTarget={walletReceiveTarget}
            transactions={transactions}
            isBuyPending={modal?.isBuyPending}
            onSelectAsset={handleReceiveAssetSelect}
            onBuyClick={canTopUp ? handleOpenBuy : undefined}
          />
        );
      case WalletScreen.Asset:
        return selectedBalance && (
          <WalletAssetScreen
            balance={selectedBalance}
            transactions={transactions}
            onSend={sendFlow.handleOpenSend}
            onReceive={handleOpenReceive}
            onIssueToken={handleOpenIssueToken}
            onTransactionClick={handleOpenTransaction}
          />
        );
      case WalletScreen.IssueToken:
        return selectedBalance && (
          <WalletIssueTokenScreen balance={selectedBalance} walletTransfer={walletTransfer} />
        );
      case WalletScreen.Currency:
        return <WalletCurrencyScreen onSelect={handleBack} />;
      case WalletScreen.Send:
        return (
          <WalletSendRecipientScreen
            isActive={isActive}
            draft={sendDraft}
            onDraftChange={sendFlow.setDraft}
            onContinue={sendFlow.handleRecipientContinue}
            onMoveToGifts={sendFlow.canMoveToGifts ? sendFlow.handleMoveToGiftsOpen : undefined}
          />
        );
      case WalletScreen.SendAmount:
        return (
          <WalletSendAmountScreen
            isActive={isActive}
            draft={sendDraft}
            collectible={sendFlow.collectible}
            onSubmit={sendFlow.handleSubmit}
            onDraftChange={sendFlow.setDraft}
            onAssetSelect={sendFlow.handleAssetSelect}
            onDeposit={handleOpenReceive}
          />
        );
      case WalletScreen.Stake:
      case WalletScreen.Unstake:
        return (
          <WalletStakingAmountScreen
            operation={key === WalletScreen.Stake ? 'stake' : 'unstake'}
            isActive={isActive}
            isInfoOpen={Boolean(stakingIntent)}
            draft={stakingFlow.draft}
            onDraftChange={stakingFlow.setDraft}
            onSubmit={stakingFlow.handleSubmit}
            onDeposit={handleOpenReceive}
            onOpenInfo={handleOpenStakingInfo}
          />
        );
      case WalletScreen.Staking:
        return <WalletStakingScreen onStake={stakingFlow.handleOpenStake} onUnstake={stakingFlow.handleOpenUnstake} />;
      case WalletScreen.StakingPending:
        return <WalletStakingPendingScreen isActive={isActive} onDone={handleBack} />;
      case WalletScreen.Transaction:
        return selectedTransaction ? (
          <WalletTransactionScreen
            transaction={selectedTransaction}
            isRoot={isTransactionRoot}
            onDecryptComment={handleDecryptComment}
            onSend={address ? sendFlow.handleSendTo : undefined}
            onOpenWallet={handleOpenWallet}
          />
        ) : (
          <div className={styles.loading}>
            <Spinner />
          </div>
        );
      case WalletScreen.Collectible:
        // The list can be refreshed from under the screen
        return selectedCollectible ? (
          <WalletCollectibleScreen
            collectible={selectedCollectible}
            isActive={isActive}
            cardEditorRef={cardEditorRef}
            onTransfer={sendFlow.handleOpenCollectibleTransfer}
            onDone={handleBack}
          />
        ) : (
          <div className={styles.loading}>
            <Spinner />
          </div>
        );
      case WalletScreen.Password: {
        const { flow } = credentials;
        const errorKey = flow?.error ? WALLET_ERROR_LANG_KEYS[flow.error] : undefined;

        return (
          <WalletPasswordScreen
            isActive={isActive}
            isLoading={flow?.status === 'pending'}
            error={errorKey ? lang(errorKey) : undefined}
            onSubmit={credentials.handlePasswordSubmit}
            onClearError={credentials.handlePasswordErrorClear}
          />
        );
      }
      case WalletScreen.Passcode: {
        const { flow } = credentials;
        const errorKey = flow?.status === 'error' && flow.error ? WALLET_ERROR_LANG_KEYS[flow.error] : undefined;

        return (
          <WalletPasswordScreen
            isActive={isActive}
            isPasscode
            isLoading={flow?.status === 'pending'}
            error={errorKey ? lang(errorKey) : undefined}
            onSubmit={credentials.handlePasscodeSubmit}
            onClearError={credentials.handlePasswordErrorClear}
          />
        );
      }
      case WalletScreen.PasscodeRequired:
        return <WalletPasscodeRequiredScreen onSetUp={handleOpenPasscodeSettings} />;
      case WalletScreen.ReleaseKey:
        return <WalletReleaseKeyScreen onRemove={handleReleaseKeyRemove} />;
      case WalletScreen.Settings:
        return (
          <WalletSettingsScreen
            onConnectedAppsClick={connectionFlows.handleOpenList}
            onCurrencyClick={handleOpenCurrency}
            onPasscodeClick={handleOpenPasscodeSettings}
            onHowItWorksClick={openHowItWorks}
            onShowPhrase={keysFlows.handleShowPhrase}
            onEnableBackup={keysFlows.handleEnableBackup}
            onDisableBackup={keysFlows.handleDisableBackup}
            onDeleteWallet={keysFlows.handleDeleteWallet}
            onImportSavedWallet={keysFlows.handleImportSavedWallet}
            onShowSavedPhrase={keysFlows.handleShowSavedPhrase}
            onRemoveSavedWallet={keysFlows.handleRemoveSavedWallet}
            onEnterOwnPhrase={keysFlows.handleImportOwnWallet}
          />
        );
      case WalletScreen.Connection:
        return (
          <WalletConnectionScreen
            flow={walletConnection}
            onUnlock={connectionFlows.handleUnlock}
            onConfirm={connectionFlows.handleConfirm}
            onDecline={connectionFlows.handleDecline}
          />
        );
      case WalletScreen.ConnectedApps:
        return (
          <WalletConnectedAppsScreen
            onOpen={connectionFlows.handleOpenApp}
            onOpenRequest={connectionFlows.handleOpenRequest}
            onDisconnect={connectionFlows.handleDisconnect}
            onLink={connectionFlows.handleLink}
            onIssue={connectionFlows.handleIssue}
          />
        );
      case WalletScreen.ConnectedApp:
        return shownConnection && (
          <WalletConnectedAppScreen
            connection={shownConnection}
            isBusy={walletConnection?.status === 'pending' || walletConnection?.status === 'done'}
            error={walletConnection?.error ? lang(WALLET_ERROR_LANG_KEYS[walletConnection.error]) : undefined}
            onDisconnect={connectionFlows.handleDisconnectApp}
          />
        );
      case WalletScreen.Intro:
        return <WalletIntroScreen onDone={handleIntroDone} />;
      case WalletScreen.EnterPhrase: {
        const isImport = Boolean(pendingReplace);
        const isOwnExpected = isOwnPhraseExpected;
        const phraseFlow = isImport ? walletReplace : walletBackup;
        const errorKey = phraseFlow?.status === 'error' && phraseFlow.error
          ? WALLET_ERROR_LANG_KEYS[phraseFlow.error]
          : undefined;

        return (
          <WalletEnterPhraseScreen
            title={isOwnExpected ? lang('WalletSecretPhraseTitle') : undefined}
            subtitle={enterPhraseSubtitle}
            initialWords={isImport ? pendingReplace?.words : undefined}
            isLoading={keysFlows.isPhraseValidating || phraseFlow?.status === 'pending'}
            error={keysFlows.phraseError ? lang(keysFlows.phraseError) : errorKey ? lang(errorKey) : undefined}
            onSubmit={keysFlows.handleEnterPhraseSubmit}
            onClearError={keysFlows.handleEnterPhraseErrorClear}
          />
        );
      }
      case WalletScreen.DisableBackup:
        return (
          <WalletDisableBackupScreen
            isLoading={walletBackup?.status === 'pending'}
            onConfirm={keysFlows.handleConfirmDisableBackup}
          />
        );
      case WalletScreen.DeleteWallet:
        return (
          <WalletDeleteScreen
            canSave={canExportPhrase}
            switchToAddress={pendingReplace?.savedAddress}
            onConfirm={keysFlows.handleDeleteConfirm}
          />
        );
      case WalletScreen.ReplaceWallet:
        return (
          <WalletReplaceScreen onCreate={keysFlows.handleReplaceCreate} onImport={keysFlows.handleReplaceImport} />
        );
      case WalletScreen.PhraseInfo:
        return (
          <WalletPhraseInfoScreen
            isLoading={walletMnemonic?.status === 'pending'}
            onShow={keysFlows.handlePhraseInfoShow}
          />
        );
      case WalletScreen.Phrase:
        return (
          <WalletPhraseScreen
            mnemonic={walletKeyRotation?.words ?? walletMnemonic?.words}
            onDone={keysFlows.handlePhraseDone}
          />
        );
      default:
        return (
          <WalletMainScreen
            activeTab={activeTab}
            scrollContainerClosest={`.${styles.slide}`}
            cardEditorRef={cardEditorRef}
            onProtect={keysFlows.handleEnableBackup}
            onProtectAccount={handleProtectAccount}
            onOpenSettings={handleOpenSettings}
            onOpenEarnings={handleOpenEarnings}
            onReceive={handleOpenReceive}
            onSend={sendFlow.handleOpenSend}
            onOpenStaking={handleOpenStaking}
            onOpenStakingPending={handleOpenStakingPending}
            onStakeRemaining={stakingFlow.handleOpenStakeAll}
            onSwitchTab={setActiveTab}
            onTransactionClick={handleOpenTransaction}
            onCollectibleClick={handleOpenCollectible}
            onAssetClick={handleOpenAsset}
          />
        );
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      header={header}
      width="slim"
      height="auto"
      dialogClassName={styles.dialog}
      noContentInlinePadding
      noScrollable
      ariaLabel={lang(screenTitleKey || 'WalletTitle')}
      onClose={handleClose}
      onCloseAnimationEnd={handleCloseAnimationEnd}
      onEsc={stack.length > 1 ? handleBack : undefined}
    >
      <Transition
        name={transitionName}
        activeKey={screen}
        direction={direction}
        className={buildClassName(styles.transition, isAutoHeight && styles.autoHeight)}
      >
        {renderScreen}
      </Transition>
      <WalletSendFlight
        canLaunch={screen === WalletScreen.SendAmount || screen === WalletScreen.Stake}
        onReadyChange={setIsSendFlightReady}
      />
      <WalletHowItWorksModal isOpen={isHowItWorksOpen} onClose={closeHowItWorks} />
      <WalletAddressQrModal
        isOpen={Boolean(walletConnection?.issued)}
        address={issuedLink?.uri || ''}
        title={issuedLink?.name || ''}
        note={lang('WalletConnectIssueNote')}
        onClose={clearWalletConnection}
      />
      {shownStaking && (
        <WalletStakingIntroModal
          isOpen={isOpen && Boolean(stakingIntent)}
          rate={shownStaking.apr}
          symbol={shownStaking.asset.symbol}
          roundDuration={shownStaking.roundDuration}
          isInfo={shownStakingIntent === 'info'}
          onStake={handleStakingIntroStake}
          onClose={handleStakingIntroClose}
        />
      )}
      <WalletMoveToGiftsDialog
        isOpen={sendFlow.isMoveToGiftsOpen}
        onConfirm={sendFlow.handleMoveToGiftsConfirm}
        onClose={sendFlow.handleMoveToGiftsClose}
      />
      <ConfirmDialog
        isOpen={isPhraseWhyOpen}
        text={lang('WalletSecretPhraseWhyText')}
        confirmLabel={lang('OK')}
        confirmHandler={closePhraseWhy}
        isOnlyConfirm
        onClose={closePhraseWhy}
      />
      <ConfirmDialog
        isOpen={keysFlows.isKeyRotationConfirmOpen}
        title={lang('WalletDisableBackupTitle')}
        text={lang('WalletDisableBackupRotateText')}
        confirmLabel={lang('WalletDisableBackupConfirm')}
        confirmIsDestructive
        isConfirmLoading={walletBackup?.status === 'pending'}
        confirmHandler={keysFlows.handleKeyRotationConfirm}
        onClose={keysFlows.closeKeyRotationConfirm}
      />
      {/* If the typed words open some other wallet, its address is shown so the user sees which phrase they typed */}
      <ConfirmDialog
        isOpen={Boolean(wrongPhrase)}
        title={lang('WalletWrongPhraseTitle')}
        text={lang('WalletWrongPhraseText')}
        confirmLabel={lang('OK')}
        confirmHandler={keysFlows.handleWrongPhraseClose}
        isOnlyConfirm
        onClose={keysFlows.handleWrongPhraseClose}
      >
        {wrongPhrase?.address && (
          <WalletAddressGroups address={wrongPhrase.address} className={styles.wrongPhraseAddress} />
        )}
      </ConfirmDialog>
    </Modal>
  );
};

function HeaderMenuButton({ isOpen, onTrigger }: { isOpen?: boolean; onTrigger: NoneToVoidFunction }) {
  const lang = useLang();

  return (
    <Button
      round
      color="translucent"
      size="tiny"
      className={buildClassName(styles.headerButton, isOpen && 'active')}
      ariaLabel={lang('AccDescrMoreOptions')}
      onClick={onTrigger}
    >
      <Icon name="more" />
    </Button>
  );
}

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => {
    const tabState = selectTabState(global);

    return {
      canExportPhrase: selectCanExportWalletPhrase(global),
      isKeyMissing: selectIsWalletKeyMissing(global),
      hasLocalSecret: global.wallet?.state?.hasLocalSecret,
      hasAppPasscode: global.passcode.hasPasscode,
      address: selectWalletAddress(global),
      balances: selectWalletBalances(global),
      canTopUp: selectCapability(global, 'wallet.topUp'),
      canMoveCollectibles: selectCapability(global, 'gifts'),
      transactions: selectWalletTransactions(global),
      collectibles: global.wallet?.collectibles,
      walletReceiveTarget: tabState.walletReceiveTarget,
      walletTransfer: tabState.walletTransfer,
      walletStaking: tabState.walletStaking,
      walletMnemonic: tabState.walletMnemonic,
      walletBackup: tabState.walletBackup,
      walletKeyRotation: tabState.walletKeyRotation,
      walletReplace: tabState.walletReplace,
      walletSavedRemoval: tabState.walletSavedRemoval,
      walletCommentDecryption: tabState.walletCommentDecryption,
      walletConnection: tabState.walletConnection,
      connections: global.wallet?.connections,
      decryptedComments: global.wallet?.decryptedComments,
      animationLevel: selectSharedSettings(global).animationLevel,
      isStakingAvailable: selectCapability(global, 'wallet.staking'),
      staking: selectWalletStaking(global),
    };
  },
)(WalletModal));
