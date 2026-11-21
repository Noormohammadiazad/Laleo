import { memo } from '../../../lib/teact/teact';
import { withGlobal } from '../../../global';

import type { ApiUser, ApiUserStatus } from '../../../api/types';

import { getMainUsername, getUserFullName, getUserStatus } from '../../../global/helpers';
import { selectUser, selectUserStatus } from '../../../global/selectors';
import renderText from '../../common/helpers/renderText';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Avatar from '../../common/Avatar';
import FakeIcon from '../../common/FakeIcon';
import VerifiedIcon from '../../common/VerifiedIcon';
import Control, { ControlBefore, ControlDescription, ControlLabel } from '@gili/layout/Control';
import Interactive from '@gili/layout/Interactive';

import styles from './WalletRecentRecipient.module.scss';

type OwnProps = {
  userId: string;
  // The search can bring a stranger with a familiar name, whom only the username tells apart
  withUsername?: boolean;
  className?: string;
  onSelect?: (userId: string) => void;
};

type StateProps = {
  user?: ApiUser;
  userStatus?: ApiUserStatus;
};

const WalletRecentRecipient = ({
  userId, user, userStatus, withUsername, className, onSelect,
}: OwnProps & StateProps) => {
  const lang = useLang();

  const handleClick = useLastCallback(() => {
    onSelect?.(userId);
  });

  if (!user) return undefined;

  const username = withUsername ? getMainUsername(user) : undefined;
  const name = getUserFullName(lang, user);

  return (
    <Interactive className={className} clickable={Boolean(onSelect)} ripple={Boolean(onSelect)} onClick={handleClick}>
      <Control>
        <ControlBefore>
          <Avatar peer={user} size="medium" />
        </ControlBefore>
        <ControlLabel className={styles.label}>
          {renderText(name)}
          {user.isVerified && <VerifiedIcon />}
          {user.fakeType && <FakeIcon fakeType={user.fakeType} />}
        </ControlLabel>
        <ControlDescription>
          {username ? `@${username}` : getUserStatus(lang, user, userStatus)}
        </ControlDescription>
      </Control>
    </Interactive>
  );
};

export default memo(withGlobal<OwnProps>(
  (global, { userId }): Complete<StateProps> => {
    return {
      user: selectUser(global, userId),
      userStatus: selectUserStatus(global, userId),
    };
  },
)(WalletRecentRecipient));
