import type { TeactNode } from '../../../lib/teact/teact';
import { memo, useEffect, useMemo, useRef } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { ApiWalletStakingInfo, ApiWalletStakingOperation, ApiWalletTransaction } from '../../../api/types';
import type { TabState } from '../../../global/types';
import type StandaloneDiamond from '../../../lib/diamond/standalone';
import type { WalletStakingDraft, WalletStakingPayload } from './types';

import { getIsWalletTransferSubmitted, WALLET_ERROR_LANG_KEYS } from '../../../global/helpers';
import {
  selectCanAnimateInterface, selectTabState, selectWalletBalance, selectWalletCurrency, selectWalletStaking,
  selectWalletTransactions,
} from '../../../global/selectors';
import areShallowEqual from '../../../util/areShallowEqual';
import { formatAssetDecimal, parseAssetDecimal } from '../../../util/assetAmount';
import buildClassName from '../../../util/buildClassName';
import { formatShortDuration } from '../../../util/dates/duration';
import { animateShift } from '../../../util/layoutChangeAnimation';
import { formatAssetAmount } from '../../../util/localization/format';
import { getBigIntMin } from '../../../util/numbers';
import { getServerTime } from '../../../util/serverTime';
import { REFUSAL_VIBRATION } from './helpers/amountFrames';
import {
  formatStakingRate, getIsStakingAmountRefused, getMaxStake, getStakingBlock, getStakingFormError,
  getYearlyReward,
} from './helpers/staking';
import useLineSwap from './useLineSwap';

import useIntervalForceUpdate from '../../../hooks/schedulers/useIntervalForceUpdate';
import useIsServerTimeReached from '../../../hooks/schedulers/useIsServerTimeReached';
import useCurrentOrPrev from '../../../hooks/useCurrentOrPrev';
import useEffectOnce from '../../../hooks/useEffectOnce';
import useFrozenProps from '../../../hooks/useFrozenProps';
import useHeightChange from '../../../hooks/useHeightChange';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';
import { useStateRef } from '../../../hooks/useStateRef';

import AnimatedCounter from '../../common/AnimatedCounter';
import Icon from '../../common/icons/Icon';
import Button from '../../ui/Button';
import Link from '../../ui/Link';
import ExpandableAssetAmount from './ExpandableAssetAmount';
import WalletAmountField, { type AmountFieldControls } from './WalletAmountField';

import styles from './WalletStakingAmountScreen.module.scss';

type OwnProps = {
  operation: ApiWalletStakingOperation;
  isActive: boolean;
  // The staking dialog lies over the screen and takes the keys
  isInfoOpen?: boolean;
  draft: WalletStakingDraft;
  onDraftChange: (draft: WalletStakingDraft) => void;
  onSubmit: (payload: WalletStakingPayload) => void;
  onDeposit: NoneToVoidFunction;
  onOpenInfo: NoneToVoidFunction;
};

type StateProps = {
  // Of the staked asset
  balance?: bigint;
  staking?: ApiWalletStakingInfo;
  currency?: string;
  fiatRate?: number;
  walletStaking?: TabState['walletStaking'];
  transactions?: ApiWalletTransaction[];
  canAnimate?: boolean;
  // `Modal` freezes its content while it closes, so the screen learns about the closing from here
  isModalOpen: boolean;
};

type BannerState = 'offer' | 'reward' | 'instant' | 'twoParts' | 'delayed' | 'roundClosed';

// The time left in the round is told in minutes at most
const ROUND_TIME_UPDATE_INTERVAL = 60000;
const BANNER_RESIZE_DURATION = 320;

const WalletStakingAmountScreen = (props: OwnProps & StateProps) => {
  const { clearWalletStaking } = getActions();

  const { isActive, isModalOpen } = props;

  // A screen leaving with its slide or the modal keeps its last values, so nothing changes under the animation
  const formProps = useFrozenProps(props, !isActive || !isModalOpen);
  const {
    operation, isInfoOpen, draft, currency, fiatRate, walletStaking, transactions, canAnimate,
    onDraftChange, onSubmit, onDeposit, onOpenInfo,
  } = formProps;

  const isSubmitted = getIsWalletTransferSubmitted(walletStaking);
  // An accepted stake lowers the balance at once, and its amount would then show as more than the balance. So the balance
  // and the position stay as they were before the request.
  const { balance, staking: frozenStaking } = useFrozenProps(formProps, isSubmitted);
  // The screen slides away with its last position when staking goes off
  const staking = useCurrentOrPrev(frozenStaking, true)!;
  const {
    asset, staked, minStake, minUnstake, stakeReserve, unstakeReserve,
  } = staking;

  const lang = useLang();

  const diamondRef = useRef<StandaloneDiamond>();
  const amountControlsRef = useRef<AmountFieldControls>();
  const submitTimeoutRef = useRef<number>();
  const bannerRef = useRef<HTMLDivElement>();
  const iconRef = useRef<HTMLDivElement>();
  const helpRef = useRef<HTMLButtonElement>();
  const titleRef = useRef<HTMLDivElement>();
  const textRef = useRef<HTMLDivElement>();
  const isActiveRef = useStateRef(isActive);

  const isStake = operation === 'stake';
  const maxValue = isStake ? getMaxStake(staking, balance ?? 0n) : staked;
  // Unstaking everything takes any amount, and staking everything needs the smallest stake
  const isAllAvailable = isStake ? maxValue >= minStake : maxValue > 0n;
  const maxAmount = isAllAvailable ? formatAssetDecimal(maxValue, asset.decimals) : '';
  // Everything is the current maximum, which follows the balance or the position up to the submit
  const amount = draft.isAll ? maxAmount : draft.amount;
  const amountValue = parseAssetDecimal(amount, asset.decimals) ?? 0n;
  const hasAmount = amountValue > 0n;
  // The maximum goes as a request for everything, for which the backend counts the amount itself
  const isAll = hasAmount && amountValue === maxValue;

  const isHalted = Boolean(staking.isHalted);
  const areDepositsClosed = isStake && Boolean(staking.areDepositsClosed);
  // Once the pool takes the request of this form, its row in the history would block it
  const stakingBlock = useMemo(
    () => (isSubmitted ? undefined : getStakingBlock(transactions)),
    [isSubmitted, transactions],
  );
  const isOverMax = amountValue > maxValue;
  const minValue = isStake ? minStake : minUnstake;
  // Unstaking everything takes any amount
  const isBelowMin = hasAmount && amountValue < minValue && (isStake || amountValue < staked);
  // A rest below the minimum could not be unstaked later, so the user picks everything instead
  const isRestBelowMin = !isStake && hasAmount && amountValue < staked
    && staked - amountValue < minUnstake;
  const isFeeUncovered = !isStake && balance !== undefined && balance < unstakeReserve;
  const flowError = getStakingFormError(walletStaking);
  // A refusal of the amount stands only while the form shows the amount it refers to
  const isRefusalStale = getIsStakingAmountRefused(flowError) && walletStaking!.amount !== amountValue;
  const formError = isRefusalStale ? undefined : flowError;
  const isAmountRefused = getIsStakingAmountRefused(formError);

  const canSubmit = hasAmount
    && !isHalted
    && !areDepositsClosed
    && !stakingBlock
    && !isOverMax
    && !isBelowMin
    && !isRestBelowMin
    && !isFeeUncovered
    && !isAmountRefused;

  // The pool pays out at once what it holds, up to the position, and the rest when the round
  // closes. Without an amount, the banner tells how the whole position would come back.
  const requested = hasAmount ? getBigIntMin(amountValue, staked) : staked;
  const instantValue = getBigIntMin(requested, getBigIntMin(staking.available, staked));
  const laterValue = requested - instantValue;
  const isRoundClosed = useIsServerTimeReached(staking.roundClosesAt);
  const bannerState: BannerState = isStake ? (hasAmount ? 'reward' : 'offer')
    : !laterValue ? 'instant' : instantValue ? 'twoParts' : isRoundClosed ? 'roundClosed' : 'delayed';
  const isRoundTimeShown = bannerState === 'delayed' || (bannerState === 'twoParts' && !isRoundClosed);

  // The icon of a stake stays the same through its states
  useLineSwap(bannerState, isStake ? [titleRef, textRef] : [iconRef, titleRef, textRef], !canAnimate);
  useIntervalForceUpdate(isActive && isRoundTimeShown ? ROUND_TIME_UPDATE_INTERVAL : undefined);

  const handleBannerHeightChange = useLastCallback((prevHeight: number, nextHeight: number) => {
    const shift = (prevHeight - nextHeight) / 2;
    bannerRef.current!.animate([
      { transform: `scaleY(${prevHeight / nextHeight})` },
      { transform: 'none' },
    ], { duration: BANNER_RESIZE_DURATION, easing: 'ease', pseudoElement: '::before' });
    animateShift(iconRef.current!, 0, shift, BANNER_RESIZE_DURATION);
    if (helpRef.current) animateShift(helpRef.current, 0, shift, BANNER_RESIZE_DURATION);
  });
  useHeightChange(bannerRef, handleBannerHeightChange, !canAnimate);

  useEffect(() => {
    if (!isAmountRefused) return;

    navigator.vibrate?.(REFUSAL_VIBRATION);
    amountControlsRef.current?.shake();
  }, [isAmountRefused]);

  const changeDraft = useLastCallback((update: Partial<WalletStakingDraft>) => {
    if (walletStaking?.status === 'error') clearWalletStaking();

    onDraftChange({ ...draft, ...update });
  });

  // The swap back from fiat before a submit sets the same amount again, which is not an edit
  const handleAmountChange = useLastCallback((nextAmount: string) => {
    changeDraft({ amount: nextAmount, isAll: nextAmount === amount ? draft.isAll : undefined });
  });

  // The field leaves fiat when its amount changes, so everything swapped to fiat keeps the maximum it showed and stops
  // following the balance or the position
  const handleFiatEntryChange = useLastCallback((isFiat: boolean) => {
    if (isFiat && draft.isAll) onDraftChange({ ...draft, amount, isAll: undefined });
  });

  const handleSubmit = useLastCallback(() => {
    window.clearTimeout(submitTimeoutRef.current);
    // The screen stays mounted after it is left, and a submit delayed by the currency swap must not fire there
    if (!isActiveRef.current || !isModalOpen) return;

    if (!canSubmit || isSubmitted) {
      navigator.vibrate?.(REFUSAL_VIBRATION);
      amountControlsRef.current?.shake();
      return;
    }

    // A request always goes in the asset, so an amount in fiat rolls back to it first
    const swap = amountControlsRef.current?.showAsset();
    if (swap) {
      const swappedDraft = { ...draft, amount: swap.amount };
      submitTimeoutRef.current = window.setTimeout(() => submitAfterSwap(swappedDraft), swap.delay);
      return;
    }

    onSubmit({
      operation,
      amount: amountValue,
      isAll,
      // Only a stake sends funds away, so only its diamond flies off into the history
      isAnimated: isStake && Boolean(diamondRef.current) && canAnimate,
    });
  });

  // Any edit during the currency swap cancels the press, so the request goes out exactly as the user last saw it
  const submitAfterSwap = useLastCallback((swappedDraft: WalletStakingDraft) => {
    if (areShallowEqual(draft, swappedDraft)) handleSubmit();
  });

  useEffectOnce(() => () => window.clearTimeout(submitTimeoutRef.current));

  const handleMaxClick = useLastCallback(() => {
    if (maxAmount !== amount) amountControlsRef.current?.spin(maxValue > amountValue);

    changeDraft({ amount: maxAmount, isAll: true });
  });

  const isLaunching = isStake && isSubmitted && canAnimate && Boolean(diamondRef.current);
  const submitText = hasAmount
    ? lang(isStake ? 'WalletStakeButton' : 'WalletUnstakeButton', {
      amount: formatAssetAmount(lang, amountValue, asset),
    })
    : lang(isStake ? 'WalletStakeTitle' : 'WalletUnstakeTitle');

  function renderBanner() {
    const rate = formatStakingRate(staking.apr);
    let title: TeactNode;
    let text: TeactNode;

    if (bannerState === 'reward') {
      const reward = getYearlyReward(staking, amountValue);

      title = lang('WalletStakeYearlyTitle', {
        amount: <AnimatedCounter text={formatAssetAmount(lang, reward, asset, true)} isDisabled={!canAnimate} />,
      }, { withNodes: true });
      text = lang('WalletStakeYearlyText', { percent: rate });
    } else if (bannerState === 'offer') {
      title = lang('WalletStakingEarn', { percent: rate });
      text = lang('WalletStakingWithdrawAnyTime');
    } else if (bannerState === 'instant') {
      title = lang('WalletUnstakeInstantTitle');
      text = lang('WalletUnstakeInstantText');
    } else if (bannerState === 'twoParts') {
      title = lang('WalletUnstakeTwoPartsTitle');
      text = (
        <>
          {renderPart(1, lang('WalletUnstakePartNow', {
            amount: formatAssetAmount(lang, instantValue, asset),
          }))}
          {renderPart(2, isRoundClosed
            ? lang('WalletUnstakePartRoundEnd', { amount: formatAssetAmount(lang, laterValue, asset) })
            : lang('WalletUnstakePartLater', {
              amount: formatAssetAmount(lang, laterValue, asset),
              time: formatRoundTime(),
            }))}
        </>
      );
    } else {
      title = bannerState === 'roundClosed'
        ? lang('WalletUnstakeDelayedSoonTitle')
        : lang('WalletUnstakeDelayedTitle', { time: formatRoundTime() });
      text = lang('WalletUnstakeDelayedNoInstant');
    }

    return (
      <div ref={bannerRef} className={styles.banner}>
        <div ref={iconRef} className={styles.bannerIcon}>
          <Icon
            name={isStake ? 'earnings' : bannerState === 'instant' ? 'bolt' : 'clock-filled'}
            className={styles.bannerGlyph}
          />
        </div>
        <div className={styles.bannerInfo}>
          <div ref={titleRef} className={styles.bannerTitle}>{title}</div>
          <div ref={textRef} className={styles.bannerText}>{text}</div>
        </div>
        {isStake && (
          <Button
            ref={helpRef}
            round
            size="smaller"
            color="translucent"
            className={styles.bannerHelp}
            iconName="help"
            iconClassName={styles.bannerHelpIcon}
            ariaLabel={lang('WalletStakingIntroTitle', { symbol: asset.symbol })}
            onClick={onOpenInfo}
          />
        )}
      </div>
    );
  }

  function renderPart(index: number, text: TeactNode) {
    return (
      <span className={styles.part}>
        <span className={styles.partIndex}>{index}</span>
        <span>{text}</span>
      </span>
    );
  }

  function formatRoundTime() {
    return formatShortDuration(lang, staking.roundClosesAt - getServerTime());
  }

  function renderStatus() {
    if (isHalted) return lang('WalletStakingHalted');
    if (areDepositsClosed) return lang('WalletStakingDepositsClosed');
    if (formError) return lang(WALLET_ERROR_LANG_KEYS[formError]);
    if (stakingBlock === 'updating') return <span className={styles.note}>{lang('WalletStakingUpdating')}</span>;
    if (stakingBlock) return lang('WalletStakingWaitTransfer');

    // Too little to stake or nothing to unstake leaves the link to everything out, and says why
    if (!isAllAvailable) {
      return isStake ? renderDepositHint(lang('WalletStakeNeedsBalance', {
        amount: <ExpandableAssetAmount value={minStake + stakeReserve} asset={asset} withSymbol />,
      }, { withNodes: true })) : lang('WalletStakingNothing');
    }

    if (isFeeUncovered) {
      return renderDepositHint(lang('WalletUnstakeNeedsFee', {
        amount: <ExpandableAssetAmount value={unstakeReserve} asset={asset} withSymbol />,
      }, { withNodes: true }));
    }

    if (isRestBelowMin) {
      return lang('WalletUnstakeRestMinimum', {
        amount: <ExpandableAssetAmount value={minUnstake} asset={asset} withSymbol />,
      }, { withNodes: true });
    }

    if (isBelowMin) {
      return lang('WalletStakingMinimum', {
        amount: <ExpandableAssetAmount value={minValue} asset={asset} withSymbol />,
      }, { withNodes: true });
    }

    if (isOverMax && !isStake) {
      return lang('WalletUnstakeMax', {
        amount: <ExpandableAssetAmount value={staked} asset={asset} withSymbol />,
      }, { withNodes: true });
    }

    if (isOverMax) {
      return renderDepositHint(lang('WalletStakeMax', {
        amount: <ExpandableAssetAmount value={maxValue} asset={asset} withSymbol />,
      }, { withNodes: true }));
    }

    return undefined;
  }

  function renderDepositHint(text: TeactNode) {
    return (
      <>
        {text}
        {' '}
        <Link isPrimary onClick={onDeposit}>{lang('WalletDepositFunds')}</Link>
      </>
    );
  }

  const shownMax = isStake ? balance ?? 0n : staked;
  const status = renderStatus();

  return (
    <div className={buildClassName(styles.root, isLaunching && styles.launching)}>
      <div className={styles.bannerSlot}>{renderBanner()}</div>
      <WalletAmountField
        amount={amount}
        asset={asset}
        currency={currency}
        fiatRate={fiatRate}
        isActive={isActive}
        isSubmitted={isSubmitted}
        isLaunching={isLaunching}
        isAmountPreset={Boolean(draft.isAll)}
        noKeyCapture={!isModalOpen || isInfoOpen}
        noCaret={isInfoOpen}
        noAnimation={!canAnimate}
        diamondRef={diamondRef}
        controlsRef={amountControlsRef}
        onAmountChange={handleAmountChange}
        onFiatEntryChange={handleFiatEntryChange}
        onSubmit={handleSubmit}
      />
      {Boolean(status) && (
        <div className={styles.statusSlot}>
          <div className={styles.status}>{status}</div>
        </div>
      )}
      <div className={styles.max} inert={isSubmitted}>
        <Link
          isPrimary
          className={buildClassName(styles.maxLink, !maxAmount && styles.maxLinkHidden)}
          onClick={handleMaxClick}
        >
          {lang(isStake ? 'WalletStakeAll' : 'WalletUnstakeAll')}
        </Link>
        <div className={styles.maxAmount}>
          {lang(isStake ? 'WalletStakeBalance' : 'WalletUnstakeStaked', {
            amount: <AnimatedCounter text={formatAssetAmount(lang, shownMax, asset, true)} isDisabled={!canAnimate} />,
          }, { withNodes: true })}
        </div>
      </div>
      <div className={styles.footer}>
        <Button
          pill
          disabled={!canSubmit || isSubmitted}
          isLoading={isSubmitted}
          onClick={handleSubmit}
        >
          {submitText}
        </Button>
      </div>
    </div>
  );
};

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => {
    const tabState = selectTabState(global);
    const staking = selectWalletStaking(global);
    const balance = staking && selectWalletBalance(global, staking.asset.id);

    return {
      balance: balance?.available,
      staking,
      currency: selectWalletCurrency(global),
      fiatRate: balance?.fiatRate,
      walletStaking: tabState.walletStaking,
      transactions: selectWalletTransactions(global),
      canAnimate: selectCanAnimateInterface(global),
      isModalOpen: Boolean(tabState.walletModal),
    };
  },
)(WalletStakingAmountScreen));
