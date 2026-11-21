import { memo, useEffect, useState } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { ApiAmount } from '../../../api/types';

import { selectCapability, selectWalletBalance, selectWalletCurrency } from '../../../global/selectors';
import { formatAssetInFiat } from '../../../util/localization/format';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Button from '../../ui/Button';
import ExpandableAssetAmount from './ExpandableAssetAmount';
import WalletNoticeScreen, { WalletNoticeActions } from './WalletNoticeScreen';
import Island from '@gili/layout/Island';
import CheckboxField from '@gili/templates/CheckboxField';

import styles from './WalletDisableBackupScreen.module.scss';

type OwnProps = {
  isLoading?: boolean;
  onConfirm: (shouldRotateKey: boolean) => void;
};

type StateProps = {
  canRotateKey?: boolean;
  keyRotationFee?: ApiAmount;
  currency?: string;
  fiatRate?: number;
};

const WalletDisableBackupScreen = ({
  isLoading, canRotateKey, keyRotationFee, currency, fiatRate, onConfirm,
}: OwnProps & StateProps) => {
  const { loadWalletKeyRotationFee } = getActions();

  const lang = useLang();

  const [shouldRotateKey, setShouldRotateKey] = useState(false);

  useEffect(() => {
    if (canRotateKey) loadWalletKeyRotationFee();
  }, [canRotateKey]);

  const handleConfirm = useLastCallback(() => onConfirm(shouldRotateKey));

  const fiatFee = keyRotationFee
    ? formatAssetInFiat(lang, keyRotationFee.value, keyRotationFee.asset, fiatRate, currency) : undefined;

  return (
    <WalletNoticeScreen
      sticker="❗️"
      title={lang('WalletDisableBackupTitle')}
      text={lang(shouldRotateKey ? 'WalletDisableBackupRotateText' : 'WalletDisableBackupText')}
    >
      {canRotateKey && (
        <Island>
          <CheckboxField label={lang('WalletUpdatePhrase')} checked={shouldRotateKey} onChange={setShouldRotateKey} />
        </Island>
      )}
      {shouldRotateKey && (
        <div className={styles.hint}>
          <div>{lang('WalletUpdatePhraseHint')}</div>
          {keyRotationFee && (
            <div>
              {lang('WalletDisableBackupFee', {
                amount: <ExpandableAssetAmount value={keyRotationFee.value} asset={keyRotationFee.asset} withSymbol />,
                fiat: fiatFee ? ` (~${fiatFee})` : '',
              }, { withNodes: true })}
            </div>
          )}
        </div>
      )}
      <WalletNoticeActions>
        <Button color="danger" pill disabled={isLoading} isLoading={isLoading} onClick={handleConfirm}>
          {lang('WalletDisableBackupConfirm')}
        </Button>
      </WalletNoticeActions>
    </WalletNoticeScreen>
  );
};

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => {
    const keyRotationFee = global.wallet?.keyRotationFee;

    return {
      canRotateKey: selectCapability(global, 'wallet.keyRotation'),
      keyRotationFee,
      currency: selectWalletCurrency(global),
      fiatRate: keyRotationFee && selectWalletBalance(global, keyRotationFee.asset.id)?.fiatRate,
    };
  },
)(WalletDisableBackupScreen));
