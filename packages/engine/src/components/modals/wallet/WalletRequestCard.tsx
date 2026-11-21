// SPDX-License-Identifier: GPL-3.0-only

import { memo } from '../../../lib/teact/teact';

import type { ApiPaymentRequest } from '../../../api/types';

import { WALLET_RAIL_LANG_KEYS } from '../../../global/helpers/wallet';
import { formatDateTime, secondsToDate } from '../../../util/localization/dateFormat';
import { formatAssetAmount } from '../../../util/localization/format';
import { shortenTarget } from '../../../util/walletTarget';

import useLang from '../../../hooks/useLang';

import WalletAssetBadge from './WalletAssetBadge';
import Control, {
  ControlAfter, ControlBefore, ControlDescription, ControlLabel,
} from '@gili/layout/Control';
import Interactive from '@gili/layout/Interactive';
import Island from '@gili/layout/Island';

import styles from './WalletScreens.module.scss';

type OwnProps = {
  request: ApiPaymentRequest;
};

// What the backend read from the recipient field, before anything is paid or claimed
const WalletRequestCard = ({ request }: OwnProps) => {
  const lang = useLang();
  const {
    rail, asset, target, amount, memo: description, expiresAt, payee,
  } = request;

  return (
    <Island>
      <Interactive>
        <Control>
          <ControlBefore>
            <WalletAssetBadge asset={asset} />
          </ControlBefore>
          <ControlLabel>{payee?.name ?? (asset.name || asset.symbol)}</ControlLabel>
          <ControlDescription className={styles.target}>{shortenTarget(target)}</ControlDescription>
          <ControlAfter className={styles.amountAfter}>
            {amount !== undefined && <span className={styles.amount}>{formatAssetAmount(lang, amount, asset)}</span>}
            <span className={styles.amountMuted}>{lang(WALLET_RAIL_LANG_KEYS[rail])}</span>
          </ControlAfter>
        </Control>
      </Interactive>
      {asset.network && (
        <Interactive>
          <Control>
            <ControlLabel>{asset.network.name}</ControlLabel>
            <ControlDescription>{lang('WalletNetwork')}</ControlDescription>
          </Control>
        </Interactive>
      )}
      {asset.issuer && (
        <Interactive>
          <Control>
            <ControlLabel className={styles.detail}>{asset.issuer.name ?? asset.issuer.id}</ControlLabel>
            <ControlDescription>{lang('WalletIssuer')}</ControlDescription>
          </Control>
        </Interactive>
      )}
      {description && (
        <Interactive>
          <Control>
            <ControlLabel className={styles.detail}>{description}</ControlLabel>
            <ControlDescription>{lang('WalletMemo')}</ControlDescription>
          </Control>
        </Interactive>
      )}
      {expiresAt !== undefined && (
        <Interactive>
          <Control>
            <ControlLabel>
              {formatDateTime(lang, secondsToDate(expiresAt), { date: 'short', time: 'short' })}
            </ControlLabel>
            <ControlDescription>{lang('WalletExpires')}</ControlDescription>
          </Control>
        </Interactive>
      )}
    </Island>
  );
};

export default memo(WalletRequestCard);
