import {
  useEffect, useMemo, useRef, useState,
} from '../../../lib/teact/teact';
import { getActions, getGlobal, getPromiseActions } from '../../../global';

import type { ApiPaymentRequest, ApiWalletCollectible, ApiWalletTransaction } from '../../../api/types';
import type { TabState } from '../../../global/types';
import type { RegularLangKey } from '../../../types/language';
import type { WalletSendDraft, WalletTransferPayload } from './types';
import type useWalletCredentials from './useWalletCredentials';
import type useWalletNavigation from './useWalletNavigation';
import { EMPTY_SEND_DRAFT, WalletScreen } from './types';

import { getIsWalletTransferSubmitted } from '../../../global/helpers/wallet';
import { selectTabState, selectWalletBalance } from '../../../global/selectors';
import { formatAssetDecimal } from '../../../util/assetAmount';
import { findUserRequest, loadUserRequest } from './helpers/loadUserRequest';
import { startSendFlight } from './helpers/sendFlight';

import useFlag from '../../../hooks/useFlag';
import useLastCallback from '../../../hooks/useLastCallback';
import { useStateRef } from '../../../hooks/useStateRef';
import useSyncEffect from '../../../hooks/useSyncEffect';

type Options = {
  modal: TabState['walletModal'];
  navigation: ReturnType<typeof useWalletNavigation>;
  credentials: ReturnType<typeof useWalletCredentials>;
  isKeyMissing?: boolean;
  address?: string;
  collectibles?: ApiWalletCollectible[];
  walletTransfer?: TabState['walletTransfer'];
  isFlightReady?: boolean;
  canMoveCollectibles?: boolean;
  onKeyMissing: NoneToVoidFunction;
  // An issued token opens as its transaction, which shows the token to hand over
  onTokenIssued: (transactionId: string) => void;
  onFlightStart: NoneToVoidFunction;
};

const SEND_SCREENS = new Set([WalletScreen.Send, WalletScreen.SendAmount]);
const USER_LINK_PREFIX = 'user:';
// As `closeAfterTransferRegistration` of the iOS app
const LAUNCH_SPIN_DURATION = 180;

export default function useWalletSendFlow({
  modal, navigation, credentials, isKeyMissing, address, collectibles, walletTransfer, isFlightReady,
  canMoveCollectibles, onKeyMissing, onTokenIssued, onFlightStart,
}: Options) {
  const {
    sendWalletTransfer, clearWalletTransfer, clearWalletTransferFee, closeWalletModal, showNotification,
    loadWalletGiftDeposit, clearWalletGiftDeposit,
  } = getActions();

  const {
    screen, stack, push, reset: resetNavigation,
  } = navigation;
  const { drop: dropCredentials } = credentials;
  const isSendScreen = SEND_SCREENS.has(screen);

  // Only the main screen shows the history, and the flying diamond lands in its new row. If the diamond cannot be
  // drawn, the flight would be invisible, so a notification reports the transfer instead.
  const canFlightLand = stack[0] === WalletScreen.Main && isFlightReady;

  // The send screen unmounts when another slides over it, so its draft lives here
  const [draft, setDraft] = useState(EMPTY_SEND_DRAFT);
  const draftRef = useStateRef(draft);
  const [isMoveToGiftsOpen, openMoveToGifts, closeMoveToGifts] = useFlag();

  // A link fills the form once, so a wallet swapped in from another tab does not become the sender
  const appliedLinkRef = useRef<string>();
  // Whether the queued transfer closes the wallet: only the form a chat opened does, until the user leaves it for the
  // main screen, as in the iOS app
  const shouldCloseAfterSendRef = useRef(false);
  const launchedAtRef = useRef<number>();
  const isOpenRef = useStateRef(Boolean(modal));
  const stackRef = useStateRef(stack);

  // Keyed on the values, so a new `modal` object with the same ones does not run the effect again
  const initialRecipient = modal?.recipientUserId ? `${USER_LINK_PREFIX}${modal.recipientUserId}`
    : modal?.initialRecipient;
  const initialAmount = modal?.initialAmount;
  const initialComment = modal?.initialComment;
  const isInitialCommentEncrypted = modal?.isInitialCommentEncrypted;
  const shouldCloseAfterSend = modal?.shouldCloseAfterSend;
  // The key release and a transfer opened from a chat take the screen instead of the form
  const hasOtherStart = Boolean(modal?.shouldReleaseKey || modal?.initialTransactionId);

  useEffect(() => {
    if (hasOtherStart) return;

    if (initialRecipient === undefined) {
      appliedLinkRef.current = undefined;
      shouldCloseAfterSendRef.current = false;
      return;
    }

    if (!address) return;

    // Storage can report a missing phrase after the form opened; the phrase screen must not cover the filled form then
    const linkKey = `${initialRecipient}:${initialAmount}:${initialComment}:${isInitialCommentEncrypted}`;
    if (appliedLinkRef.current === linkKey) return;

    if (isKeyMissing) {
      onKeyMissing();
      return;
    }

    appliedLinkRef.current = linkKey;
    void openLinkedForm(initialRecipient);
  }, [
    initialRecipient, initialAmount, initialComment, isInitialCommentEncrypted, shouldCloseAfterSend, hasOtherStart,
    address, isKeyMissing, push, onKeyMissing,
  ]);

  // The form opens on the amount once the backend has read the recipient, and on the recipient when it cannot be read
  const openLinkedForm = useLastCallback(async (recipient: string) => {
    const userId = recipient.startsWith(USER_LINK_PREFIX) ? recipient.slice(USER_LINK_PREFIX.length) : undefined;
    const startStack = stack;
    const request = await (userId ? findUserRequest(userId) : parseRecipient(recipient));
    if (!isOpenRef.current || stackRef.current !== startStack) return;

    if (userId && !request) {
      if (request === false) showNotification({ message: { key: 'WalletUserCannotBePaid' } });
      if (modal?.shouldCloseOnBack) closeWalletModal();
      return;
    }

    clearWalletTransfer();
    shouldCloseAfterSendRef.current = Boolean(shouldCloseAfterSend);
    // A comment from a link stays readable to its issuer, e.g. an exchange matching a deposit
    const linkedDraft = {
      ...EMPTY_SEND_DRAFT,
      recipientQuery: userId ? '' : recipient,
      recipientUserId: userId,
      comment: initialComment ?? '',
      isCommentPublic: initialComment !== undefined && !isInitialCommentEncrypted,
    };
    setDraft(request ? applyRequest(linkedDraft, request, initialAmount) : linkedDraft);
    // The screen opens along with the wallet, and a slide would show the main screen first
    push(request ? WalletScreen.SendAmount : WalletScreen.Send, true);
  });

  useSyncEffect(() => {
    if (screen === WalletScreen.Main) shouldCloseAfterSendRef.current = false;
  }, [screen]);

  // Closes the dialog once the send screen is left: a credentials screen covers it, or a queued transfer returns to
  // the main screen
  useEffect(() => {
    if (screen !== WalletScreen.Send) closeMoveToGifts();
  }, [screen, closeMoveToGifts]);

  // A transfer started from a chat closes the wallet, leaving the chat where the message appears
  useEffect(() => {
    if (walletTransfer?.status !== 'done') return undefined;

    const { transaction } = walletTransfer;
    // The transfer can be accepted at once, so the diamond spins up for a moment before it leaves
    const launchedAt = launchedAtRef.current;
    const wait = launchedAt === undefined ? 0 : Math.max(0, launchedAt + LAUNCH_SPIN_DURATION - performance.now());

    const timeout = window.setTimeout(() => {
      clearWalletTransfer();
      setDraft(EMPTY_SEND_DRAFT);
      dropCredentials();

      // The wallet may have been closed while the diamond spun up
      if (!isOpenRef.current) return;

      if (transaction?.token && !transaction.isIncoming) {
        resetNavigation();
        onTokenIssued(transaction.id);
        return;
      }

      // The row of a transfer that is still on its way takes the flying diamond, and any other outcome is told in words.
      // A move to the gifts has its own notification.
      const hasPendingRow = Boolean(transaction?.isPending && !transaction.collectible);
      const isFlying = !shouldCloseAfterSendRef.current && hasPendingRow && canFlightLand && startSendFlight();
      if (isFlying) {
        onFlightStart();
      } else if (!shouldCloseAfterSendRef.current && transaction?.peer.type !== 'gifts') {
        showNotification({ message: { key: getResultLangKey(transaction) } });
      }

      if (shouldCloseAfterSendRef.current) {
        closeWalletModal();
      } else {
        resetNavigation();
      }
    }, wait);

    return () => window.clearTimeout(timeout);
  }, [walletTransfer, canFlightLand, dropCredentials, resetNavigation, onFlightStart, onTokenIssued, isOpenRef]);

  const handleBack = useLastCallback(() => {
    if (!isSendScreen) return;

    clearWalletTransferFee();
    clearWalletGiftDeposit();

    // Back to the recipient screen keeps the draft, so the field and the list stay as the user left them
    if (stack[stack.length - 2] !== WalletScreen.Send) setDraft(EMPTY_SEND_DRAFT);
  });

  const reset = useLastCallback(() => {
    setDraft(EMPTY_SEND_DRAFT);
    clearWalletTransferFee();
    clearWalletGiftDeposit();
  });

  const handleOpenSend = useLastCallback(() => {
    if (isKeyMissing) {
      onKeyMissing();
      return;
    }

    clearWalletTransfer();
    setDraft(EMPTY_SEND_DRAFT);
    push(WalletScreen.Send);
  });

  // `recipient` is the address in a record. The user may have replaced the wallet since, so a named user is asked again.
  const handleSendTo = useLastCallback(async (assetId: string, recipient?: string, userId?: string) => {
    if (isKeyMissing) {
      onKeyMissing();
      return;
    }

    const startStack = stack;
    const request = await (userId ? loadUserRequest(userId, assetId) : parseRecipient(recipient!));

    // A late answer is dropped once the user has closed the wallet or left the screen
    if (!isOpenRef.current || stackRef.current !== startStack) return;

    if (request === false) {
      showNotification({ message: { key: userId ? 'WalletUserCannotBePaid' : 'WalletErrorInvalidTarget' } });
    }
    if (!request) return;

    clearWalletTransfer();
    setDraft(applyRequest({ ...EMPTY_SEND_DRAFT, recipientUserId: userId }, request));
    push(WalletScreen.SendAmount);
  });

  const handleOpenCollectibleTransfer = useLastCallback((collectible: ApiWalletCollectible) => {
    if (isKeyMissing) {
      onKeyMissing();
      return;
    }

    clearWalletTransfer();
    setDraft({ ...EMPTY_SEND_DRAFT, collectibleAddress: collectible.address });
    push(WalletScreen.Send);
  });

  const handleRecipientContinue = useLastCallback(() => {
    push(WalletScreen.SendAmount);
  });

  // Pays the chosen user in another asset of the wallet
  const handleAssetSelect = useLastCallback(async (assetId: string) => {
    const { recipientUserId } = draft;
    const request = await loadUserRequest(recipientUserId!, assetId);
    // The comment may have been edited while the backend answered
    const currentDraft = draftRef.current;
    if (!isOpenRef.current || currentDraft.recipientUserId !== recipientUserId) return;

    if (request === false) {
      const { symbol } = selectWalletBalance(getGlobal(), assetId)!.asset;
      showNotification({ message: { key: 'WalletUserCannotBePaidIn', variables: { symbol } } });
    }
    if (request) setDraft({ ...currentDraft, request, amount: '', isMaxAmount: undefined });
  });

  // The fee comes out of the balance as well; the amount screen follows it when the quote for the whole balance comes
  const handleSendMax = useLastCallback(() => {
    const { asset } = draft.request!;
    const available = selectWalletBalance(getGlobal(), asset.id)?.available ?? 0n;

    setDraft({ ...draft, amount: formatAssetDecimal(available, asset.decimals), isMaxAmount: true });
  });

  const handleSubmit = useLastCallback((payload: WalletTransferPayload) => {
    // The submitted status stops the action from sending twice. A second press before the re-render would clear it, so
    // the press is ignored while the status is set.
    if (getIsWalletTransferSubmitted(selectTabState(getGlobal()).walletTransfer)) return;

    clearWalletTransfer();

    // The passcode and password screens cover the amount screen, so its diamond has nothing to fly from, and a wallet
    // that closes after the transfer has no history for it to land in
    credentials.ask({
      intent: 'send',
      isSigning: true,
      run: (entered) => {
        const isAnimated = payload.isAnimated && canFlightLand && !entered.passcode && !entered.password
          && !shouldCloseAfterSendRef.current;
        launchedAtRef.current = isAnimated ? performance.now() : undefined;

        const { isAnimated: _, ...transfer } = payload;
        sendWalletTransfer({ ...transfer, ...entered });
      },
    });
  });

  const collectible = useMemo(
    () => collectibles?.find(({ address: itemAddress }) => itemAddress === draft.collectibleAddress),
    [collectibles, draft.collectibleAddress],
  );
  const canMoveToGifts = canMoveCollectibles && collectible?.type === 'gift' && Boolean(collectible.gift);

  const handleMoveToGiftsOpen = useLastCallback(() => {
    loadWalletGiftDeposit({ collectibleAddress: draft.collectibleAddress! });
    openMoveToGifts();
  });

  const handleMoveToGiftsClose = useLastCallback(() => {
    if (walletTransfer?.status === 'pending') return;

    closeMoveToGifts();
  });

  const handleMoveToGiftsConfirm = useLastCallback(() => {
    handleSubmit({ amount: 0n, collectibleAddress: draft.collectibleAddress });
  });

  return {
    draft,
    setDraft,
    collectible,
    isSendScreen,
    canMoveToGifts,
    isMoveToGiftsOpen,
    handleBack,
    reset,
    handleOpenSend,
    handleSendTo,
    handleOpenCollectibleTransfer,
    handleRecipientContinue,
    handleAssetSelect,
    handleSendMax,
    handleSubmit,
    handleMoveToGiftsOpen,
    handleMoveToGiftsClose,
    handleMoveToGiftsConfirm,
  };
}

// An address link can suggest an amount and a comment, which stay editable. An invoice and a token fix the amount.
export function applyRequest(draft: WalletSendDraft, request: ApiPaymentRequest, amount = request.amount) {
  const isSuggested = request.rail === 'address';

  return {
    ...draft,
    request,
    amount: amount === undefined ? draft.amount : formatAssetDecimal(amount, request.asset.decimals),
    comment: isSuggested && request.memo ? request.memo : draft.comment,
    isCommentPublic: isSuggested && request.memo ? true : draft.isCommentPublic,
  } satisfies WalletSendDraft;
}

async function parseRecipient(input: string) {
  await getPromiseActions().parseWalletInput({ input });

  const parsed = selectTabState(getGlobal()).walletParsedInput;

  return parsed?.input === input.trim() ? parsed.request : undefined;
}

function getResultLangKey(transaction?: ApiWalletTransaction): RegularLangKey {
  if (transaction?.collectible) return 'WalletSendCollectibleSuccess';
  if (transaction?.isIncoming) return 'WalletClaimed';

  return transaction?.isPending ? 'WalletSentPending' : 'WalletSent';
}
