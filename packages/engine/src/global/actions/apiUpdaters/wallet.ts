import type { ActionReturnType } from '../../types';

import { getCurrentTabId } from '../../../util/establishMultitabRole';
import { throttle } from '../../../util/schedulers';
import { addActionHandler, getActions } from '../../index';
import { updateCheckoutStatus } from '../../reducers/payments';
import {
  addWalletAppRequest, updateWalletBalance, updateWalletState, upsertWalletTransaction,
} from '../../reducers/wallet';
import { selectTabState, selectWalletAddress } from '../../selectors';

// A burst of transfers is one change of the list
const COLLECTIBLES_REFRESH_THROTTLE_MS = 2000;

const refreshCollectibles = throttle(() => {
  getActions().loadWalletCollectibles({ shouldRefresh: true });
}, COLLECTIBLES_REFRESH_THROTTLE_MS, false);

addActionHandler('apiUpdate', (global, actions, update): ActionReturnType => {
  switch (update['@type']) {
    case 'updateWalletBalance':
      return updateWalletBalance(global, update.balance);

    case 'updateWalletTransaction':
      return upsertWalletTransaction(global, update.transaction);

    case 'updateWalletState': {
      const previousAddress = selectWalletAddress(global);
      const tabId = getCurrentTabId();
      // A swap made here reports its own state first, so while its request is out the update is its echo
      const isSwappedElsewhere = previousAddress !== undefined && update.wallet.address !== undefined
        && update.wallet.address !== previousAddress && !selectTabState(global, tabId).walletReplace;

      if (isSwappedElsewhere) {
        actions.showNotification({ message: { key: 'WalletReplacedElsewhere' }, tabId });
        // The new wallet may be one of the saved ones, which must not be offered for deletion
        actions.loadSavedWallets();
        actions.loadWalletBalances();
        actions.loadWalletTransactions({ shouldRefresh: true });
      }

      return updateWalletState(global, update.wallet);
    }

    case 'updateWalletStaking':
      actions.loadWalletStaking();
      return undefined;

    case 'updateWalletCollectibles':
      if (global.wallet?.collectibles) refreshCollectibles();
      break;

    // The request waits in the list of connected apps after the toast is gone
    case 'updateWalletAppRequest': {
      const { request } = update;
      const tabId = getCurrentTabId();
      actions.showNotification({
        message: request.app.name
          ? { key: 'WalletConnectRequestAppPending', variables: { name: request.app.name } }
          : { key: 'WalletConnectRequest' },
        action: { action: 'openWalletAppRequest', payload: { requestId: request.id, tabId } },
        tabId,
      });

      return addWalletAppRequest(global, request);
    }

    case 'updateWalletConnections':
      if (global.wallet?.connections || global.wallet?.appRequests) actions.loadWalletConnections();
      break;

    case 'updateCheckout':
      return Object.keys(global.byTabId).reduce((result, tabId) => (
        updateCheckoutStatus(result, Number(tabId), update.checkoutId, update.status)
      ), global);
  }

  return undefined;
});
