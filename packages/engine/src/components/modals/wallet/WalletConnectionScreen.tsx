// SPDX-License-Identifier: GPL-3.0-only

import { memo, useMemo, useState } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type {
  ApiAmount, ApiAppPayment, ApiAppPaymentEffect, ApiSpendingAllowance, ApiWalletBalance, ApiWalletError,
} from '../../../api/types';
import type { ApiMessageActionWalletPayment } from '../../../api/types/messageActions';
import type { TabState } from '../../../global/types';
import type { RegularLangKey } from '../../../types/language';

import { WALLET_ERROR_LANG_KEYS } from '../../../global/helpers/wallet';
import { selectWalletBalances, selectWalletCurrency } from '../../../global/selectors';
import buildClassName from '../../../util/buildClassName';
import { copyTextToClipboard } from '../../../util/clipboard';
import { formatAssetAmount, formatAssetInFiat } from '../../../util/localization/format';
import { getServerTime } from '../../../util/serverTime';
import renderText from '../../common/helpers/renderText';

import useInterval from '../../../hooks/schedulers/useInterval';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Icon from '../../common/icons/Icon';
import GramTransfer from '../../middle/message/actions/GramTransfer';
import Button from '../../ui/Button';
import Skeleton from '../../ui/placeholder/Skeleton';
import Spinner from '../../ui/Spinner';
import Transition from '../../ui/Transition';
import ExpandableAssetAmount from './ExpandableAssetAmount';
import WalletAppIcon from './WalletAppIcon';
import WalletNoticeScreen, { WalletNoticeActions } from './WalletNoticeScreen';
import Control, { ControlDescription, ControlLabel } from '@gili/layout/Control';
import Interactive from '@gili/layout/Interactive';
import Island, { IslandDescription, IslandTitle } from '@gili/layout/Island';

import styles from './WalletConnectionScreen.module.scss';

type OwnProps = {
  flow?: TabState['walletConnection'];
  onUnlock: NoneToVoidFunction;
  onConfirm: NoneToVoidFunction;
  onDecline: NoneToVoidFunction;
};

type StateProps = {
  balances?: ApiWalletBalance[];
  currency?: string;
};

type AppHostOwnProps = {
  url?: string;
};

type AllowanceOwnProps = {
  allowance: ApiSpendingAllowance;
};

const CLOCK_INTERVAL = 1000;
const EFFECT_LANG_KEYS: Record<ApiAppPaymentEffect['type'], RegularLangKey> = {
  withdrawal: 'WalletConnectActionWithdraw',
  deposit: 'WalletConnectActionDeposit',
  transfer: 'WalletConnectActionTransfer',
  refund: 'WalletConnectActionRefund',
  contractCall: 'WalletConnectActionCallContract',
  contractDeployment: 'WalletConnectActionDeployContract',
  collectible: 'WalletConnectActionCollectible',
  token: 'WalletConnectActionToken',
  other: 'WalletConnectActionUnknown',
};
// What the general errors of the wallet mean for a proposal or a request
const CONNECTION_ERROR_LANG_KEYS: Partial<Record<ApiWalletError, RegularLangKey>> = {
  NOT_FOUND: 'WalletConnectRequestMissing',
  EXPIRED: 'WalletConnectExpired',
  INVALID_TARGET: 'WalletConnectInvalid',
  UNSUPPORTED: 'WalletConnectUnsupported',
  FAILED: 'WalletConnectError',
};

const WalletConnectionScreen = ({
  flow, balances, currency, onUnlock, onConfirm, onDecline,
}: OwnProps & StateProps) => {
  const { showNotification } = getActions();

  const lang = useLang();

  const [now, setNow] = useState(getServerTime);
  const {
    proposal, request, error, status, isDeclining,
  } = flow || {};
  const expiresAt = request?.expiresAt;
  const isExpired = error === 'EXPIRED' || (expiresAt !== undefined && expiresAt <= now);
  useInterval(() => setNow(getServerTime()), expiresAt && !isExpired ? CLOCK_INTERVAL : undefined);

  // An answered request keeps its spinner while the dialog fades out
  const isLoading = status === 'pending' || status === 'done';
  const app = (proposal ?? request)?.app;
  const name = app?.name || lang('WalletConnectApp');
  const isAppLoading = isLoading && !app;
  const isOpen = Boolean(app) && !isExpired && error !== 'NOT_FOUND';

  const content = request?.content;
  const payment = content?.type === 'payment' ? content : undefined;
  const signature = content?.type === 'signature' ? content : undefined;
  const simulation = payment?.isOnlySigned ? undefined : payment?.simulation;
  // A payment that a dry run shows to fail, or could not follow to its end, may cost more than the user sees
  const isSimulationBad = simulation && simulation.status !== 'complete';
  const canUnlock = isOpen && Boolean(request && !content);
  const canConfirm = isOpen && !isSimulationBad && Boolean(proposal || payment || signature);
  const errorKey = isExpired ? 'WalletConnectExpired'
    : error ? CONNECTION_ERROR_LANG_KEYS[error] ?? WALLET_ERROR_LANG_KEYS[error] : undefined;

  // Payments in one asset add up to one card; with several, each is listed on its own
  const transfer = useMemo(() => payment && buildTransferCard(payment.payments), [payment]);
  const hasDetails = payment && (!transfer || payment.payments.length > 1
    || payment.payments.some(({ contractData, deploymentData }) => contractData || deploymentData));
  // The card shows a plain payment whole; anything else it would do is listed
  const hasEffects = simulation?.effects.some(({ type }) => type !== 'withdrawal');
  const fee = payment?.fee;
  const fiatFee = fee && formatAssetInFiat(
    lang, fee.value, fee.asset, balances?.find(({ asset }) => asset.id === fee.asset.id)?.fiatRate, currency,
    { isPrecise: true },
  );

  const handleCopyData = useLastCallback(() => {
    copyTextToClipboard(signature!.data!);
    showNotification({ message: { key: 'WalletConnectDataCopied' } });
  });

  // The skeleton, the locked request and its contents replace each other with a fade
  const contentKey = isAppLoading ? 0 : canUnlock ? 1 : 2;

  return (
    <WalletNoticeScreen
      sticker={isAppLoading
        ? <Skeleton variant="round" animation="fast-wave" className={styles.iconSkeleton} />
        : <WalletAppIcon name={name} icon={app?.icon} isLarge />}
      title={isAppLoading
        ? <Skeleton variant="rounded-rect" animation="fast-wave" className={styles.titleSkeleton} />
        : proposal ? lang('WalletConnectTitle')
          : signature ? lang('WalletConnectSignData')
            : payment ? lang('WalletConnectTransfer')
              : request?.app.name ? lang('WalletConnectRequestTitle', { name }, { withNodes: true })
                : lang('WalletConnectRequest')}
      subtitle={isAppLoading
        ? <Skeleton variant="rounded-rect" animation="fast-wave" className={styles.hostSkeleton} />
        : app && (
          <span className={styles.requester}>
            <span className={styles.requesterName}>{name}</span>
            <AppHost url={app.url} />
          </span>
        )}
      text={proposal ? lang(proposal.isSignInRequested ? 'WalletConnectProofAccess'
        : proposal.allowance ? 'WalletConnectAllowanceAccess' : 'WalletConnectAppAccess')
        : content?.type === 'unsupported' ? lang('WalletConnectUnsupported') : undefined}
      heroKey={isAppLoading ? 0 : 1}
    >
      <Transition
        name="fade"
        activeKey={contentKey}
        shouldCleanup
        className={styles.content}
        slideClassName={styles.contentSlide}
      >
        {proposal?.allowance && <AllowanceNote allowance={proposal.allowance} />}
        {transfer && (
          <GramTransfer
            action={transfer.action}
            peerName={transfer.recipientCount > 1
              ? lang('WalletConnectRecipients', { count: transfer.recipientCount }, {
                pluralValue: transfer.recipientCount,
              })
              : undefined}
            isOutgoing
            isRequest
          />
        )}
        {hasDetails && payment.payments.map((item) => (
          <Island className={styles.message}>
            <Control>
              <ControlLabel>{formatAmount(item.amount)}</ControlLabel>
              <ControlDescription className={styles.data}>{item.target}</ControlDescription>
            </Control>
            {item.memo !== undefined && (
              <Control>
                <ControlLabel>{lang('WalletTransactionComment')}</ControlLabel>
                <ControlDescription className={styles.comment}>{renderText(item.memo)}</ControlDescription>
              </Control>
            )}
            {item.contractData && (
              <Control>
                <ControlLabel>{lang('WalletConnectContractData')}</ControlLabel>
                <ControlDescription className={styles.data}>{item.contractData}</ControlDescription>
              </Control>
            )}
            {item.deploymentData && (
              <Control>
                <ControlLabel>{lang('WalletConnectStateInit')}</ControlLabel>
                <ControlDescription className={styles.data}>{item.deploymentData}</ControlDescription>
              </Control>
            )}
          </Island>
        ))}
        {hasEffects && (
          <>
            <IslandTitle className={styles.dataTitle}>{lang('WalletConnectPreview')}</IslandTitle>
            <Island className={styles.message}>
              {simulation!.effects.map(({ type, amount, target }) => (
                <Control>
                  <ControlLabel>
                    {lang(EFFECT_LANG_KEYS[type])}
                    {amount && ` · ${formatAmount(amount)}`}
                  </ControlLabel>
                  {target && <ControlDescription className={styles.data}>{target}</ControlDescription>}
                </Control>
              ))}
            </Island>
          </>
        )}
        {isSimulationBad && (
          <IslandDescription className={buildClassName(styles.description, styles.dangerLabel)}>
            {lang(simulation.status === 'failed' ? 'WalletConnectEmulationFailed' : 'WalletConnectEmulationIncomplete')}
          </IslandDescription>
        )}
        {signature && <IslandTitle className={styles.dataTitle}>{lang('WalletConnectData')}</IslandTitle>}
        {signature?.text !== undefined && (
          <Island>
            <div className={styles.signText}>{signature.text}</div>
          </Island>
        )}
        {signature?.data && (
          <Island>
            <Interactive clickable ripple onClick={handleCopyData}>
              <Control>
                <ControlLabel>{lang('WalletConnectBinaryData')}</ControlLabel>
                <ControlDescription className={styles.data}>{signature.data}</ControlDescription>
              </Control>
            </Interactive>
          </Island>
        )}
        {signature && (
          <IslandDescription className={buildClassName(styles.description, signature.data && styles.dangerLabel)}>
            {lang(signature.data ? 'WalletConnectBlindSign' : 'WalletConnectReviewSign')}
          </IslandDescription>
        )}
        {payment?.isOnlySigned && (
          <IslandDescription className={buildClassName(styles.description, styles.dangerLabel)}>
            {lang('WalletConnectSignMessageNote')}
          </IslandDescription>
        )}
        {fee && !payment.isOnlySigned && (
          <IslandDescription className={styles.description}>
            {lang('WalletConnectFee', {
              amount: (
                <>
                  <ExpandableAssetAmount value={fee.value} asset={fee.asset} withSymbol />
                  {fiatFee && ` (~${fiatFee})`}
                </>
              ),
            }, { withNodes: true })}
          </IslandDescription>
        )}
        {errorKey && <div className={styles.error} role="alert">{lang(errorKey)}</div>}
        {isAppLoading && <Spinner className={styles.spinner} />}
        {isOpen && (
          <WalletNoticeActions>
            <Island className={styles.actions}>
              {canUnlock && (
                <Button pill isLoading={isLoading} disabled={isLoading} onClick={onUnlock}>
                  {lang('WalletConnectUnlock')}
                </Button>
              )}
              {canConfirm && (
                <Button pill isLoading={isLoading && !isDeclining} disabled={isLoading} onClick={onConfirm}>
                  {lang(proposal ? 'WalletConnect'
                    : signature ? 'WalletConnectSignData'
                      : payment?.isOnlySigned ? 'WalletConnectSign' : 'GeneralConfirm')}
                </Button>
              )}
              <Button
                pill
                color="translucent"
                isLoading={isLoading && isDeclining}
                disabled={isLoading}
                onClick={onDecline}
              >
                {lang(proposal ? 'Cancel' : 'SuggestedPostDecline')}
              </Button>
            </Island>
          </WalletNoticeActions>
        )}
      </Transition>
    </WalletNoticeScreen>
  );

  function formatAmount({ value, asset }: ApiAmount) {
    return formatAssetAmount(lang, value, asset);
  }
};

// The globe stands in for a verification badge, which the backend does not report
export const AppHost = memo(({ url }: AppHostOwnProps) => {
  const host = getHost(url);
  if (!host) return undefined;

  return (
    <span className={styles.host}>
      <Icon name="web" className={styles.hostIcon} />
      {host}
    </span>
  );
});

// An app with an allowance can move funds on its own, so the user sees how much
export const AllowanceNote = memo(({ allowance: { amount, period } }: AllowanceOwnProps) => {
  const lang = useLang();

  const variables = { amount: formatAssetAmount(lang, amount.value, amount.asset) };
  const text = period === 'day' ? lang('WalletConnectAllowanceDay', variables)
    : period === 'week' ? lang('WalletConnectAllowanceWeek', variables)
      : period === 'month' ? lang('WalletConnectAllowanceMonth', variables)
        : period === 'year' ? lang('WalletConnectAllowanceYear', variables)
          : lang('WalletConnectAllowanceOnce', variables);

  return (
    <IslandDescription className={buildClassName(styles.description, styles.dangerLabel)}>{text}</IslandDescription>
  );
});

// The card shows the whole batch: its total, and its recipient or how many there are
function buildTransferCard(payments: ApiAppPayment[]) {
  const { amount: { asset }, target, memo: comment } = payments[0];
  if (payments.some(({ amount }) => amount.asset.id !== asset.id)) return undefined;

  const action: ApiMessageActionWalletPayment = {
    mediaType: 'action',
    type: 'walletPayment',
    amount: { asset, value: payments.reduce((sum, { amount }) => sum + amount.value, 0n) },
    peerAddress: target,
    comment: payments.length === 1 ? comment : undefined,
  };

  return { action, recipientCount: new Set(payments.map((payment) => payment.target)).size };
}

export function getHost(url?: string) {
  try {
    return new URL(url!).hostname;
  } catch {
    return undefined;
  }
}

export default memo(withGlobal<OwnProps>((global): Complete<StateProps> => ({
  balances: selectWalletBalances(global),
  currency: selectWalletCurrency(global),
}))(WalletConnectionScreen));
