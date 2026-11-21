// SPDX-License-Identifier: GPL-3.0-only

import { memo, useState } from '../../../lib/teact/teact';
import { getActions } from '../../../global';

import type { ApiWalletBalance } from '../../../api/types';
import type { TabState } from '../../../global/types';

import { WALLET_ERROR_LANG_KEYS } from '../../../global/helpers/wallet';
import { parseAssetDecimal } from '../../../util/assetAmount';
import { formatAssetAmount } from '../../../util/localization/format';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Button from '../../ui/Button';
import InputText from '../../ui/InputText';
import WalletAmountInput from './WalletAmountInput';

import styles from './WalletScreens.module.scss';

type OwnProps = {
  balance: ApiWalletBalance;
  walletTransfer?: TabState['walletTransfer'];
};

// Takes an amount off the balance as a bearer token, which the user then hands to anyone
const WalletIssueTokenScreen = ({ balance, walletTransfer }: OwnProps) => {
  const { issueWalletToken } = getActions();

  const lang = useLang();
  const { asset, available } = balance;

  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');

  const amount = parseAssetDecimal(amountText, asset.decimals) ?? 0n;
  const isOverBalance = amount > available;

  const handleNoteChange = useLastCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setNote(e.currentTarget.value);
  });

  const handleSubmit = useLastCallback(() => {
    issueWalletToken({ assetId: asset.id, amount, memo: note.trim() || undefined });
  });

  const errorKey = walletTransfer?.status === 'error' && walletTransfer.error
    ? WALLET_ERROR_LANG_KEYS[walletTransfer.error]
    : isOverBalance ? WALLET_ERROR_LANG_KEYS.INSUFFICIENT_FUNDS : undefined;

  return (
    <div className={styles.screen}>
      <div className={styles.heroNote}>{lang('WalletIssueTokenText')}</div>
      <WalletAmountInput value={amountText} asset={asset} onChange={setAmountText} />
      <div className={styles.heroNote}>
        {lang('WalletSendBalance', { amount: formatAssetAmount(lang, available, asset) })}
      </div>
      <InputText value={note} label={lang('WalletSendMemo')} onChange={handleNoteChange} />
      {errorKey && <div className={styles.error}>{lang(errorKey)}</div>}
      <Button
        className={styles.submit}
        disabled={!amount || isOverBalance}
        isLoading={walletTransfer?.status === 'pending'}
        onClick={handleSubmit}
      >
        {lang('WalletIssueTokenButton', { amount: formatAssetAmount(lang, amount, asset) })}
      </Button>
    </div>
  );
};

export default memo(WalletIssueTokenScreen);
