// SPDX-License-Identifier: GPL-3.0-only

import { memo, useState } from '../../../lib/teact/teact';

import type { ApiAsset } from '../../../api/types';

import { cutAssetFraction } from '../../../util/assetAmount';
import buildClassName from '../../../util/buildClassName';
import { formatAssetParts } from '../../../util/localization/format';

import useClickable from '../../../hooks/useClickable';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import AnimatedCounter from '../../common/AnimatedCounter';

import styles from './ExpandableAssetAmount.module.scss';

type OwnProps = {
  value: bigint;
  asset: ApiAsset;
  className?: string;
  fractionClassName?: string;
  withSymbol?: boolean;
  isAnimated?: boolean;
};

const ExpandableAssetAmount = ({
  value, asset, className, fractionClassName, withSymbol, isAnimated,
}: OwnProps) => {
  const lang = useLang();
  const [isExpanded, setIsExpanded] = useState(false);

  const canExpand = cutAssetFraction(value, asset.decimals) !== value;

  const toggleExpanded = useLastCallback((e: React.MouseEvent) => {
    // The amount often sits inside a clickable row
    e.stopPropagation();
    setIsExpanded(!isExpanded);
  });

  const clickableProps = useClickable<HTMLSpanElement>(canExpand ? toggleExpanded : undefined);

  const parts = formatAssetParts(lang, value, asset.decimals, !isExpanded);
  const [whole, fraction] = fractionClassName ? parts : [parts.join('')];

  // Expanding is not a change of the amount, so it starts fresh counters rather than rolling every digit
  const counterKey = isExpanded ? 'expanded' : 'collapsed';

  const amount = (
    <span
      className={buildClassName(canExpand && styles.expandable, className)}
      data-nested-control={canExpand || undefined}
      {...clickableProps}
    >
      {isAnimated ? <AnimatedCounter key={`whole-${counterKey}`} text={whole} /> : whole}
      {fraction && (isAnimated
        ? <AnimatedCounter key={`fraction-${counterKey}`} text={fraction} className={fractionClassName} />
        : <span className={fractionClassName}>{fraction}</span>)}
    </span>
  );

  if (!withSymbol) {
    return amount;
  }

  return lang('AssetAmount', { amount, symbol: asset.symbol }, { withNodes: true });
};

export default memo(ExpandableAssetAmount);
