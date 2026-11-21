// SPDX-License-Identifier: GPL-3.0-only

import { memo } from '../../../lib/teact/teact';

import type { ApiAsset } from '../../../api/types';

import buildClassName from '../../../util/buildClassName';

import styles from './WalletScreens.module.scss';

type OwnProps = {
  asset: ApiAsset;
  className?: string;
};

const SYMBOL_LENGTH = 4;
const HUE_COUNT = 360;
const HASH_MULTIPLIER = 31;

// Assets carry no artwork, so each gets a color of its own from its id
const WalletAssetBadge = ({ asset, className }: OwnProps) => {
  return (
    <div
      className={buildClassName(styles.badge, className)}
      style={`--badge-hue: ${getHue(asset.id)}`}
      aria-hidden
    >
      {asset.symbol.slice(0, SYMBOL_LENGTH)}
    </div>
  );
};

function getHue(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * HASH_MULTIPLIER + id.charCodeAt(i)) % HUE_COUNT;
  }

  return hash;
}

export default memo(WalletAssetBadge);
