import type { ActionReturnType } from '../../types';

import { getCurrentTabId } from '../../../util/establishMultitabRole';
import { addTabStateResetterAction } from '../../helpers/meta';
import { addActionHandler } from '../../index';
import { updateTabState } from '../../reducers/tabs';

addActionHandler('openWalletModal', (global, actions, payload): ActionReturnType => {
  const { tabId = getCurrentTabId(), ...walletModal } = payload || {};

  actions.loadWalletState();
  actions.loadWalletBalances();
  actions.loadWalletTransactions({ shouldRefresh: true });
  actions.loadPasswordInfo();
  actions.loadSavedWallets();

  return updateTabState(global, {
    walletModal,
    walletParsedInput: undefined,
    walletUserRequests: undefined,
    walletReceiveTarget: undefined,
    walletTransferFee: undefined,
    walletTransfer: undefined,
    walletMnemonic: undefined,
  }, tabId);
});

addTabStateResetterAction('closeWalletModal', 'walletModal');

addActionHandler('openWalletCardModal', (global, actions, payload): ActionReturnType => {
  const { userId, tabId = getCurrentTabId() } = payload;

  // A cached profile keeps the card it was saved with, and the balance changes with every transfer. The own card
  // follows the wallet's balance instead.
  if (userId !== global.currentUserId) {
    actions.loadFullUser({ userId });
  } else {
    actions.loadWalletBalances();
  }

  return updateTabState(global, { walletCardModal: { userId } }, tabId);
});

addTabStateResetterAction('closeWalletCardModal', 'walletCardModal');

addActionHandler('dismissWalletIntro', (global, actions, payload): ActionReturnType => {
  const { tabId = getCurrentTabId() } = payload || {};
  const { walletModal } = global.byTabId[tabId];

  if (!walletModal?.shouldShowIntro) return undefined;

  return updateTabState(global, { walletModal: { ...walletModal, shouldShowIntro: undefined } }, tabId);
});

addTabStateResetterAction('clearWalletReceiveTarget', 'walletReceiveTarget');

addActionHandler('clearWalletReceiveRequest', (global, actions, payload): ActionReturnType => {
  const { tabId = getCurrentTabId() } = payload || {};
  const { walletModal } = global.byTabId[tabId];

  if (!walletModal?.shouldOpenReceive) return undefined;

  return updateTabState(global, { walletModal: { ...walletModal, shouldOpenReceive: undefined } }, tabId);
});

addTabStateResetterAction('clearWalletTransfer', 'walletTransfer');

addTabStateResetterAction('clearWalletConnection', 'walletConnection');

addActionHandler('clearWalletConnectionError', (global, actions, payload): ActionReturnType => {
  const { tabId = getCurrentTabId() } = payload || {};
  const flow = global.byTabId[tabId].walletConnection;
  if (flow?.status !== 'error') return undefined;

  return updateTabState(global, { walletConnection: { ...flow, status: 'ready', error: undefined } }, tabId);
});

addTabStateResetterAction('clearWalletTransferFee', 'walletTransferFee');

addTabStateResetterAction('clearWalletStaking', 'walletStaking');

addTabStateResetterAction('clearWalletGiftDeposit', 'walletGiftDeposit');

addTabStateResetterAction('clearWalletMnemonic', 'walletMnemonic');

addTabStateResetterAction('clearWalletBackup', 'walletBackup');

addTabStateResetterAction('clearWalletSavedRemoval', 'walletSavedRemoval');

addTabStateResetterAction('clearWalletReplace', 'walletReplace');

addTabStateResetterAction('clearWalletCommentDecryption', 'walletCommentDecryption');

addTabStateResetterAction('closeCheckoutModal', 'checkoutModal');
