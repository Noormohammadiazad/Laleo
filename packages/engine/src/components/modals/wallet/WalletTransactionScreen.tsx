import { memo, useEffect, useMemo, useRef } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { ApiPeer, ApiWalletTransaction } from '../../../api/types';

import { getPeerFullTitle } from '../../../global/helpers/peers';
import { getWalletGiftMoveKey, WALLET_RAIL_LANG_KEYS } from '../../../global/helpers/wallet';
import {
  selectTabState, selectWalletBalance, selectWalletCounterparty, selectWalletCurrency, selectWalletStaking,
} from '../../../global/selectors';
import buildClassName from '../../../util/buildClassName';
import { copyTextToClipboard } from '../../../util/clipboard';
import { formatDateTime, secondsToDate } from '../../../util/localization/dateFormat';
import { formatAssetAmount, formatAssetInFiat } from '../../../util/localization/format';
import { formatTargetInGroups } from '../../../util/walletTarget';
import renderText from '../../common/helpers/renderText';
import { getIsStakingPayoutAwaited, getPendingStake } from './helpers/staking';
import {
  getHasWalletTransactionAmount, getIsWalletTransactionIncoming, getWalletStakingActionKey,
} from './helpers/stakingActions';

import useIsServerTimeReached from '../../../hooks/schedulers/useIsServerTimeReached';
import useClickable from '../../../hooks/useClickable';
import useFlag from '../../../hooks/useFlag';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Avatar from '../../common/Avatar';
import BadgeButton from '../../common/BadgeButton';
import Button from '../../ui/Button';
import TextTimer from '../../ui/TextTimer';
import TableInfo, { type TableData } from '../common/TableInfo';
import WalletAmountHeadline from './WalletAmountHeadline';
import WalletCollectibleImage from './WalletCollectibleImage';
import WalletFeesInfoDialog from './WalletFeesInfoDialog';
import WalletReceiveScreen from './WalletReceiveScreen';
import WalletThrowableDiamond from './WalletThrowableDiamond';

import styles from './WalletTransactionScreen.module.scss';

import KeyIcon from '../../../assets/wallet-key.svg';

type OwnProps = {
  transaction: ApiWalletTransaction;
  // The whole modal when a transfer is opened from a chat
  isRoot?: boolean;
  onDecryptComment?: NoneToVoidFunction;
  // With `userId`, the form opens on the user's current address rather than the one in the record
  onSend?: (assetId: string, recipient?: string, userId?: string) => void;
  onOpenWallet?: NoneToVoidFunction;
};

type StateProps = {
  currency?: string;
  fiatRate?: number;
  counterparty?: ApiPeer;
  decryptedComment?: string;
  isDecryptingComment?: boolean;
  // Unix seconds. While the withdrawal request awaits its payout, the close of the round that pays it out.
  payoutAt?: number;
};

type AddressCellOwnProps = {
  address: string;
};

type DomainCellOwnProps = {
  domain: string;
};

const WalletTransactionScreen = ({
  fiatRate, transaction, isRoot, currency, counterparty, decryptedComment, isDecryptingComment, payoutAt,
  onDecryptComment, onSend, onOpenWallet,
}: OwnProps & StateProps) => {
  const { loadWalletUserAddresses } = getActions();
  const lang = useLang();

  const rootRef = useRef<HTMLDivElement>();

  const [isFeesInfoOpen, openFeesInfo, closeFeesInfo] = useFlag();

  const {
    asset, rail, peer, amount, timestamp, comment, hasEncryptedComment, fee, isGasless, isKeyChange,
    isPending, isFailed, isExpired, collectible, token, isIncoming: isRecordIncoming,
  } = transaction;
  // The sign, the color and the labels follow the operation. The fee follows the record itself: a withdrawal request
  // is a burn that the user pays a fee for.
  const isIncoming = getIsWalletTransactionIncoming(transaction);
  const hasAmount = getHasWalletTransactionAmount(transaction);
  const stakingActionText = peer.type === 'staking' ? lang(getWalletStakingActionKey(peer.action)) : undefined;
  // The pool pays out some time after the round closes
  const isPayoutRoundClosed = useIsServerTimeReached(payoutAt);

  useEffect(() => {
    if (peer.type === 'address' && rail === 'address') {
      loadWalletUserAddresses({ addresses: [peer.address] });
    }
  }, [peer, rail]);

  const isFeeFree = Boolean(isGasless);
  const fiatFee = fee !== undefined
    ? formatAssetInFiat(lang, fee, asset, fiatRate, currency, { isPrecise: true }) : undefined;

  const tableData = useMemo(() => {
    const rows: TableData = [];

    // A provider paid from an address that is not theirs, and a key change moved no money
    const canSendTo = Boolean(onSend) && !isKeyChange
      && (peer.type === 'user' || (peer.type === 'address' && rail === 'address'));
    const sendButton = canSendTo && (
      <BadgeButton
        onClick={() => onSend(asset.id, peer.address, peer.type === 'user' ? peer.userId : undefined)}
      >
        {lang('WalletSend')}
      </BadgeButton>
    );

    const peerLabel = lang(isIncoming ? 'WalletTransactionSender' : 'WalletTransactionRecipient');
    const domain = 'address' in peer ? peer.domain : undefined;

    if (counterparty) {
      rows.push([
        peerLabel,
        <span className={styles.peer}>
          <Avatar peer={counterparty} size="small" />
          <span className={styles.peerText}>{renderText(getPeerFullTitle(lang, counterparty))}</span>
          {sendButton}
        </span>,
      ]);

      if (domain) {
        rows.push([lang('WalletTransactionDomain'), <DomainCell domain={domain} />]);
      }
    } else if (peer.type === 'gifts') {
      rows.push([peerLabel, lang('WalletTransactionOwnGifts')]);
    } else if (domain) {
      // The button sends to the address behind the domain, which the form takes without resolving it again
      rows.push([
        peerLabel,
        <span className={styles.peer}>
          <DomainCell domain={domain} />
          {sendButton}
        </span>,
      ]);
    }

    if (peer.type === 'onramp') {
      rows.push([lang('WalletTransactionProvider'), peer.providerName]);
    }

    // Without an amount, the headline names the operation
    if (stakingActionText && hasAmount) {
      rows.push([lang('WalletStakingReason'), stakingActionText]);
    }

    // As in the Android app. A table cell lays out its children with flex, which drops the space before the time.
    if (payoutAt !== undefined) {
      rows.push([lang('WalletStakingStatus'), isPayoutRoundClosed ? lang('WalletStakingStatusUnlocking') : (
        <span>
          {lang('WalletStakingStatusUnlocksIn', {
            time: <TextTimer endsAt={payoutAt} shouldShowZeroOnEnd />,
          }, { withNodes: true })}
        </span>
      )]);
    }

    if ('address' in peer && peer.address) {
      rows.push([
        lang(rail === 'address' ? 'WalletTransactionAddress' : WALLET_RAIL_LANG_KEYS[rail]),
        <span className={styles.peer}>
          <AddressCell address={peer.address} />
          {!counterparty && !domain && sendButton}
        </span>,
      ]);
    }

    if (fee !== undefined && !isRecordIncoming) {
      rows.push([
        lang('WalletTransactionFee'),
        <span className={styles.fee}>
          {isFeeFree ? lang('WalletTransactionFeeFree') : (
            <>
              {formatAssetAmount(lang, fee, asset)}
              {fiatFee && <span className={styles.fiatFee}>{` ~ ${fiatFee}`}</span>}
            </>
          )}
          {isFeeFree && (
            <Button
              round
              size="tiny"
              color="translucent-primary"
              className={styles.feeInfoButton}
              iconName="help"
              ariaLabel={lang('WalletNetworkFeesTitle')}
              onClick={openFeesInfo}
            />
          )}
        </span>,
      ]);
    }

    rows.push([lang('WalletTransactionDate'), formatDateTime(
      lang,
      secondsToDate(timestamp),
      { date: 'short', time: 'short' },
    )]);

    if (asset.network) rows.push([lang('WalletNetwork'), asset.network.name]);
    if (asset.issuer) rows.push([lang('WalletIssuer'), asset.issuer.name ?? asset.issuer.id]);

    const commentText = decryptedComment ?? comment;

    if (commentText) {
      rows.push([lang('WalletTransactionComment'), renderText(commentText)]);
    } else if (hasEncryptedComment) {
      rows.push([
        lang('WalletTransactionComment'),
        <Button
          isText
          size="tiny"
          className={buildClassName(styles.decryptButton, 'no-upper-case')}
          isLoading={isDecryptingComment}
          onClick={onDecryptComment}
        >
          {lang('WalletCommentEncrypted')}
        </Button>,
      ]);
    }

    return rows;
  }, [
    asset, counterparty, hasEncryptedComment, peer, isIncoming, isRecordIncoming, isKeyChange, fee, fiatFee, isFeeFree,
    rail, timestamp, comment, lang, decryptedComment, isDecryptingComment, onDecryptComment, onSend, stakingActionText,
    hasAmount, payoutAt, isPayoutRoundClosed,
  ]);

  const fiatAmount = formatAssetInFiat(lang, amount, asset, fiatRate, currency);
  const giftMoveKey = getWalletGiftMoveKey(transaction);

  const sign = amount === 0n ? '' : isIncoming ? '+' : '−';

  function renderAmount() {
    return (
      <WalletAmountHeadline value={amount} asset={asset} sign={sign} fiatAmount={fiatAmount} isPositive={isIncoming} />
    );
  }

  // Show the status for a transfer with a collectible too. Without it, a failed purchase looks successful.
  function renderProgress() {
    if (!isPending && !isFailed && !isExpired) return undefined;

    return (
      <div className={buildClassName(styles.status, !isPending && styles.failed)}>
        {lang(isFailed ? 'WalletTransactionFailed' : isExpired ? 'WalletStatusExpired'
          : token ? 'WalletTokenIssued' : 'WalletTransactionSending')}
      </div>
    );
  }

  return (
    <div ref={rootRef} className={styles.root}>
      {isKeyChange ? (
        <>
          <div className={styles.keyIcon}>
            <img src={KeyIcon} alt="" draggable={false} className={styles.keyIconImage} />
          </div>
          <div className={styles.title}>{lang('WalletTransactionKeyChange')}</div>
        </>
      ) : collectible ? (
        <>
          <WalletCollectibleImage collectible={collectible} isFull className={styles.collectible} />
          <div className={styles.title} dir="auto">{collectible.name ?? lang('WalletCollectibleTitle')}</div>
          {giftMoveKey && <div className={styles.status}>{lang(giftMoveKey)}</div>}
          {renderProgress()}
        </>
      ) : (
        <>
          <WalletThrowableDiamond blockRef={rootRef} className={styles.diamond} />
          {hasAmount ? renderAmount() : <div className={styles.title}>{stakingActionText}</div>}
          {renderProgress()}
        </>
      )}
      {token && <WalletReceiveScreen target={token} isPlain note={lang('WalletTokenNote')} />}
      <TableInfo tableData={tableData} className={styles.table} />
      {isFeeFree && (
        <WalletFeesInfoDialog
          isOpen={isFeesInfoOpen}
          fiatFee={fee ? fiatFee : undefined}
          onClose={closeFeesInfo}
        />
      )}
      {isRoot && (
        <Button className={styles.openWalletButton} pill onClick={onOpenWallet}>
          {lang('WalletTransactionOpenWallet')}
        </Button>
      )}
    </div>
  );
};

const DomainCell = ({ domain }: DomainCellOwnProps) => {
  return <span className={buildClassName(styles.peerText, styles.domain)}>{domain}</span>;
};

const AddressCell = ({ address }: AddressCellOwnProps) => {
  const { showNotification } = getActions();

  const handleClick = useLastCallback(() => {
    copyTextToClipboard(address);
    showNotification({ message: { key: 'WalletTargetCopied' } });
  });

  const clickableProps = useClickable<HTMLSpanElement>(handleClick);

  return (
    <span className={styles.address} {...clickableProps}>
      {formatTargetInGroups(address)}
    </span>
  );
};

export default memo(withGlobal<OwnProps>(
  (global, { transaction }): Complete<StateProps> => {
    const { peer, asset } = transaction;
    const decryption = selectTabState(global).walletCommentDecryption;
    const pendingStake = getPendingStake(selectWalletStaking(global));

    return {
      currency: selectWalletCurrency(global),
      fiatRate: selectWalletBalance(global, asset.id)?.fiatRate,
      counterparty: selectWalletCounterparty(global, peer),
      decryptedComment: global.wallet?.decryptedComments?.[transaction.id],
      isDecryptingComment: decryption?.transactionId === transaction.id && decryption.status === 'pending',
      payoutAt: getIsStakingPayoutAwaited(transaction, pendingStake) ? pendingStake!.roundClosesAt : undefined,
    };
  },
)(WalletTransactionScreen));
