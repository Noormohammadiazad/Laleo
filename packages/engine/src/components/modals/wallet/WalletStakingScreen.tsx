import { memo, useMemo, useRef } from '../../../lib/teact/teact';
import { withGlobal } from '../../../global';

import type { ApiWalletStakingInfo } from '../../../api/types';

import { selectWalletBalance, selectWalletCurrency, selectWalletStaking } from '../../../global/selectors';
import buildClassName from '../../../util/buildClassName';
import { formatAssetInFiat } from '../../../util/localization/format';
import { formatStakingRate } from './helpers/staking';

import useCurrentOrPrev from '../../../hooks/useCurrentOrPrev';
import useLang from '../../../hooks/useLang';

import AnimatedCounter from '../../common/AnimatedCounter';
import Button from '../../ui/Button';
import Spinner from '../../ui/Spinner';
import TableInfo, { type TableData } from '../common/TableInfo';
import ExpandableAssetAmount from './ExpandableAssetAmount';
import WalletThrowableDiamond from './WalletThrowableDiamond';

import styles from './WalletStakingScreen.module.scss';

type OwnProps = {
  onStake: NoneToVoidFunction;
  onUnstake: NoneToVoidFunction;
};

type StateProps = {
  staking?: ApiWalletStakingInfo;
  currency?: string;
  // The price of one major unit in `currency`
  fiatRate?: number;
};

const WalletStakingScreen = ({
  staking, currency, fiatRate, onStake, onUnstake,
}: OwnProps & StateProps) => {
  const lang = useLang();

  const rootRef = useRef<HTMLDivElement>();

  // A failed refresh drops the position, and the screen keeps showing the last one
  const shownStaking = useCurrentOrPrev(staking, true);

  const tableData = useMemo<TableData | undefined>(() => {
    if (!shownStaking) return undefined;

    const { asset, staked, apr } = shownStaking;
    const fiatStaked = formatAssetInFiat(lang, staked, asset, fiatRate, currency);

    return [
      [
        lang('WalletStakingStakedLabel'),
        <span className={styles.staked}>
          <ExpandableAssetAmount value={staked} asset={asset} className={styles.stakedAmount} withSymbol isAnimated />
          {fiatStaked && <AnimatedCounter text={`≈ ${fiatStaked}`} className={styles.fiat} />}
        </span>,
      ],
      [lang('WalletStakingRate'), lang('WalletStakingRateValue', { percent: formatStakingRate(apr) })],
    ];
  }, [shownStaking, fiatRate, currency, lang]);

  if (!shownStaking) {
    return (
      <div className={styles.loading}>
        <Spinner />
      </div>
    );
  }

  const { staked, isHalted, areDepositsClosed } = shownStaking;
  const noticeKey = isHalted ? 'WalletStakingHaltedNotice'
    : areDepositsClosed ? 'WalletStakingDepositsClosedNotice' : undefined;

  return (
    <div ref={rootRef} className={styles.root}>
      <WalletThrowableDiamond blockRef={rootRef} />
      <div className={styles.title}>{lang('WalletStakingYourStake')}</div>
      <TableInfo tableData={tableData} className={styles.table} />
      {noticeKey && <div className={styles.notice}>{lang(noticeKey)}</div>}
      <div className={styles.actions}>
        <Button
          className={buildClassName(styles.action, styles.unstake)}
          pill
          fluid
          iconName="remove-filled"
          iconClassName={styles.actionIcon}
          disabled={isHalted || !staked}
          onClick={onUnstake}
        >
          {lang('WalletStakingUnstake')}
        </Button>
        <Button
          className={styles.action}
          pill
          fluid
          iconName="add-filled"
          iconClassName={styles.actionIcon}
          disabled={isHalted || areDepositsClosed}
          onClick={onStake}
        >
          {lang('WalletStakingStakeMore')}
        </Button>
      </div>
    </div>
  );
};

export default memo(withGlobal<OwnProps>(
  (global): Complete<StateProps> => {
    const staking = selectWalletStaking(global);

    return {
      staking,
      currency: selectWalletCurrency(global),
      fiatRate: staking && selectWalletBalance(global, staking.asset.id)?.fiatRate,
    };
  },
)(WalletStakingScreen));
