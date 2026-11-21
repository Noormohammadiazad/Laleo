// SPDX-License-Identifier: GPL-3.0-only

import { memo, useMemo } from '../../../lib/teact/teact';
import { getActions } from '../../../global';

import type { ApiWalletBalance, ApiWalletTransaction } from '../../../api/types';

import { WALLET_RAIL_LANG_KEYS } from '../../../global/helpers/wallet';
import { formatAssetAmount } from '../../../util/localization/format';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Button from '../../ui/Button';
import WalletAssetBadge from './WalletAssetBadge';
import WalletTransactionItem from './WalletTransactionItem';
import Control, { ControlDescription, ControlLabel } from '@gili/layout/Control';
import Interactive from '@gili/layout/Interactive';
import Island, { IslandTitle } from '@gili/layout/Island';

import styles from './WalletScreens.module.scss';

type OwnProps = {
  balance: ApiWalletBalance;
  transactions?: ApiWalletTransaction[];
  onSend: NoneToVoidFunction;
  onReceive: NoneToVoidFunction;
  onIssueToken: NoneToVoidFunction;
  onTransactionClick: (transaction: ApiWalletTransaction) => void;
};

// One asset: its balance, where it lives, what it can do and its history
const WalletAssetScreen = ({
  balance, transactions, onSend, onReceive, onIssueToken, onTransactionClick,
}: OwnProps) => {
  const { openUrl } = getActions();

  const lang = useLang();
  const {
    asset, available, pending, rails, fiatValue,
  } = balance;
  const { issuer, network } = asset;

  const assetTransactions = useMemo(() => (
    transactions?.filter((transaction) => transaction.asset.id === asset.id)
  ), [transactions, asset.id]);

  const canReceive = rails.includes('address') || rails.includes('invoice');
  const canIssueToken = rails.includes('token');

  const handleIssuerClick = useLastCallback(() => {
    openUrl({ url: issuer!.url! });
  });

  return (
    <div className={styles.screen}>
      <div className={styles.hero}>
        <WalletAssetBadge asset={asset} />
        <div className={styles.heroValue} dir="auto">{formatAssetAmount(lang, available, asset)}</div>
        {fiatValue && (
          <div className={styles.heroNote} dir="auto">{formatAssetAmount(lang, fiatValue.value, fiatValue.asset)}</div>
        )}
        {Boolean(pending) && (
          <div className={styles.heroNote}>
            {lang('WalletPendingAmount', { amount: formatAssetAmount(lang, pending, asset) })}
          </div>
        )}
      </div>
      <div className={styles.actions}>
        <Button className={styles.action} pill iconName="arrow-up-circle-filled" onClick={onSend}>
          {lang('WalletSend')}
        </Button>
        {canReceive && (
          <Button className={styles.action} pill iconName="arrow-down-circle" onClick={onReceive}>
            {lang('WalletReceive')}
          </Button>
        )}
        {canIssueToken && (
          <Button className={styles.action} pill iconName="link" onClick={onIssueToken}>
            {lang('WalletIssueToken')}
          </Button>
        )}
      </div>
      <Island>
        {network && (
          <Interactive>
            <Control>
              <ControlLabel>{network.name}</ControlLabel>
              <ControlDescription>{lang('WalletNetwork')}</ControlDescription>
            </Control>
          </Interactive>
        )}
        {issuer && (
          <Interactive clickable={Boolean(issuer.url)} ripple={Boolean(issuer.url)} onClick={handleIssuerClick}>
            <Control>
              <ControlLabel className={styles.detail}>{issuer.name ?? issuer.id}</ControlLabel>
              <ControlDescription>{lang('WalletIssuer')}</ControlDescription>
            </Control>
          </Interactive>
        )}
        <Interactive>
          <Control>
            <ControlLabel>{lang.conjunction(rails.map((rail) => lang(WALLET_RAIL_LANG_KEYS[rail])))}</ControlLabel>
            <ControlDescription>{lang('WalletRails')}</ControlDescription>
          </Control>
        </Interactive>
      </Island>
      <IslandTitle>{lang('WalletTabTransactions')}</IslandTitle>
      <Island>
        {assetTransactions?.length ? assetTransactions.map((transaction) => (
          <WalletTransactionItem key={transaction.id} transaction={transaction} onClick={onTransactionClick} />
        )) : (
          <div className={styles.empty}>{lang('WalletNoTransactions')}</div>
        )}
      </Island>
    </div>
  );
};

export default memo(WalletAssetScreen);
