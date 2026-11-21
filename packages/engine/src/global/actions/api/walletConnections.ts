// SPDX-License-Identifier: GPL-3.0-only

import type { ApiWalletResult } from '../../../api/types';
import type { TabState } from '../../types';

import { getCurrentTabId } from '../../../util/establishMultitabRole';
import { pause } from '../../../util/schedulers';
import { callApi } from '../../../api/engine';
import {
  addActionHandler, getActions, getGlobal, setGlobal,
} from '../../index';
import { updateTabState } from '../../reducers/tabs';
import {
  finishWalletConnection, removeWalletAppRequest, updateWallet, updateWalletConnections,
} from '../../reducers/wallet';
import { selectCapability, selectTabState } from '../../selectors';
import { runWithPasscode, splitWalletResult } from './wallet';

type Flow = NonNullable<TabState['walletConnection']>;

// The backend may ask the app who it is, and the app may never answer
const LINK_TIMEOUT_MS = 30000;

addActionHandler('loadWalletConnections', async (global): Promise<void> => {
  if (!selectCapability(global, 'wallet.connections') || global.wallet?.isLoadingConnections) return;

  global = updateWallet(global, { isLoadingConnections: true, hasConnectionsError: undefined });
  setGlobal(global);

  const result = await callApi('fetchWalletConnections').catch(() => undefined);

  global = getGlobal();
  global = result ? updateWalletConnections(global, result.connections, result.requests)
    : updateWallet(global, { hasConnectionsError: true });
  global = updateWallet(global, { isLoadingConnections: undefined });
  setGlobal(global);
});

addActionHandler('openWalletConnection', async (global, actions, payload): Promise<void> => {
  const { uri, tabId = getCurrentTabId() } = payload;
  const pending = startReview(tabId);
  if (!pending) return;

  const { value: proposal, error } = splitWalletResult(await Promise.race([
    callApi('openWalletConnectionLink', { uri }).catch(() => undefined),
    pause(LINK_TIMEOUT_MS).then(() => undefined),
  ]), 'value');

  finishFlow(tabId, pending, error ? { status: 'error', error } : { status: 'ready', proposal });
});

addActionHandler('openWalletAppRequest', async (global, actions, payload): Promise<void> => {
  const { requestId, tabId = getCurrentTabId() } = payload;
  const pending = startReview(tabId);
  if (!pending) return;

  let request = global.wallet?.appRequests?.find(({ id }) => id === requestId);
  if (!request) {
    const result = await callApi('fetchWalletConnections').catch(() => undefined);
    request = result?.requests.find(({ id }) => id === requestId);
    if (!result) {
      finishFlow(tabId, pending, { status: 'error', error: 'FAILED' });
      return;
    }
  }

  finishFlow(tabId, pending, request ? { status: 'ready', request } : { status: 'error', error: 'NOT_FOUND' });
});

addActionHandler('unlockWalletAppRequest', async (global, actions, payload): Promise<void> => {
  const { password, passcode, tabId = getCurrentTabId() } = payload;
  const flow = selectTabState(global, tabId).walletConnection;
  if (!flow?.request || getIsFlowBusy(flow)) return;

  const pending = startFlow(tabId, { ...flow, error: undefined });
  const credentials = { password, passcode };
  const requestId = flow.request.id;
  const { value: request, error } = splitWalletResult(await runWithPasscode(credentials, () => (
    callApi('unlockWalletAppRequest', { requestId, ...credentials })
  )), 'value');

  finishFlow(tabId, pending, error ? { status: 'error', error } : { status: 'ready', request });
});

addActionHandler('respondWalletConnection', async (global, actions, payload): Promise<void> => {
  const {
    isDeclined, password, passcode, tabId = getCurrentTabId(),
  } = payload;
  const flow = selectTabState(global, tabId).walletConnection;
  if (!flow || getIsFlowBusy(flow)) return;

  const { proposal, request } = flow;
  if (!proposal && !request) return;

  const pending = startFlow(tabId, { ...flow, error: undefined, isDeclining: isDeclined || undefined });
  const credentials = { password, passcode };
  const isApproved = !isDeclined;
  const { error } = splitWalletResult(await runWithPasscode(credentials, (): Promise<
    ApiWalletResult<object> | undefined
  > => (
    proposal
      ? callApi('respondWalletConnection', { proposalId: proposal.id, isApproved, ...credentials })
      : callApi('respondWalletAppRequest', { requestId: request!.id, isApproved, ...credentials })
  )), 'value');

  if (error) {
    finishFlow(tabId, pending, { status: 'error', error });
    return;
  }

  global = getGlobal();
  if (request) global = removeWalletAppRequest(global, request.id);
  setGlobal(global);
  finishFlow(tabId, pending, { status: 'done' });

  const name = (proposal ?? request)!.app.name;
  if (name && (request || isApproved)) {
    // The toast goes to the page, not into the closing dialog
    actions.showNotification({
      containerSelector: '#portals',
      message: {
        key: proposal ? 'WalletConnectSuccess'
          : isApproved ? 'WalletConnectRequestAppProcessed' : 'WalletConnectRequestAppDeclined',
        variables: { name },
      },
      tabId,
    });
  }

  actions.loadWalletConnections();
});

addActionHandler('issueWalletConnection', async (global, actions, payload): Promise<void> => {
  const {
    name, password, passcode, tabId = getCurrentTabId(),
  } = payload;
  if (getIsFlowBusy(selectTabState(global, tabId).walletConnection)) return;

  const pending = startFlow(tabId, {});
  const credentials = { password, passcode };
  const { value, error } = splitWalletResult(await runWithPasscode(credentials, () => (
    callApi('issueWalletConnection', { name, ...credentials })
  )), 'value');

  finishFlow(tabId, pending, error ? { status: 'error', error } : {
    status: 'done', issued: { name, uri: value!.uri },
  });
  actions.loadWalletConnections();
});

addActionHandler('disconnectWalletApps', async (global, actions, payload): Promise<void> => {
  const {
    connectionIds, password, passcode, tabId = getCurrentTabId(),
  } = payload;
  if (!connectionIds.length || getIsFlowBusy(selectTabState(global, tabId).walletConnection)) return;

  const app = global.wallet?.connections?.find(({ id }) => id === connectionIds[0])?.app;
  const pending = startFlow(tabId, {});
  const credentials = { password, passcode };

  // One after another, so the backend answers the first refusal before the next app is asked about
  for (const connectionId of connectionIds) {
    const { error } = splitWalletResult(await runWithPasscode(credentials, () => (
      callApi('disconnectWalletConnection', { connectionId, ...credentials })
    )), 'value');

    if (error) {
      finishFlow(tabId, pending, { status: 'error', error });
      actions.loadWalletConnections();
      return;
    }
  }

  finishFlow(tabId, pending, { status: 'done' });
  actions.showNotification({
    message: connectionIds.length === 1 && app?.name
      ? { key: 'WalletConnectDisconnected', variables: { name: app.name } } : { key: 'WalletConnectDisconnectedAll' },
    tabId,
  });
  actions.loadWalletConnections();
});

function getIsFlowBusy(flow?: Flow) {
  return flow?.status === 'pending';
}

// Shows a proposal or a request in the wallet, unless the user is answering another one
function startReview(tabId: number) {
  const global = getGlobal();
  const { walletModal, walletConnection } = selectTabState(global, tabId);
  if (walletModal && walletConnection?.isReview && walletConnection.status !== 'done') return undefined;

  const pending = startFlow(tabId, { isReview: true });
  if (!walletModal) getActions().openWalletModal({ shouldOpenConnection: true, tabId });

  return pending;
}

function startFlow(tabId: number, flow: Omit<Flow, 'status'>): Flow {
  const pending: Flow = { ...flow, status: 'pending' };
  let global = getGlobal();
  global = updateTabState(global, { walletConnection: pending }, tabId);
  setGlobal(global);

  return pending;
}

function finishFlow(tabId: number, pending: Flow, update: Partial<Flow>) {
  let global = getGlobal();
  global = finishWalletConnection(global, tabId, pending, update);
  setGlobal(global);
}
