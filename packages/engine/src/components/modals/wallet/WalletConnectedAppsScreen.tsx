import { memo, useEffect, useState } from '../../../lib/teact/teact';
import { getActions, withGlobal } from '../../../global';

import type { ApiConnectedApp, ApiWalletAppRequest, ApiWalletConnection } from '../../../api/types';
import type { TabState } from '../../../global/types';

import { WALLET_ERROR_LANG_KEYS } from '../../../global/helpers/wallet';
import { selectTabState } from '../../../global/selectors';

import useFlag from '../../../hooks/useFlag';
import useLang from '../../../hooks/useLang';
import useLastCallback from '../../../hooks/useLastCallback';

import Button from '../../ui/Button';
import ConfirmDialog from '../../ui/ConfirmDialog';
import InputText from '../../ui/InputText';
import Spinner from '../../ui/Spinner';
import Transition from '../../ui/Transition';
import WalletAppIcon from './WalletAppIcon';
import { getHost } from './WalletConnectionScreen';
import WalletNoticeScreen from './WalletNoticeScreen';
import Control, {
  ControlBefore, ControlDescription, ControlIcon, ControlLabel,
} from '@gili/layout/Control';
import Interactive from '@gili/layout/Interactive';
import Island, { IslandDescription, IslandTitle } from '@gili/layout/Island';

import styles from './WalletConnectionScreen.module.scss';

type OwnProps = {
  onOpen: (connectionId: string) => void;
  onOpenRequest: (requestId: string) => void;
  onDisconnect: (connectionIds: string[]) => void;
  onLink: (uri: string) => void;
  onIssue: (name: string) => void;
};

type StateProps = {
  connections?: ApiWalletConnection[];
  requests?: ApiWalletAppRequest[];
  hasError?: boolean;
  canLink?: boolean;
  canIssue?: boolean;
  flow?: TabState['walletConnection'];
};

type AppRowOwnProps = {
  id: string;
  app: ApiConnectedApp;
  description?: string;
  onClick: (id: string) => void;
};

enum ContentKey {
  Loading,
  List,
  Empty,
}

const MAX_NAME_LENGTH = 64;

const WalletConnectedAppsScreen = ({
  connections, requests, hasError, canLink, canIssue, flow, onOpen, onOpenRequest, onDisconnect, onLink, onIssue,
}: OwnProps & StateProps) => {
  const { loadWalletConnections } = getActions();

  const lang = useLang();

  const [isDisconnectAllOpen, openDisconnectAll, closeDisconnectAll] = useFlag();
  // Which of the two text dialogs is open: the link of an app, or a name for a link of the wallet's own
  const [prompt, setPrompt] = useState<'link' | 'issue' | undefined>();
  const [promptText, setPromptText] = useState('');

  useEffect(() => {
    loadWalletConnections();
  }, []);

  const handleRetry = useLastCallback(() => {
    loadWalletConnections();
  });

  const handleDisconnectAll = useLastCallback(() => {
    closeDisconnectAll();
    onDisconnect(connections!.map(({ id }) => id));
  });

  const handleLinkOpen = useLastCallback(() => {
    setPromptText('');
    setPrompt('link');
  });

  const handleIssueOpen = useLastCallback(() => {
    setPromptText('');
    setPrompt('issue');
  });

  const handlePromptClose = useLastCallback(() => {
    setPrompt(undefined);
  });

  const handlePromptChange = useLastCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setPromptText(e.target.value);
  });

  const handlePromptConfirm = useLastCallback(() => {
    const text = promptText.trim();
    if (!text) return;

    setPrompt(undefined);
    if (prompt === 'link') {
      onLink(text);
    } else {
      onIssue(text);
    }
  });

  const isBusy = flow?.status === 'pending';

  // A refresh, such as the one after a disconnect, keeps the current content on screen
  const isUnknown = !connections && !hasError;
  const isEmpty = Boolean(connections) && !hasError && !connections.length && !requests?.length;
  const contentKey = isUnknown ? ContentKey.Loading : isEmpty ? ContentKey.Empty : ContentKey.List;

  function renderContent() {
    if (isUnknown) {
      return (
        <div className={styles.loading}>
          <Spinner />
        </div>
      );
    }

    if (isEmpty) {
      return (
        <WalletNoticeScreen sticker="🔗" title={lang('WalletConnectEmpty')} text={lang('WalletConnectAccess')}>
          {renderAddRows()}
        </WalletNoticeScreen>
      );
    }

    return renderList();
  }

  function renderAddRows() {
    if (!canLink && !canIssue) return undefined;

    return (
      <Island>
        {canLink && (
          <Interactive clickable ripple disabled={isBusy} onClick={handleLinkOpen}>
            <Control>
              <ControlIcon iconName="link" backgroundColor="var(--color-primary)" />
              <ControlLabel>{lang('WalletConnectLink')}</ControlLabel>
            </Control>
          </Interactive>
        )}
        {canIssue && (
          <Interactive clickable ripple disabled={isBusy} onClick={handleIssueOpen}>
            <Control>
              <ControlIcon iconName="add" backgroundColor="var(--color-primary)" />
              <ControlLabel>{lang('WalletConnectIssue')}</ControlLabel>
            </Control>
          </Interactive>
        )}
      </Island>
    );
  }

  function renderList() {
    return (
      <div className={styles.root}>
        {hasError && (
          <Button pill onClick={handleRetry}>{lang('WalletConnectRetry')}</Button>
        )}
        {renderAddRows()}
        {Boolean(requests?.length) && (
          <>
            <IslandTitle>{lang('WalletConnectRequests')}</IslandTitle>
            <Island>
              {requests.map(({ id, app }) => (
                <AppRow key={id} id={id} app={app} description={lang('WalletConnectRequest')} onClick={onOpenRequest} />
              ))}
            </Island>
          </>
        )}
        {Boolean(connections?.length) && (
          <>
            <IslandTitle>{lang('WalletConnectActive')}</IslandTitle>
            <Island>
              <Interactive clickable ripple disabled={isBusy} onClick={openDisconnectAll}>
                <Control>
                  <ControlIcon iconName="hand-stop" backgroundColor="var(--color-error)" />
                  <ControlLabel className={styles.dangerLabel}>{lang('WalletDisconnectAll')}</ControlLabel>
                </Control>
              </Interactive>
              {connections.map(({ id, app }) => (
                <AppRow key={id} id={id} app={app} description={getHost(app.url)} onClick={onOpen} />
              ))}
            </Island>
          </>
        )}
        <IslandDescription>{lang('WalletConnectAccess')}</IslandDescription>
        {flow?.error && !flow.isReview && (
          <div className={styles.error} role="alert">{lang(WALLET_ERROR_LANG_KEYS[flow.error])}</div>
        )}
      </div>
    );
  }

  return (
    <>
      <Transition name="fade" activeKey={contentKey} shouldCleanup className={styles.stateTransition}>
        {renderContent()}
      </Transition>
      <ConfirmDialog
        isOpen={isDisconnectAllOpen}
        title={lang('WalletDisconnectAllTitle')}
        text={lang('WalletDisconnectAllText')}
        confirmLabel={lang('WalletDisconnectAllConfirm')}
        confirmIsDestructive
        confirmHandler={handleDisconnectAll}
        onClose={closeDisconnectAll}
      />
      <ConfirmDialog
        isOpen={prompt === 'link'}
        title={lang('WalletConnectLink')}
        text={lang('WalletConnectLinkText')}
        confirmLabel={lang('WalletSendContinue')}
        isConfirmDisabled={!promptText.trim()}
        confirmHandler={handlePromptConfirm}
        onClose={handlePromptClose}
      >
        <InputText
          label={lang('WalletConnectLinkLabel')}
          value={promptText}
          onChange={handlePromptChange}
          teactExperimentControlled
        />
      </ConfirmDialog>
      <ConfirmDialog
        isOpen={prompt === 'issue'}
        title={lang('WalletConnectIssue')}
        text={lang('WalletConnectIssueText')}
        confirmLabel={lang('WalletSendContinue')}
        isConfirmDisabled={!promptText.trim()}
        confirmHandler={handlePromptConfirm}
        onClose={handlePromptClose}
      >
        <InputText
          label={lang('WalletConnectIssueLabel')}
          value={promptText}
          maxLength={MAX_NAME_LENGTH}
          onChange={handlePromptChange}
          teactExperimentControlled
        />
      </ConfirmDialog>
    </>
  );
};

const AppRow = memo(({
  id, app, description, onClick,
}: AppRowOwnProps) => {
  const lang = useLang();

  const handleClick = useLastCallback(() => onClick(id));

  const name = app.name || lang('WalletConnectApp');

  return (
    <Interactive clickable ripple onClick={handleClick}>
      <Control>
        <ControlBefore>
          <WalletAppIcon name={name} icon={app.icon} />
        </ControlBefore>
        <ControlLabel>{name}</ControlLabel>
        <ControlDescription>{description}</ControlDescription>
      </Control>
    </Interactive>
  );
});

export default memo(withGlobal<OwnProps>((global): Complete<StateProps> => ({
  connections: global.wallet?.connections,
  requests: global.wallet?.appRequests,
  hasError: global.wallet?.hasConnectionsError,
  canLink: Boolean(global.capabilities?.links.connectionSchemes.length),
  canIssue: global.capabilities?.canIssueWalletConnections,
  flow: selectTabState(global).walletConnection,
}))(WalletConnectedAppsScreen));
