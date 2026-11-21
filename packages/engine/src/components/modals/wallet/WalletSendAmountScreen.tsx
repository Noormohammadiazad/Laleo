import {
  memo, useEffect, useMemo, useRef, useState,
} from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { ApiUser, ApiWalletBalance, ApiWalletCollectible } from '../../../api/types';
import type { TabState } from '../../../global/types';
import type StandaloneDiamond from '../../../lib/diamond/standalone';
import type { WalletSendDraft, WalletTransferPayload } from './types';

import {
  buildWalletTransferFeeKey, getIsWalletTransferSubmitted, getMainUsername, getUserFullName, WALLET_ERROR_LANG_KEYS,
} from '../../../global/helpers';
import {
  selectCanAnimateInterface, selectCapability, selectTabState, selectWalletBalances, selectWalletCurrency,
} from '../../../global/selectors';
import areShallowEqual from '../../../util/areShallowEqual';
import { formatAssetDecimal, parseAssetDecimal } from '../../../util/assetAmount';
import buildClassName from '../../../util/buildClassName';
import { copyTextToClipboard } from '../../../util/clipboard';
import { formatAssetAmount, formatAssetInFiat } from '../../../util/localization/format';
import formatUsername from '../../common/helpers/formatUsername';
import { REFUSAL_VIBRATION } from './helpers/amountFrames';

import useCurrentOrPrev from '../../../hooks/useCurrentOrPrev';
import useDebouncedCallback from '../../../hooks/useDebouncedCallback';
import useEffectOnce from '../../../hooks/useEffectOnce';
import useFlag from '../../../hooks/useFlag';
import useFrozenProps from '../../../hooks/useFrozenProps';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';
import { useStateRef } from '../../../hooks/useStateRef';

import Button from '../../ui/Button';
import InputText from '../../ui/InputText';
import Link from '../../ui/Link';
import ExpandableAssetAmount from './ExpandableAssetAmount';
import WalletAmountField, { type AmountFieldControls } from './WalletAmountField';
import WalletCollectibleImage from './WalletCollectibleImage';
import WalletFeesInfoDialog from './WalletFeesInfoDialog';
import WalletRecipientChip from './WalletRecipientChip';
import WalletRecipientInfoDialog from './WalletRecipientInfoDialog';
import WalletRequestCard from './WalletRequestCard';
import WalletSendConfirmDialog from './WalletSendConfirmDialog';

import styles from './WalletSendAmountScreen.module.scss';

type OwnProps = {
  isActive: boolean;
  draft: WalletSendDraft;
  collectible?: ApiWalletCollectible;
  onSubmit: (payload: WalletTransferPayload) => void;
  onDraftChange: (draft: WalletSendDraft) => void;
  onAssetSelect: (assetId: string) => void;
  onDeposit: NoneToVoidFunction;
};

type StateProps = {
  balances?: ApiWalletBalance[];
  currency?: string;
  hasPrivateMemos?: boolean;
  usersById: Record<string, ApiUser>;
  resolvedAddresses?: Record<string, string | false>;
  walletTransfer?: TabState['walletTransfer'];
  walletTransferFee?: TabState['walletTransferFee'];
  canAnimate?: boolean;
  // `Modal` freezes its content while it closes, so the screen learns about the closing from here
  isModalOpen: boolean;
};

const FEE_DEBOUNCE_MS = 400;
const RECIPIENT_RESOLVE_TIMEOUT = 2000;

const WalletSendAmountScreen = (props: OwnProps & StateProps) => {
  const {
    loadWalletUserAddresses, loadWalletTransferFee, showNotification, closeWalletModal, openChat,
  } = getActions();

  const { isActive, isModalOpen } = props;

  // A screen leaving with its slide or the modal keeps its last values, so nothing changes under the animation
  const formProps = useFrozenProps(props, !isActive || !isModalOpen);
  const {
    currency, hasPrivateMemos, usersById, resolvedAddresses, walletTransfer, walletTransferFee, canAnimate,
    draft, collectible,
    onSubmit, onDraftChange, onAssetSelect, onDeposit,
  } = formProps;

  const isSubmitted = getIsWalletTransferSubmitted(walletTransfer);
  // A submitted transfer lowers the balance at once, and its amount would then show as more than the balance. So the
  // balance stays as it was before the transfer.
  const { balances } = useFrozenProps(formProps, isSubmitted);

  const lang = useLang();

  const diamondRef = useRef<StandaloneDiamond>();
  const amountControlsRef = useRef<AmountFieldControls>();
  const submitTimeoutRef = useRef<number>();
  const [isFeesInfoOpen, openFeesInfo, closeFeesInfo] = useFlag();
  const [isRecipientInfoOpen, openRecipientInfo, closeRecipientInfo] = useFlag();
  const [isConfirmOpen, openConfirm, closeConfirm] = useFlag();
  const [isCommentFocused, setIsCommentFocused] = useState(false);
  const isActiveRef = useStateRef(isActive);

  const {
    amount, comment, isCommentPublic, isMaxAmount, collectibleAddress,
  } = draft;
  // The form opens only with something to pay
  const request = draft.request!;
  const { asset, rail, target } = request;
  const isClaim = rail === 'token';
  const isFixedAmount = rail !== 'address' && request.amount !== undefined;

  const assetBalance = balances?.find((item) => item.asset.id === asset.id);
  const balance = assetBalance?.available;
  const fiatRate = assetBalance?.fiatRate;

  const updateDraft = useLastCallback((update: Partial<WalletSendDraft>) => {
    onDraftChange({ ...draft, ...update });
  });

  // A collectible moves as a whole, and the backend takes the fee on its own
  const amountValue = collectibleAddress ? 0n : parseAssetDecimal(amount, asset.decimals) ?? 0n;
  const hasAmount = Boolean(collectibleAddress) || amountValue > 0n;

  // Naming the person lets the backend show each side of the transfer to the other, even without a chat
  const resolvedUserId = rail === 'address' ? resolvedAddresses?.[target] : undefined;
  const recipientUserId = draft.recipientUserId || request.payee?.peerId || resolvedUserId || undefined;
  const isRecipientResolved = Boolean(recipientUserId) || rail !== 'address' || resolvedUserId !== undefined;

  // The transfer waits until the chip shows the owner of the address. When the server does not answer in time, the chip
  // appears without a name.
  const [timedOutRecipient, setTimedOutRecipient] = useState<string>();
  const isRecipientReady = isRecipientResolved || timedOutRecipient === target;
  // The chip draws its assembly over the name and the address, and reports when they can be read
  const [isChipReadable, setIsChipReadable] = useState(false);
  const isRecipientReadable = rail !== 'address' || isChipReadable;

  useEffect(() => {
    if (isRecipientReady) return undefined;

    const timeout = window.setTimeout(() => setTimedOutRecipient(target), RECIPIENT_RESOLVE_TIMEOUT);

    return () => window.clearTimeout(timeout);
  }, [isRecipientReady, target]);

  const recipientUser = recipientUserId ? usersById[recipientUserId] : undefined;
  const recipientUsername = recipientUser && getMainUsername(recipientUser);

  useEffect(() => {
    if (rail === 'address' && !recipientUserId) loadWalletUserAddresses({ addresses: [target] });
  }, [rail, target, recipientUserId]);

  // An invoice carries its own note
  const canComment = rail === 'address';
  const trimmedComment = canComment ? comment.trim() : '';
  const canEncryptComment = Boolean(hasPrivateMemos && canComment && !collectibleAddress);
  const shouldEncryptComment = Boolean(trimmedComment) && canEncryptComment && !isCommentPublic;

  // The quote is debounced, so it is only used while it matches what is typed now. A token is claimed without one.
  const feePayload = useMemo(() => ({
    request, amount: amountValue, collectibleAddress,
  }), [request, amountValue, collectibleAddress]);
  const canLoadFee = !isClaim && hasAmount;
  const currentFee = walletTransferFee?.key === buildWalletTransferFeeKey(request, amountValue, collectibleAddress)
    && !walletTransferFee.isLoading ? walletTransferFee : undefined;
  const { quote, collectibleFee, error: feeError } = currentFee || {};

  const isBelowMin = Boolean(request.minAmount && amountValue > 0n && amountValue < request.minAmount);
  const isAboveMax = Boolean(request.maxAmount && amountValue > request.maxAmount);
  const collectibleFeeBalance = collectibleFee && balances?.find((item) => item.asset.id === collectibleFee.asset.id);
  const isInsufficient = collectibleFee ? collectibleFee.value > (collectibleFeeBalance?.available ?? 0n)
    : !isClaim && !collectibleAddress && amountValue > 0n && (quote?.total ?? amountValue) > (balance ?? 0n);

  const canSubmit = isRecipientReadable
    && hasAmount
    && !isBelowMin
    && !isAboveMax
    && !isInsufficient
    && !feeError;

  // Confirmed before the estimate, the transfer would go out with neither the fee nor the payer shown, so a press
  // waits for the estimate
  const [isSubmitPending, markSubmitPending, unmarkSubmitPending] = useFlag();
  const pendingDraftRef = useRef<WalletSendDraft>();
  const pendingShouldConfirmRef = useRef<boolean>();

  // A payment to a target nobody known holds is confirmed first, and one to a person is sent at once
  const shouldConfirm = !isClaim && !collectibleAddress && !recipientUserId;
  const canSend = isActive && isModalOpen && canSubmit && !isSubmitted && Boolean(currentFee);

  useEffect(() => {
    if (!canSend) closeConfirm();
  }, [canSend, closeConfirm]);

  // Until the next estimate comes, the status keeps the last one rather than blinking at every key
  const lastFee = useCurrentOrPrev(currentFee, true);
  const shownFee = canLoadFee ? lastFee : undefined;
  const shownFeeAmount = collectibleAddress ? shownFee?.collectibleFee
    : shownFee?.quote?.fee !== undefined ? { asset, value: shownFee.quote.fee } : undefined;
  const sponsorship = shownFee?.quote?.sponsorship;
  const canShowFeesInfo = Boolean(sponsorship);

  // The dialog goes away with the fee, and the flag must not keep the keys off or bring it back later
  useEffect(() => {
    if (!canShowFeesInfo) closeFeesInfo();
  }, [canShowFeesInfo, closeFeesInfo]);

  const debouncedLoadFee = useDebouncedCallback(loadWalletTransferFee, [loadWalletTransferFee], FEE_DEBOUNCE_MS, true);

  // The screen stays mounted after Back, which clears the estimate, so a return asks again
  useEffect(() => {
    if (!isActive || !canLoadFee) return;

    debouncedLoadFee(feePayload);
  }, [isActive, canLoadFee, feePayload, debouncedLoadFee]);

  // The whole balance is spent, so the fee comes out of the amount
  useEffect(() => {
    if (!isMaxAmount || !quote?.fee || balance === undefined || quote.total <= balance) return;

    const spendable = balance > quote.fee ? balance - quote.fee : 0n;
    updateDraft({ amount: formatAssetDecimal(spendable, asset.decimals) });
  }, [isMaxAmount, quote, balance, asset.decimals, updateDraft]);

  const handleSubmit = useLastCallback(() => {
    window.clearTimeout(submitTimeoutRef.current);
    // The screen stays mounted after it is left, and a submit delayed by the currency swap must not fire there
    if (!isActiveRef.current || !isModalOpen) return;

    if (!canSubmit || isSubmitted) {
      navigator.vibrate?.(REFUSAL_VIBRATION);
      amountControlsRef.current?.shake();
      return;
    }

    if (!currentFee && !isClaim) {
      pendingDraftRef.current = draft;
      pendingShouldConfirmRef.current = shouldConfirm;
      markSubmitPending();
      return;
    }

    // A transfer always goes in the asset, so an amount in fiat rolls back to it first
    const swap = amountControlsRef.current?.showAsset();
    if (swap) {
      const swappedDraft = { ...draft, amount: swap.amount };
      submitTimeoutRef.current = window.setTimeout(() => submitAfterSwap(swappedDraft), swap.delay);
      return;
    }

    if (shouldConfirm) {
      openConfirm();
      return;
    }

    submitTransfer();
  });

  const handleConfirm = useLastCallback(() => {
    if (!isConfirmOpen) return;

    closeConfirm();
    submitTransfer();
  });

  const submitTransfer = useLastCallback(() => {
    onSubmit({
      ...feePayload,
      comment: trimmedComment || undefined,
      shouldEncryptComment,
      isAnimated: Boolean(diamondRef.current) && canAnimate,
    });
  });

  // Any edit during the currency swap cancels the press, so the transfer goes out exactly as the user last saw it
  const submitAfterSwap = useLastCallback((swappedDraft: WalletSendDraft) => {
    if (areShallowEqual(draft, swappedDraft)) handleSubmit();
  });

  useEffectOnce(() => () => window.clearTimeout(submitTimeoutRef.current));

  // An edit or a found owner of the address while the press waits drops it, so the transfer goes out only as the user
  // last saw it
  useEffect(() => {
    if (!isSubmitPending) return;

    if (draft !== pendingDraftRef.current || shouldConfirm !== pendingShouldConfirmRef.current) {
      unmarkSubmitPending();
      return;
    }

    if (!currentFee) return;

    unmarkSubmitPending();
    handleSubmit();
  }, [isSubmitPending, draft, shouldConfirm, currentFee, unmarkSubmitPending]);

  const handleAmountChange = useLastCallback((nextAmount: string) => {
    updateDraft({ amount: nextAmount, isMaxAmount: undefined });
  });

  // The lock button shares the field, and keys typed while it has focus go to the amount
  const handleCommentFieldFocus = useLastCallback((e: React.FocusEvent<HTMLDivElement>) => {
    setIsCommentFocused(e.target instanceof HTMLInputElement);
  });

  const handleCommentFieldBlur = useLastCallback(() => {
    setIsCommentFocused(false);
  });

  const handleCopyAddress = useLastCallback(() => {
    copyTextToClipboard(target);
    showNotification({ message: { key: 'WalletTargetCopied' } });
  });

  const handleOpenRecipientChat = useLastCallback(() => {
    closeWalletModal();
    openChat({ id: recipientUserId! });
  });

  const handleRecipientInfoCopy = useLastCallback(() => {
    closeRecipientInfo();
    handleCopyAddress();
  });

  const handleRecipientInfoOpenChat = useLastCallback(() => {
    closeRecipientInfo();
    handleOpenRecipientChat();
  });

  const handleCommentChange = useLastCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    updateDraft({ comment: e.currentTarget.value });
  });

  const handleCommentKeyDown = useLastCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.isComposing && !e.repeat) handleSubmit();
  });

  const handleCommentLockClick = useLastCallback(() => {
    updateDraft({ isCommentPublic: !isCommentPublic });
  });

  const fiatFee = shownFeeAmount && shownFeeAmount.asset.id === asset.id
    ? formatAssetInFiat(lang, shownFeeAmount.value, asset, fiatRate, currency, { isPrecise: true }) : undefined;

  const isLaunching = isSubmitted && canAnimate && Boolean(diamondRef.current);
  const amountText = formatAssetAmount(lang, amountValue, asset);
  const submitText = collectibleAddress ? lang('WalletSendCollectibleTitle')
    : isClaim ? lang('WalletClaimButton', { amount: amountText })
      : !hasAmount ? lang('WalletSendTitle')
        : lang(rail === 'invoice' ? 'WalletPayButton' : 'WalletSendAmountButton', { amount: amountText });
  const payableAssets = recipientUserId && draft.recipientUserId && !collectibleAddress && balances
    && balances.length > 1 ? balances : undefined;
  const recipientName = recipientUser && getUserFullName(lang, recipientUser);
  const recipientInfoTitle = recipientName
    ? lang('WalletSendRecipientWallet', { name: recipientUser.firstName || recipientName })
    : lang('WalletSendUnlinkedWallet');

  function renderStatus() {
    if (isBelowMin || isAboveMax) {
      return lang(isBelowMin ? 'WalletSendMinAmount' : 'WalletSendMaxAmount', {
        amount: (
          <ExpandableAssetAmount
            value={isBelowMin ? request.minAmount! : request.maxAmount!}
            asset={asset}
            withSymbol
          />
        ),
      }, { withNodes: true });
    }

    if (isInsufficient || shownFee?.error === 'INSUFFICIENT_FUNDS') {
      return (
        <>
          {lang('WalletSendInsufficientFunds')}
          {' '}
          <Link isPrimary onClick={onDeposit}>{lang('WalletDepositFunds')}</Link>
        </>
      );
    }

    if (shownFee?.error) {
      return lang(shownFee.error === 'FAILED' ? 'WalletSendFeeUnavailable' : WALLET_ERROR_LANG_KEYS[shownFee.error]);
    }

    if (sponsorship) {
      return (
        <>
          {lang('WalletTransactionFeeFree')}
          <Button
            round
            size="tiny"
            color="translucent-primary"
            className={styles.feeInfoButton}
            iconName="help"
            ariaLabel={lang('WalletNetworkFeesTitle')}
            onClick={openFeesInfo}
          />
        </>
      );
    }

    return shownFeeAmount && lang('WalletSendNetworkFee', {
      amount: <ExpandableAssetAmount value={shownFeeAmount.value} asset={shownFeeAmount.asset} withSymbol />,
    }, { withNodes: true });
  }

  return (
    <div className={buildClassName(styles.root, isLaunching && styles.launching)}>
      {rail === 'address' ? (
        <WalletRecipientChip
          address={target}
          user={recipientUser}
          payeeName={request.payee?.name}
          infoLabel={recipientInfoTitle}
          isReady={isRecipientReady}
          isActive={isActive}
          noAnimation={!canAnimate}
          onCopyAddress={handleCopyAddress}
          onOpenChat={isSubmitted ? undefined : handleOpenRecipientChat}
          onOpenInfo={isSubmitted ? undefined : openRecipientInfo}
          onReadableChange={setIsChipReadable}
        />
      ) : (
        <WalletRequestCard request={request} />
      )}
      {payableAssets && (
        <div className={styles.assets} role="group" aria-label={lang('WalletPayUserIn')} inert={isSubmitted}>
          {payableAssets.map((item) => (
            <Button
              key={item.asset.id}
              pill
              fluid
              size="tiny"
              color={item.asset.id === asset.id ? 'primary' : 'adaptive'}
              onClick={() => onAssetSelect(item.asset.id)}
            >
              {item.asset.name || item.asset.symbol}
            </Button>
          ))}
        </div>
      )}
      {collectible ? (
        <div className={styles.collectible}>
          <WalletCollectibleImage collectible={collectible} className={styles.collectibleImage} />
          <div className={styles.collectibleName} dir="auto">{collectible.name ?? lang('WalletCollectibleTitle')}</div>
        </div>
      ) : (
        <WalletAmountField
          key={asset.id}
          amount={amount}
          asset={asset}
          currency={currency}
          fiatRate={fiatRate}
          isActive={isActive}
          isFixed={isFixedAmount}
          isSubmitted={isSubmitted}
          isLaunching={isLaunching}
          noKeyCapture={!isModalOpen || isFeesInfoOpen || isRecipientInfoOpen || isConfirmOpen}
          noCaret={isFeesInfoOpen || isRecipientInfoOpen || isConfirmOpen || isCommentFocused}
          noAnimation={!canAnimate}
          diamondRef={diamondRef}
          controlsRef={amountControlsRef}
          onAmountChange={handleAmountChange}
          onSubmit={handleSubmit}
        />
      )}
      <div className={styles.status}>{renderStatus()}</div>
      {canComment && (
        <div className={styles.commentBlock} inert={isSubmitted}>
          <div className={styles.commentField} onFocus={handleCommentFieldFocus} onBlur={handleCommentFieldBlur}>
            <InputText
              className={buildClassName(canEncryptComment && styles.commentInput)}
              label={lang('WalletSendComment')}
              value={comment}
              noMargin
              onChange={handleCommentChange}
              onKeyDown={handleCommentKeyDown}
            />
            {canEncryptComment && (
              <Button
                round
                size="smaller"
                color="translucent"
                className={buildClassName(styles.commentLock, !isCommentPublic && styles.commentLockClosed)}
                iconName={isCommentPublic ? 'unlock' : 'lock'}
                ariaLabel={lang(isCommentPublic ? 'WalletPublicCommentInfo' : 'WalletPrivateCommentInfo')}
                onClick={handleCommentLockClick}
              />
            )}
          </div>
          {Boolean(trimmedComment) && canEncryptComment && (
            <div className={styles.commentHint}>
              {lang(shouldEncryptComment ? 'WalletPrivateCommentInfo' : 'WalletPublicCommentInfo')}
            </div>
          )}
        </div>
      )}
      <div className={styles.footer}>
        <Button
          pill
          disabled={!canSubmit || isSubmitted}
          isLoading={isSubmitted || isSubmitPending}
          onClick={handleSubmit}
        >
          {submitText}
        </Button>
      </div>
      <WalletSendConfirmDialog
        isOpen={isConfirmOpen}
        request={request}
        amount={amountValue}
        fee={quote?.fee}
        isGasless={Boolean(sponsorship)}
        comment={trimmedComment || undefined}
        isCommentEncrypted={shouldEncryptComment}
        submitText={submitText}
        onConfirm={canSend ? handleConfirm : undefined}
        onClose={closeConfirm}
      />
      <WalletRecipientInfoDialog
        isOpen={isRecipientInfoOpen}
        address={target}
        recipientName={recipientUser && (recipientUsername ? formatUsername(recipientUsername) : recipientName)}
        title={recipientInfoTitle}
        onOpenChat={handleRecipientInfoOpenChat}
        onCopyAddress={handleRecipientInfoCopy}
        onClose={closeRecipientInfo}
      />
      {canShowFeesInfo && (
        <WalletFeesInfoDialog
          isOpen={isFeesInfoOpen}
          fiatFee={fiatFee}
          freeTransfersPerDay={sponsorship.perDay}
          onClose={closeFeesInfo}
        />
      )}
    </div>
  );
};

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => {
    const tabState = selectTabState(global);

    return {
      balances: selectWalletBalances(global),
      currency: selectWalletCurrency(global),
      hasPrivateMemos: selectCapability(global, 'wallet.privateMemos'),
      usersById: global.users.byId,
      resolvedAddresses: global.wallet?.resolvedAddresses,
      walletTransfer: tabState.walletTransfer,
      walletTransferFee: tabState.walletTransferFee,
      canAnimate: selectCanAnimateInterface(global),
      isModalOpen: Boolean(tabState.walletModal),
    };
  },
)(WalletSendAmountScreen));
