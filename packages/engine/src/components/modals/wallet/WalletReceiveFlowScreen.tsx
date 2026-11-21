// SPDX-License-Identifier: GPL-3.0-only

import {
  memo, useEffect, useMemo, useState,
} from '../../../lib/teact/teact';
import { getActions } from '../../../global';

import type {
  ApiReceiveTarget, ApiSettlementRail, ApiWalletBalance, ApiWalletError, ApiWalletTransaction,
} from '../../../api/types';

import { buildWalletReceiveKey, WALLET_ERROR_LANG_KEYS, WALLET_RAIL_LANG_KEYS } from '../../../global/helpers/wallet';
import { parseAssetDecimal } from '../../../util/assetAmount';
import { formatMediaDuration } from '../../../util/dates/duration';
import { formatAssetAmount } from '../../../util/localization/format';
import { getServerTime } from '../../../util/serverTime';

import useIntervalForceUpdate from '../../../hooks/schedulers/useIntervalForceUpdate';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Icon from '../../common/icons/Icon';
import Button from '../../ui/Button';
import InputText from '../../ui/InputText';
import Spinner from '../../ui/Spinner';
import WalletAmountInput from './WalletAmountInput';
import WalletBalanceRow from './WalletBalanceRow';
import WalletReceiveScreen from './WalletReceiveScreen';
import Island from '@gili/layout/Island';

import styles from './WalletScreens.module.scss';

type ReceiveRail = Extract<ApiSettlementRail, 'address' | 'invoice'>;

type OwnProps = {
  balances?: ApiWalletBalance[];
  assetId?: string;
  receiveTarget?: { key: string; target?: ApiReceiveTarget; error?: ApiWalletError };
  transactions?: ApiWalletTransaction[];
  // The accent background behind the only address of the wallet
  isOnAccent?: boolean;
  isBuyPending?: boolean;
  onSelectAsset: (assetId: string) => void;
  onBuyClick?: NoneToVoidFunction;
};

const COUNTDOWN_INTERVAL = 1000;

// An address shows at once; an invoice is made for an amount the user may name, then waits until it is paid
const WalletReceiveFlowScreen = ({
  balances, assetId, receiveTarget, transactions, isOnAccent, isBuyPending, onSelectAsset, onBuyClick,
}: OwnProps) => {
  const { loadWalletReceiveTarget, clearWalletReceiveTarget } = getActions();

  const lang = useLang();

  const balance = balances?.find(({ asset }) => asset.id === assetId);
  const rails = useMemo(() => (
    (balance?.rails.filter((rail) => rail !== 'token') ?? []) as ReceiveRail[]
  ), [balance]);
  const [rail, setRail] = useState<ReceiveRail | undefined>();
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');

  const activeRail = rail && rails.includes(rail) ? rail : rails[0];
  const addressKey = assetId && activeRail === 'address' ? buildWalletReceiveKey(assetId, 'address') : undefined;
  const target = receiveTarget?.target;
  const isCurrentTarget = Boolean(target && target.asset.id === assetId && target.rail === activeRail);

  useEffect(() => {
    if (addressKey && receiveTarget?.key !== addressKey) {
      loadWalletReceiveTarget({ assetId: assetId!, rail: 'address' });
    }
  }, [addressKey, assetId, receiveTarget?.key]);

  const settlement = useMemo(() => (
    target?.rail === 'invoice' ? transactions?.find(({ receiveId }) => receiveId === target.id) : undefined
  ), [target, transactions]);

  const isWaiting = Boolean(isCurrentTarget && target!.rail === 'invoice' && !settlement);
  useIntervalForceUpdate(isWaiting && target!.expiresAt ? COUNTDOWN_INTERVAL : undefined);

  const handleCreateInvoice = useLastCallback(() => {
    const value = amount ? parseAssetDecimal(amount, balance!.asset.decimals) : undefined;
    loadWalletReceiveTarget({
      assetId: assetId!, rail: 'invoice', amount: value || undefined, memo: description.trim() || undefined,
    });
  });

  const handleRailChange = useLastCallback((value: ReceiveRail) => {
    setRail(value);
    clearWalletReceiveTarget();
  });

  const handleDescriptionChange = useLastCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setDescription(e.currentTarget.value);
  });

  if (!balance) {
    const receivable = balances?.filter(({ rails: assetRails }) => assetRails.some((item) => item !== 'token'));

    return (
      <div className={styles.screen}>
        <div className={styles.heroNote}>{lang('WalletReceiveChooseAsset')}</div>
        <Island role="group" aria-label={lang('WalletReceiveChooseAsset')}>
          {receivable?.map((item) => (
            <WalletBalanceRow key={item.asset.id} balance={item} onClick={onSelectAsset} />
          ))}
        </Island>
      </div>
    );
  }

  const { asset } = balance;

  function renderTarget() {
    if (settlement) {
      return (
        <div className={styles.hero}>
          <Icon name="check-filled" className={styles.success} />
          <div className={styles.heroValue} dir="auto">{formatAssetAmount(lang, settlement.amount, asset)}</div>
          <div className={styles.heroNote}>{lang('WalletInvoicePaid')}</div>
        </div>
      );
    }

    const secondsLeft = target!.expiresAt !== undefined ? target!.expiresAt - getServerTime() : undefined;
    const isExpired = secondsLeft !== undefined && secondsLeft <= 0;
    const network = asset.network?.name;

    return (
      <>
        <WalletReceiveScreen
          target={target!.target}
          qrData={target!.uri}
          isPlain={!isOnAccent}
          withLogo={isOnAccent}
          isBuyPending={isBuyPending}
          onBuyClick={target!.rail === 'address' ? onBuyClick : undefined}
          note={target!.rail === 'address'
            ? lang(network ? 'WalletReceiveAddressNote' : 'WalletReceiveAddressNoteNoNetwork', {
              symbol: asset.symbol, network,
            })
            : undefined}
        />
        {target!.rail === 'invoice' && (
          <div className={styles.qrNote}>
            {target!.amount !== undefined && formatAssetAmount(lang, target!.amount, asset)}
            {' '}
            {isExpired ? lang('WalletInvoiceExpired')
              : secondsLeft !== undefined ? lang('WalletInvoiceExpiresIn', { time: formatMediaDuration(secondsLeft) })
                : lang('WalletInvoiceWaiting')}
          </div>
        )}
      </>
    );
  }

  return (
    <div className={styles.screen}>
      {rails.length > 1 && (
        <div className={styles.actions}>
          {rails.map((item) => (
            <Button
              key={item}
              className={styles.action}
              pill
              size="smaller"
              color={item === activeRail ? 'primary' : 'translucent'}
              onClick={() => handleRailChange(item)}
            >
              {lang(WALLET_RAIL_LANG_KEYS[item])}
            </Button>
          ))}
        </div>
      )}
      {isCurrentTarget ? renderTarget() : activeRail === 'invoice' ? (
        <>
          <WalletAmountInput value={amount} asset={asset} onChange={setAmount} />
          <div className={styles.heroNote}>{lang('WalletInvoiceAmountHint')}</div>
          <InputText value={description} label={lang('WalletInvoiceMemo')} onChange={handleDescriptionChange} />
          <Button
            className={styles.submit}
            isLoading={Boolean(receiveTarget && !receiveTarget.target && !receiveTarget.error)}
            onClick={handleCreateInvoice}
          >
            {lang('WalletCreateInvoice')}
          </Button>
        </>
      ) : !receiveTarget?.error && (
        <div className={styles.empty}><Spinner /></div>
      )}
      {receiveTarget?.error && <div className={styles.error}>{lang(WALLET_ERROR_LANG_KEYS[receiveTarget.error])}</div>}
    </div>
  );
};

export default memo(WalletReceiveFlowScreen);
