// SPDX-License-Identifier: GPL-3.0-only

import { useEffect, useRef, useState } from '../../../lib/teact/teact';
import { getActions } from '../../../global';

import type { ApiWalletCredentials } from '../../../api/types';
import type { TabState } from '../../../global/types';
import type useWalletCredentials from './useWalletCredentials';
import type useWalletNavigation from './useWalletNavigation';
import { WalletScreen } from './types';

import useLastCallback from '../../../hooks/useLastCallback';

type Options = {
  navigation: ReturnType<typeof useWalletNavigation>;
  credentials: ReturnType<typeof useWalletCredentials>;
  walletConnection?: TabState['walletConnection'];
};

// The connected apps, and what they ask the user to approve
export default function useWalletConnectionFlows({ navigation, credentials, walletConnection }: Options) {
  const {
    openWalletConnection, openWalletAppRequest, unlockWalletAppRequest, respondWalletConnection,
    issueWalletConnection, disconnectWalletApps, clearWalletConnection, closeWalletModal,
  } = getActions();

  const {
    screen, stack, push, back,
  } = navigation;
  const { intent: credentialIntent, drop: dropCredentials } = credentials;

  const [selectedConnectionId, setSelectedConnectionId] = useState<string | undefined>();
  const hasSubmittedRef = useRef(false);
  const flowBeforeScreenRef = useRef<typeof walletConnection>();

  const handleOpenList = useLastCallback(() => {
    clearWalletConnection();
    push(WalletScreen.ConnectedApps);
  });

  const handleOpenApp = useLastCallback((connectionId: string) => {
    // A flow finished on the list, such as a new connection, would send the app screen straight back.
    // The store clears it only after a running animation, so the screen also has to know which one to ignore.
    flowBeforeScreenRef.current = walletConnection;
    clearWalletConnection();
    setSelectedConnectionId(connectionId);
    push(WalletScreen.ConnectedApp);
  });

  const handleOpenRequest = useLastCallback((requestId: string) => {
    openWalletAppRequest({ requestId });
  });

  const handleLink = useLastCallback((uri: string) => {
    openWalletConnection({ uri });
  });

  function submit(isSigning: boolean, run: (entered: ApiWalletCredentials) => void) {
    credentials.ask({
      intent: 'connection',
      isSigning,
      run: (entered) => {
        hasSubmittedRef.current = true;
        run(entered);
      },
    });
  }

  const handleUnlock = useLastCallback(() => {
    submit(false, (entered) => unlockWalletAppRequest(entered));
  });

  const handleConfirm = useLastCallback(() => {
    const { proposal } = walletConnection!;
    // A plain connection signs nothing; a sign-in, an allowance and every request do
    submit(!proposal || Boolean(proposal.isSignInRequested || proposal.allowance), (entered) => {
      respondWalletConnection(entered);
    });
  });

  const handleDecline = useLastCallback(() => {
    // A refused app loses nothing, so the refusal costs the user no passcode
    if (walletConnection!.proposal) {
      respondWalletConnection({ isDeclined: true });
      return;
    }

    submit(false, (entered) => respondWalletConnection({ ...entered, isDeclined: true }));
  });

  const handleIssue = useLastCallback((name: string) => {
    submit(true, (entered) => issueWalletConnection({ name, ...entered }));
  });

  const handleDisconnect = useLastCallback((connectionIds: string[]) => {
    submit(false, (entered) => disconnectWalletApps({ connectionIds, ...entered }));
  });

  const handleDisconnectApp = useLastCallback((connectionId: string) => {
    handleDisconnect([connectionId]);
  });

  const handleBack = useLastCallback(() => {
    if (screen === WalletScreen.Connection) clearWalletConnection();
  });

  const reset = useLastCallback(() => {
    setSelectedConnectionId(undefined);
    clearWalletConnection();
  });

  // A request that arrives while the wallet is open shows over the current screen
  const isReviewing = Boolean(walletConnection?.isReview && walletConnection.status !== 'done');

  useEffect(() => {
    if (isReviewing && !stack.includes(WalletScreen.Connection)) push(WalletScreen.Connection);
  }, [isReviewing, stack, push]);

  // The finished flow stays while the screen slides away, so its button keeps the spinner
  const isDone = walletConnection?.status === 'done';

  useEffect(() => {
    if (!isDone || walletConnection === flowBeforeScreenRef.current
      || (screen !== WalletScreen.ConnectedApp && screen !== WalletScreen.Connection)) {
      return;
    }

    if (stack.length > 1) {
      back();
    } else {
      closeWalletModal();
    }
  }, [isDone, walletConnection, screen, stack, back]);

  useEffect(() => {
    if (!hasSubmittedRef.current || !walletConnection || walletConnection.status === 'pending') return;

    hasSubmittedRef.current = false;

    // A missing password opens its own screen, and a refused passcode is corrected on its screen
    if (walletConnection.status === 'error' || credentialIntent !== 'connection'
      || (screen !== WalletScreen.Passcode && screen !== WalletScreen.Password)) {
      return;
    }

    dropCredentials();
    back();
  }, [credentialIntent, screen, walletConnection, dropCredentials, back]);

  return {
    selectedConnectionId,
    handleOpenList,
    handleOpenApp,
    handleOpenRequest,
    handleLink,
    handleUnlock,
    handleConfirm,
    handleDecline,
    handleIssue,
    handleDisconnect,
    handleDisconnectApp,
    handleBack,
    reset,
  };
}
