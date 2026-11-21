// SPDX-License-Identifier: GPL-3.0-only

import { memo } from '../../../lib/teact/teact';

import type { ApiWalletBalance } from '../../../api/types';

import { formatAssetAmount } from '../../../util/localization/format';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import WalletAssetBadge from './WalletAssetBadge';
import Control, {
  ControlAfter, ControlBefore, ControlDescription, ControlLabel,
} from '@gili/layout/Control';
import Interactive from '@gili/layout/Interactive';

import styles from './WalletScreens.module.scss';

type OwnProps = {
  balance: ApiWalletBalance;
  onClick: (assetId: string) => void;
};

const WalletBalanceRow = ({ balance, onClick }: OwnProps) => {
  const lang = useLang();
  const {
    asset, available, pending, fiatValue,
  } = balance;

  const handleClick = useLastCallback(() => onClick(asset.id));

  return (
    <Interactive clickable ripple onClick={handleClick}>
      <Control>
        <ControlBefore>
          <WalletAssetBadge asset={asset} />
        </ControlBefore>
        <ControlLabel>{asset.name ?? asset.symbol}</ControlLabel>
        <ControlDescription>{asset.network?.name ?? asset.issuer?.name ?? asset.symbol}</ControlDescription>
        <ControlAfter className={styles.amountAfter}>
          <span className={styles.amount} dir="auto">{formatAssetAmount(lang, available, asset, true)}</span>
          {pending ? (
            <span className={styles.amountMuted} dir="auto">
              {lang('WalletPendingAmount', { amount: formatAssetAmount(lang, pending, asset, true) })}
            </span>
          ) : fiatValue && (
            <span className={styles.amountMuted} dir="auto">
              {formatAssetAmount(lang, fiatValue.value, fiatValue.asset)}
            </span>
          )}
        </ControlAfter>
      </Control>
    </Interactive>
  );
};

export default memo(WalletBalanceRow);
