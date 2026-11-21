// SPDX-License-Identifier: GPL-3.0-only

import { memo } from '../../../lib/teact/teact';

import type { ApiAsset } from '../../../api/types';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import styles from './WalletScreens.module.scss';

type OwnProps = {
  // A decimal string with a `.` point, as typed
  value: string;
  asset: ApiAsset;
  isDisabled?: boolean;
  onChange: (value: string) => void;
};

const RE_PARTIAL_DECIMAL = /^\d*(?:\.(\d*))?$/;

// A typed amount keeps no more fraction digits than the asset has, so it never rounds
const WalletAmountInput = ({
  value, asset, isDisabled, onChange,
}: OwnProps) => {
  const lang = useLang();

  const handleChange = useLastCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.currentTarget.value.replace(',', '.').trim();
    const match = next.match(RE_PARTIAL_DECIMAL);
    if (!match || (match[1] && match[1].length > asset.decimals) || (asset.decimals === 0 && next.includes('.'))) {
      e.currentTarget.value = value;
      return;
    }

    onChange(next);
  });

  return (
    <label className={styles.amountField}>
      <input
        className={styles.amountInput}
        value={value}
        inputMode={asset.decimals ? 'decimal' : 'numeric'}
        placeholder="0"
        disabled={isDisabled}
        aria-label={lang('WalletSendAmount')}
        onChange={handleChange}
      />
      <span className={styles.amountSymbol}>{asset.symbol}</span>
    </label>
  );
};

export default memo(WalletAmountInput);
