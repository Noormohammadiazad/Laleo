import { memo } from '../../../lib/teact/teact';

import buildClassName from '../../../util/buildClassName';
import {
  getIsAlternateTargetGroup, getTargetGroupSeparator, splitTargetIntoGroups, TARGET_GROUPS_PER_LINE,
} from '../../../util/walletTarget';

import styles from './WalletAddressGroups.module.scss';

type OwnProps = {
  address: string;
  groupsPerLine?: number;
  // Shades alternate like a chessboard, see `getIsAlternateTargetGroup`
  isCheckered?: boolean;
  className?: string;
  mutedClassName?: string;
};

const WalletAddressGroups = ({
  address, groupsPerLine = TARGET_GROUPS_PER_LINE, isCheckered, className, mutedClassName,
}: OwnProps) => {
  const groups = splitTargetIntoGroups(address);

  function getIsMuted(index: number) {
    return isCheckered ? getIsAlternateTargetGroup(index, groupsPerLine) : Boolean(index % 2);
  }

  return (
    <div className={buildClassName(styles.root, className)}>
      {groups.map((group, index) => (
        <span key={index} className={getIsMuted(index) ? (mutedClassName || styles.muted) : undefined}>
          {group}
          {getTargetGroupSeparator(index, groups.length, groupsPerLine)}
        </span>
      ))}
    </div>
  );
};

export default memo(WalletAddressGroups);
