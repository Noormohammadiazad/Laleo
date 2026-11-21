// SPDX-License-Identifier: GPL-3.0-only

import { memo, useEffect, useMemo } from '../../../../lib/teact/teact';
import { getActions } from '../../../../global';

import type { ApiMessageActionWalletAppRequest } from '../../../../api/types/messageActions';

import { selectWalletAppRequests } from '../../../../global/selectors';
import { getServerTime } from '../../../../util/serverTime';

import useSelector from '../../../../hooks/data/useSelector';
import useTimeout from '../../../../hooks/schedulers/useTimeout';
import useForceUpdate from '../../../../hooks/useForceUpdate';
import useLang from '../../../../hooks/useLang';
import useLastCallback from '../../../../hooks/useLastCallback';

import WalletAppIcon from '../../../modals/wallet/WalletAppIcon';

import styles from './WalletAppRequest.module.scss';

type OwnProps = {
  action: ApiMessageActionWalletAppRequest;
};

const SECONDS_IN_MINUTE = 60;
const MS_IN_SECOND = 1000;

// Only a pending card keeps a timer, so the cards in a long chat do not each tick
const WalletAppRequest = ({ action }: OwnProps) => {
  const { openWalletAppRequest, loadWalletConnections } = getActions();

  const lang = useLang();

  const { appName, requestId, isAccepted, isDeclined } = action;

  // The message carries only the app's name; its icon comes with the request
  const requests = useSelector(selectWalletAppRequests);
  const request = useMemo(() => requests?.find(({ id }) => id === requestId), [requests, requestId]);
  const areRequestsLoaded = Boolean(requests);

  const remainingSeconds = action.expires - getServerTime();
  const remainingMinutes = Math.ceil(remainingSeconds / SECONDS_IN_MINUTE);
  const isExpired = remainingMinutes <= 0;
  const isDisabled = isAccepted || isDeclined || isExpired;

  useEffect(() => {
    if (!areRequestsLoaded && !isDisabled) loadWalletConnections();
  }, [areRequestsLoaded, isDisabled]);

  // The card wakes at the next minute mark and at the deadline
  const forceUpdate = useForceUpdate();
  const nextTickSeconds = remainingSeconds % SECONDS_IN_MINUTE || SECONDS_IN_MINUTE;
  useTimeout(forceUpdate, isDisabled ? undefined : nextTickSeconds * MS_IN_SECOND);

  const handleClick = useLastCallback((e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    openWalletAppRequest({ requestId });
  });

  const statusKey = isAccepted ? 'WalletConnectConfirmed'
    : isDeclined ? 'WalletConnectDeclined' : isExpired ? 'WalletConnectExpired' : undefined;
  const appRequestKey = isAccepted ? 'WalletConnectRequestAppProcessed'
    : isDeclined ? 'WalletConnectRequestAppDeclined'
      : isExpired ? 'WalletConnectRequestAppExpired' : 'WalletConnectRequestAppPending';

  return (
    <button type="button" className={styles.root} disabled={isDisabled} onClick={handleClick}>
      <WalletAppIcon name={appName} icon={request?.app.icon} />
      <span className={styles.title}>{appName || lang('WalletConnectApp')}</span>
      <span className={styles.status}>
        {appName ? lang(appRequestKey, { name: appName }) : lang('WalletConnectRequest')}
      </span>
      {(!statusKey || !appName) && (
        <span className={styles.status}>
          {statusKey
            ? lang(statusKey)
            : lang('WalletConnectExpiresIn', { count: remainingMinutes }, { pluralValue: remainingMinutes })}
        </span>
      )}
    </button>
  );
};

export default memo(WalletAppRequest);
