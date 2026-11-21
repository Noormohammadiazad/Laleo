import { memo } from '../../../lib/teact/teact';
import { withGlobal } from '../../../global';

import type { ApiWalletBalance } from '../../../api/types';
import type { IconName } from '../../../types/icons';
import type { RegularLangKey } from '../../../types/language';

import { selectWalletCurrency, selectWalletMainBalance } from '../../../global/selectors';
import { formatAssetInFiat } from '../../../util/localization/format';

import useLang from '../../../hooks/useLang';

import Icon from '../../common/icons/Icon';
import Button from '../../ui/Button';
import ParticlesHeader from '../common/ParticlesHeader';
import Control, { ControlBefore, ControlDescription, ControlLabel } from '@gili/layout/Control';

import styles from './WalletIntroScreen.module.scss';

type OwnProps = {
  onDone: NoneToVoidFunction;
};

type StateProps = {
  balance?: ApiWalletBalance;
  currency?: string;
};

const TIPS: [IconName, RegularLangKey, RegularLangKey][] = [
  ['send', 'WalletIntroSendTitle', 'WalletIntroSendText'],
  ['trade', 'WalletIntroTradeTitle', 'WalletIntroTradeText'],
  ['cash-circle', 'WalletIntroStoreTitle', 'WalletIntroStoreText'],
];

const WalletIntroScreen = ({ balance, currency, onDone }: OwnProps & StateProps) => {
  const lang = useLang();

  const rate = balance?.fiatRate
    ? formatAssetInFiat(lang, 10n ** BigInt(balance.asset.decimals), balance.asset, balance.fiatRate, currency)
    : undefined;
  const description = (
    <>
      {rate && <div>{lang('WalletIntroRate', { symbol: balance!.asset.symbol, rate })}</div>}
      <div>{lang('WalletIntroYouCan')}</div>
    </>
  );

  return (
    <div className={styles.root}>
      <ParticlesHeader
        model="diamond-3d"
        color="blue"
        title={lang('WalletIntroTitle')}
        description={description}
        className={styles.header}
      />
      <div className={styles.tips}>
        {TIPS.map(([icon, titleKey, textKey]) => (
          <Control key={titleKey} className={styles.tip}>
            <ControlBefore className={styles.tipIcon}>
              <Icon name={icon} />
            </ControlBefore>
            <ControlLabel>{lang(titleKey)}</ControlLabel>
            <ControlDescription>
              {lang(textKey, undefined, { withNodes: true, renderTextFilters: ['br'] })}
            </ControlDescription>
          </Control>
        ))}
      </div>
      <Button className={styles.button} pill onClick={onDone}>{lang('WalletHowItWorksDone')}</Button>
    </div>
  );
};

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => {
    return {
      balance: selectWalletMainBalance(global),
      currency: selectWalletCurrency(global),
    };
  },
)(WalletIntroScreen));
