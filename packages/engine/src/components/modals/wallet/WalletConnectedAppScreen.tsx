import { memo } from '../../../lib/teact/teact';

import type { ApiWalletConnection } from '../../../api/types';

import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Button from '../../ui/Button';
import WalletAppIcon from './WalletAppIcon';
import { AllowanceNote, AppHost } from './WalletConnectionScreen';
import WalletNoticeScreen, { WalletNoticeActions } from './WalletNoticeScreen';

import styles from './WalletConnectionScreen.module.scss';

type OwnProps = {
  connection: ApiWalletConnection;
  isBusy?: boolean;
  error?: string;
  onDisconnect: (connectionId: string) => void;
};

const WalletConnectedAppScreen = ({
  connection: { id, app, allowance }, isBusy, error, onDisconnect,
}: OwnProps) => {
  const lang = useLang();

  const name = app.name || lang('WalletConnectApp');

  const handleDisconnect = useLastCallback(() => onDisconnect(id));

  return (
    <WalletNoticeScreen
      sticker={<WalletAppIcon name={name} icon={app.icon} isLarge />}
      title={name}
      subtitle={<AppHost url={app.url} />}
      text={lang(allowance ? 'WalletConnectAllowanceAccess' : 'WalletConnectAppAccess')}
    >
      {allowance && <AllowanceNote allowance={allowance} />}
      {error && <div className={styles.error} role="alert">{error}</div>}
      <WalletNoticeActions>
        <Button pill color="danger" isLoading={isBusy} disabled={isBusy} onClick={handleDisconnect}>
          {lang('WalletDisconnect')}
        </Button>
      </WalletNoticeActions>
    </WalletNoticeScreen>
  );
};

export default memo(WalletConnectedAppScreen);
