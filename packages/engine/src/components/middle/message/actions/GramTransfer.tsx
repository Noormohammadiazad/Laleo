import {
  memo, useEffect, useMemo, useRef, useState,
} from '../../../../lib/teact/teact';

import type { ApiMessageActionWalletPayment } from '../../../../api/types/messageActions';

import { selectWalletTransactions } from '../../../../global/selectors';
import { IS_TOUCH_ENV } from '../../../../util/browser/windowEnvironment';
import buildClassName from '../../../../util/buildClassName';
import { formatAssetParts } from '../../../../util/localization/format';
import { splitTargetInHalves } from '../../../../util/walletTarget';

import useSelector from '../../../../hooks/data/useSelector';
import useTimeout from '../../../../hooks/schedulers/useTimeout';
import useClickable from '../../../../hooks/useClickable';
import useEffectWithPrevDeps from '../../../../hooks/useEffectWithPrevDeps';
import useFlag from '../../../../hooks/useFlag';
import useLang from '../../../../hooks/useLang';
import useLastCallback from '../../../../hooks/useLastCallback';
import useShowTransition from '../../../../hooks/useShowTransition';
import useShrinkToFit from '../../../../hooks/useShrinkToFit';

import GiftRibbon from '../../../common/gift/GiftRibbon';
import Spoiler from '../../../common/spoiler/Spoiler';
import WalletPendingClock from '../../../modals/wallet/WalletPendingClock';
import GramTransferDiamond from './GramTransferDiamond';

import styles from './GramTransfer.module.scss';

type OwnProps = {
  action: ApiMessageActionWalletPayment;
  peerName?: string;
  isOutgoing?: boolean;
  isSending?: boolean;
  isFailed?: boolean;
  // A payment the wallet is asked to make: the card alone, with no status and nothing to open
  isRequest?: boolean;
  shouldLoopStickers?: boolean;
  onClick?: NoneToVoidFunction;
};

// The backend says that there is a comment for the two parties only, but not how long it is
const HIDDEN_COMMENT = 'a'.repeat(24);
const EN_DASH = '\u2013';
// The rounded font's dash has almost no side bearing, so it would touch the digits
const THIN_SPACE = '\u2009';
// The Android app's ribbon colors; a failed transfer takes the red of the theme there as well
const RIBBON_COLOR_IN = '#4bb9fe';
const RIBBON_COLOR_OUT = '#15be00';
const RIBBON_COLOR_FAILED = 'var(--color-error)';
const COIN_SIZE = 44;
const SHINE_MIN_DURATION = 600;
const SHINE_HIDE_DURATION = 320;

const GramTransfer = ({
  action, peerName, isOutgoing, isSending, isFailed, shouldLoopStickers, isRequest, onClick,
}: OwnProps) => {
  const lang = useLang();
  const [isHover, markHover, unmarkHover] = useFlag();

  const amountRef = useRef<HTMLDivElement>();
  const amountContentRef = useRef<HTMLDivElement>();
  const peerRef = useRef<HTMLDivElement>();
  const addressRef = useRef<HTMLDivElement>();

  useShrinkToFit(amountRef, amountContentRef);

  const [isShineHeld, holdShine, releaseShine] = useFlag();
  // Once the transfer is sent, the background stays at the angle it reached instead of jumping back
  const [isRotated, markRotated] = useFlag();

  useEffect(() => {
    if (!isSending) return;

    holdShine();
    markRotated();
  }, [isSending]);

  useTimeout(releaseShine, isShineHeld ? SHINE_MIN_DURATION : undefined);

  const { ref: shineRef, shouldRender: shouldRenderShine } = useShowTransition({
    isOpen: isSending || isShineHeld,
    withShouldRender: true,
    className: false,
    closeDuration: SHINE_HIDE_DURATION,
  });

  const {
    amount, transactionId, peerAddress, comment, hasEncryptedComment,
  } = action;

  const walletTransactions = useSelector(selectWalletTransactions);
  // As in the native apps, a clock replaces the ribbon until the network confirms the transfer
  const transaction = useMemo(
    () => (transactionId ? walletTransactions?.find(({ id }) => id === transactionId) : undefined),
    [walletTransactions, transactionId],
  );
  const isPending = Boolean(transaction?.isPending && !isFailed);
  const isInProgress = isSending || isPending;

  const [burstKey, setBurstKey] = useState(0);

  useEffectWithPrevDeps(([wasPending]) => {
    if (!wasPending || isPending || !transaction || transaction.isFailed || transaction.isExpired) return;

    setBurstKey((key) => key + 1);
  }, [isPending, transaction]);

  const getLensText = useLastCallback(() => (
    [amountContentRef.current, peerRef.current, addressRef.current].filter(Boolean)
  ));

  const { ref: clockRef, shouldRender: shouldRenderClock } = useShowTransition({
    isOpen: isInProgress && !isRequest, withShouldRender: true, noMountTransition: true,
  });
  const { ref: ribbonRef, shouldRender: shouldRenderRibbon } = useShowTransition({
    isOpen: !isInProgress && !isRequest, withShouldRender: true, noMountTransition: true,
  });

  // A request shows every minor unit the wallet is asked for; a chat card keeps the short form
  const [whole, fraction] = formatAssetParts(lang, amount.value, amount.asset.decimals, !isRequest);
  const [addressStart, addressEnd] = splitTargetInHalves(peerAddress || '');
  const hasComment = Boolean(comment || hasEncryptedComment);
  const ribbonTextKey = isFailed ? 'WalletTransactionFailed'
    : isOutgoing ? 'ActionGramTransferSent' : 'ActionGramTransferReceived';
  const clickableProps = useClickable<HTMLDivElement>(onClick);

  return (
    <div
      className={buildClassName(styles.root, hasComment && styles.withComment, isRequest && styles.request)}
      {...clickableProps}
      onMouseEnter={!IS_TOUCH_ENV ? markHover : undefined}
      onMouseLeave={!IS_TOUCH_ENV ? unmarkHover : undefined}
    >
      <div className={styles.card}>
        <div className={buildClassName(styles.gradient, isRotated && styles.spinning, !isSending && styles.paused)} />
        <GramTransferDiamond
          size={COIN_SIZE}
          className={styles.icon}
          isHovered={isHover}
          shouldLoopStickers={shouldLoopStickers}
          burstKey={burstKey}
          getLensText={getLensText}
        />
        <div ref={amountRef} className={styles.amount}>
          <div ref={amountContentRef} className={styles.amountContent}>
            <span>
              {isOutgoing ? EN_DASH : '+'}
              {THIN_SPACE}
              {whole}
              {fraction && <span className={styles.amountFraction}>{fraction}</span>}
            </span>
            <span className={styles.ticker}>{amount.asset.symbol}</span>
          </div>
        </div>
        {peerName && <div ref={peerRef} className={styles.peer}>{peerName}</div>}
        <div ref={addressRef} className={styles.address} aria-hidden>
          <span className={styles.addressLine}>{addressStart}</span>
          <span className={styles.addressLine}>{addressEnd}</span>
        </div>
        {/* The halves read as two words, so a screen reader gets the address whole */}
        {peerAddress && <span className="visually-hidden">{peerAddress}</span>}
        {shouldRenderShine && (
          <div ref={shineRef} className={styles.shine} aria-hidden>
            <div className={styles.shineStroke} />
          </div>
        )}
      </div>
      {shouldRenderClock && (
        <div ref={clockRef} className={styles.clock}>
          <WalletPendingClock />
        </div>
      )}
      {shouldRenderRibbon && (
        <div ref={ribbonRef} className={styles.ribbon}>
          <GiftRibbon
            color={isFailed ? RIBBON_COLOR_FAILED : isOutgoing ? RIBBON_COLOR_OUT : RIBBON_COLOR_IN}
            text={lang(ribbonTextKey)}
            textClassName={styles.ribbonText}
            shouldFitText
          />
        </div>
      )}
      {comment && <div className={styles.comment}>{comment}</div>}
      {!comment && hasEncryptedComment && (
        <div className={styles.comment}>
          <Spoiler>{HIDDEN_COMMENT}</Spoiler>
        </div>
      )}
    </div>
  );
};

export default memo(GramTransfer);
