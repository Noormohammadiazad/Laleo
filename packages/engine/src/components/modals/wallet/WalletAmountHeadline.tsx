import { memo } from '../../../lib/teact/teact';

import type { ApiAsset } from '../../../api/types';

import buildClassName from '../../../util/buildClassName';

import useLang from '../../../hooks/useLang';

import AnimatedCounter from '../../common/AnimatedCounter';
import ExpandableAssetAmount from './ExpandableAssetAmount';

import styles from './WalletAmountHeadline.module.scss';

type OwnProps = {
  value: bigint;
  asset: ApiAsset;
  sign?: string;
  fiatAmount?: string;
  isPositive?: boolean;
  isAnimated?: boolean;
  className?: string;
};

// The amount in large type under the diamond of a screen, with its value in fiat
const WalletAmountHeadline = ({
  value, asset, sign, fiatAmount, isPositive, isAnimated, className,
}: OwnProps) => {
  const lang = useLang();

  return (
    <>
      <div className={buildClassName(styles.amount, isPositive && styles.positive, className)}>
        {lang('AssetAmount', {
          amount: (
            <span className={styles.value}>
              {sign}
              <ExpandableAssetAmount
                value={value}
                asset={asset}
                fractionClassName={styles.fraction}
                isAnimated={isAnimated}
              />
            </span>
          ),
          symbol: asset.symbol,
        }, { withNodes: true })}
      </div>
      {fiatAmount && <AnimatedCounter text={fiatAmount} isDisabled={!isAnimated} className={styles.fiat} />}
    </>
  );
};

export default memo(WalletAmountHeadline);
