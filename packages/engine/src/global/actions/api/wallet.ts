import type {
  ApiPaymentRequest, ApiWalletCollectible, ApiWalletCredentials, ApiWalletError, ApiWalletResult, ApiWalletState,
  ApiWalletTransaction,
} from '../../../api/types';
import type { ActionReturnType, GlobalState, TabState } from '../../types';

import { isUserId } from '../../../util/entities/ids';
import { getCurrentTabId } from '../../../util/establishMultitabRole';
import { buildCollectionByKey } from '../../../util/iteratees';
import { callApi } from '../../../api/engine';
import { WALLET_COLLECTIBLES_LIMIT, WALLET_TRANSACTIONS_LIMIT } from '../../../limits';
import {
  buildWalletReceiveKey, buildWalletTransferFeeKey, COLLECTIBLE_REQUEST_KEY, getAreWalletCardLayoutsEqual,
  WALLET_ERROR_LANG_KEYS,
} from '../../helpers/wallet';
import {
  addActionHandler, getActions, getGlobal, setGlobal,
} from '../../index';
import { updateCheckoutStatus } from '../../reducers/payments';
import { updateTabState } from '../../reducers/tabs';
import { addUsers, updateUserFullInfo } from '../../reducers/users';
import {
  appendWalletTransactions,
  filterSavedWalletCardStickers,
  filterWalletCardStickers,
  updateWallet,
  updateWalletCollectibleGift,
  updateWalletState,
  upsertWalletTransaction,
} from '../../reducers/wallet';
import {
  selectCanEditOwnWalletCard, selectCapability, selectTabState, selectUser, selectUserFullInfo, selectWalletAddress,
  selectWalletCollectibleGift, selectWalletCurrency, selectWalletMainBalance,
} from '../../selectors';
import { verifyPasscodeWithLimit } from './passcode';

// Edits of the card follow one another while the user drags a sticker, so they are saved together
const CARD_SAVE_DELAY_MS = 1000;
const STICKER_LIMIT_ERROR = 'INVALID_TARGET';

type CheckoutModalState = NonNullable<TabState['checkoutModal']>;
type CredentialFlowKey = 'walletMnemonic' | 'walletBackup' | 'walletReplace' | 'walletSavedRemoval';

let cardSaveTimeout: number | undefined;
let isCardSaving = false;
let shouldSaveCardAgain = false;
let lastCollectiblesRefreshId = 0;
const lastRecipientSearchIdByTab: Record<number, number> = {};

addActionHandler('loadWalletState', async (global): Promise<void> => {
  // A failure shows in the wallet, which offers to try again
  const state = await callApi('fetchWalletState').catch(() => undefined);

  global = getGlobal();
  global = state ? updateWalletState(global, state) : updateWallet(global, { hasStateError: true });
  setGlobal(global);
});

addActionHandler('loadWalletBalances', async (global): Promise<void> => {
  const { walletCurrency } = global;
  const balances = await callApi('fetchWalletBalances', { fiatCurrency: walletCurrency });
  if (!balances) return;

  global = getGlobal();
  if (global.walletCurrency !== walletCurrency) return;

  global = updateWallet(global, { balances });
  setGlobal(global);
});

addActionHandler('setWalletCurrency', (global, actions, payload): ActionReturnType => {
  global = { ...global, walletCurrency: payload.currency };
  setGlobal(global);

  actions.loadWalletBalances();
});

addActionHandler('loadWalletTransactions', async (global, actions, payload): Promise<void> => {
  const { shouldRefresh } = payload || {};
  const offset = shouldRefresh ? undefined : global.wallet?.nextOffset;
  if (!shouldRefresh && global.wallet?.transactions && !offset) return;

  const result = await callApi('fetchWalletTransactions', { offset, limit: WALLET_TRANSACTIONS_LIMIT });
  if (!result) return;

  global = getGlobal();
  global = appendWalletTransactions(global, result.transactions, result.nextOffset, shouldRefresh);
  setGlobal(global);
});

addActionHandler('openWalletTransaction', (global, actions, payload): ActionReturnType => {
  const { transactionId, tabId = getCurrentTabId() } = payload;

  actions.openWalletModal({ initialTransactionId: transactionId, tabId });
});

addActionHandler('loadWalletUserAddresses', async (global, actions, payload): Promise<void> => {
  const { resolvedAddresses } = global.wallet || {};
  const addresses = payload.addresses.filter((address) => resolvedAddresses?.[address] === undefined);
  if (!addresses.length) return;

  const result = await callApi('fetchWalletOwners', { addresses });
  if (!result) return;

  global = getGlobal();
  global = addUsers(global, buildCollectionByKey(result.users, 'id'));
  global = updateWallet(global, {
    resolvedAddresses: {
      ...global.wallet?.resolvedAddresses,
      ...Object.fromEntries(addresses.map((address) => [address, result.peerIdsByAddress[address] ?? false])),
    },
  });
  setGlobal(global);
});

// The chat search also finds users by handle outside the contacts and the chat list
addActionHandler('searchWalletRecipients', async (global, actions, payload): Promise<void> => {
  const { query, tabId = getCurrentTabId() } = payload;
  const searchId = (lastRecipientSearchIdByTab[tabId] || 0) + 1;
  lastRecipientSearchIdByTab[tabId] = searchId;

  // Without an answer nobody is found, so the screen can still tell that the text names no one
  const result = await callApi('searchChats', { query });
  if (searchId !== lastRecipientSearchIdByTab[tabId]) return;

  global = getGlobal();
  global = updateTabState(global, {
    walletRecipientSearch: {
      query,
      localUserIds: result?.accountResultIds.filter(isUserId) || [],
      globalUserIds: result?.globalResultIds.filter(isUserId) || [],
    },
  }, tabId);
  setGlobal(global);
});

// The answer is kept only while the field still holds the same text
addActionHandler('parseWalletInput', async (global, actions, payload): Promise<void> => {
  const { input, tabId = getCurrentTabId() } = payload;
  const text = input.trim();
  if (!text) {
    global = updateTabState(global, { walletParsedInput: undefined }, tabId);
    setGlobal(global);
    return;
  }

  global = updateTabState(global, { walletParsedInput: { input: text, isLoading: true } }, tabId);
  setGlobal(global);

  const request = await callApi('parseWalletInput', text).catch(() => undefined);

  global = getGlobal();
  if (selectTabState(global, tabId).walletParsedInput?.input !== text) return;

  global = updateTabState(global, { walletParsedInput: { input: text, request: request ?? false } }, tabId);
  setGlobal(global);
});

addActionHandler('loadWalletUserRequest', async (global, actions, payload): Promise<void> => {
  const { userId, assetId, tabId = getCurrentTabId() } = payload;
  const user = selectUser(global, userId);
  if (!user) return;

  const request = assetId === undefined
    ? await callApi('fetchWalletCollectibleRequest', { user })
    : await callApi('fetchWalletUserRequest', { user, assetId });

  global = getGlobal();
  const current = selectTabState(global, tabId).walletUserRequests;
  const requests = current?.userId === userId ? current.requests : {};
  global = updateTabState(global, {
    walletUserRequests: { userId, requests: { ...requests, [assetId ?? COLLECTIBLE_REQUEST_KEY]: request ?? false } },
  }, tabId);
  setGlobal(global);
});

addActionHandler('loadWalletReceiveTarget', async (global, actions, payload): Promise<void> => {
  const {
    assetId, rail, amount, memo, tabId = getCurrentTabId(),
  } = payload;
  const key = buildWalletReceiveKey(assetId, rail, amount, memo);

  global = updateTabState(global, { walletReceiveTarget: { key } }, tabId);
  setGlobal(global);

  const result = await callApi('createWalletReceiveTarget', {
    asset: assetId, rail, amount, memo,
  });

  global = getGlobal();
  if (selectTabState(global, tabId).walletReceiveTarget?.key !== key) return;

  global = updateTabState(global, {
    walletReceiveTarget: { key, ...splitWalletResult(result, 'target') },
  }, tabId);
  setGlobal(global);
});

addActionHandler('loadWalletTransferFee', async (global, actions, payload): Promise<void> => {
  const {
    request, amount, collectibleAddress, tabId = getCurrentTabId(),
  } = payload;
  const key = buildWalletTransferFeeKey(request, amount, collectibleAddress);
  if (selectTabState(global, tabId).walletTransferFee?.key === key) return;

  global = updateTabState(global, { walletTransferFee: { key, isLoading: true } }, tabId);
  setGlobal(global);

  const fee = collectibleAddress === undefined
    ? splitWalletResult(await callApi('quoteWalletPayment', { request, amount }), 'quote')
    : await loadCollectibleFee(request, collectibleAddress);

  global = getGlobal();
  if (selectTabState(global, tabId).walletTransferFee?.key !== key) return;

  global = updateTabState(global, { walletTransferFee: { key, ...fee } }, tabId);
  setGlobal(global);
});

async function loadCollectibleFee(request: ApiPaymentRequest, address: string) {
  const { value, error } = splitWalletResult(await callApi('quoteWalletCollectible', { address, request }), 'value');
  return { collectibleFee: value?.fee, error };
}

addActionHandler('sendWalletTransfer', async (global, actions, payload): Promise<void> => {
  const {
    request, amount, comment, shouldEncryptComment, collectibleAddress, password, passcode,
    tabId = getCurrentTabId(),
  } = payload;

  global = updateTabState(global, { walletTransfer: { status: 'pending' } }, tabId);
  setGlobal(global);

  const credentials = { password, passcode };
  const memo = comment || undefined;
  const result = await runWithPasscode(credentials, () => {
    if (collectibleAddress === undefined) {
      return callApi('sendWalletPayment', {
        request: request!, amount, memo, isMemoPrivate: shouldEncryptComment && memo ? true : undefined, ...credentials,
      });
    }

    return request
      ? callApi('sendWalletCollectible', {
        address: collectibleAddress, request, memo, ...credentials,
      })
      : callApi('moveWalletCollectibleToGifts', { address: collectibleAddress, ...credentials });
  });

  completeWalletTransfer(result, tabId);

  if (collectibleAddress !== undefined && !request && result && !('error' in result)) {
    const peerId = global.currentUserId!;
    actions.reloadPeerSavedGifts({ peerId });
    actions.showNotification({
      message: { key: 'WalletMoveToGiftsDone' },
      icon: 'gift',
      actionText: { key: 'ViewAction' },
      action: [{
        action: 'closeWalletModal',
        payload: undefined,
      }, {
        action: 'openChatWithInfo',
        payload: {
          id: peerId, isOwnProfile: true, profileTab: 'gifts', forceScrollProfileTab: true,
        },
      }],
      tabId,
    });
  }
});

addActionHandler('loadWalletStaking', async (global): Promise<void> => {
  if (!selectCapability(global, 'wallet.staking')) return;

  const address = selectWalletAddress(global);
  const staking = await callApi('fetchWalletStaking').catch(() => undefined);

  global = getGlobal();
  if (!staking || selectWalletAddress(global) !== address) return;

  global = updateWallet(global, { staking });
  setGlobal(global);
});

addActionHandler('sendWalletStaking', async (global, actions, payload): Promise<void> => {
  const {
    operation, amount, isAll, password, passcode, tabId = getCurrentTabId(),
  } = payload;

  global = updateTabState(global, { walletStaking: { status: 'pending' } }, tabId);
  setGlobal(global);

  const credentials = { password, passcode };
  const { value: transaction, error } = splitWalletResult(await runWithPasscode(credentials, () => (
    callApi('sendWalletStaking', {
      operation, amount, isAll, ...credentials,
    })
  )), 'value');

  global = getGlobal();
  if (transaction) global = upsertWalletTransaction(global, transaction);
  global = updateTabState(global, {
    walletStaking: transaction ? { status: 'done' } : { status: 'error', error, amount },
  }, tabId);
  setGlobal(global);

  if (transaction) actions.loadWalletStaking();
});

addActionHandler('issueWalletToken', async (global, actions, payload): Promise<void> => {
  const {
    assetId, amount, memo, password, passcode, tabId = getCurrentTabId(),
  } = payload;

  global = updateTabState(global, { walletTransfer: { status: 'pending' } }, tabId);
  setGlobal(global);

  const credentials = { password, passcode };
  const result = await runWithPasscode(credentials, () => callApi('issueWalletToken', {
    assetId, amount, memo, ...credentials,
  }));
  completeWalletTransfer(result, tabId);
});

addActionHandler('decryptWalletComment', async (global, actions, payload): Promise<void> => {
  const {
    transactionId, password, passcode, tabId = getCurrentTabId(),
  } = payload;

  global = updateTabState(global, { walletCommentDecryption: { transactionId, status: 'pending' } }, tabId);
  setGlobal(global);

  const credentials = { password, passcode };
  const { value, error } = splitWalletResult(await runWithPasscode(credentials, () => (
    callApi('decryptWalletComment', { transactionId, ...credentials })
  )), 'value');

  global = getGlobal();
  const decryption = selectTabState(global, tabId).walletCommentDecryption;
  const isCancelled = decryption?.transactionId !== transactionId || decryption.status !== 'pending';

  if (error) {
    if (isCancelled) return;

    global = updateTabState(global, { walletCommentDecryption: { transactionId, status: 'error', error } }, tabId);
    setGlobal(global);
    showCredentialFlowError(error, credentials, tabId);
    return;
  }

  // The decrypted text is kept even for a cancelled flow: it belongs to the transaction, not the screen
  global = updateWallet(global, {
    decryptedComments: { ...global.wallet?.decryptedComments, [transactionId]: value!.comment },
  });
  if (!isCancelled) global = updateTabState(global, { walletCommentDecryption: undefined }, tabId);
  setGlobal(global);
});

addActionHandler('openOnrampSession', async (global, actions, payload): Promise<void> => {
  const { assetId, tabId = getCurrentTabId() } = payload || {};
  const { walletModal } = selectTabState(global, tabId);
  const id = assetId ?? selectWalletMainBalance(global)?.asset.id;
  if (id === undefined || walletModal?.isBuyPending) return;

  if (walletModal) {
    global = updateTabState(global, { walletModal: { ...walletModal, isBuyPending: true } }, tabId);
    setGlobal(global);
  }

  const { value, error } = splitWalletResult(await callApi('fetchWalletTopUpUrl', {
    assetId: id, fiatCurrency: selectWalletCurrency(global),
  }), 'value');

  global = getGlobal();
  const currentModal = selectTabState(global, tabId).walletModal;
  if (currentModal) {
    global = updateTabState(global, { walletModal: { ...currentModal, isBuyPending: undefined } }, tabId);
    setGlobal(global);
  }

  if (error) {
    actions.showNotification({ message: { key: WALLET_ERROR_LANG_KEYS[error] }, tabId });
    return;
  }

  actions.openUrl({ url: value!.url, tabId });
});

addActionHandler('loadWalletMnemonic', async (global, actions, payload): Promise<void> => {
  const {
    password, passcode, savedAddress, tabId = getCurrentTabId(),
  } = payload || {};

  global = updateTabState(global, { walletMnemonic: { status: 'pending' } }, tabId);
  setGlobal(global);

  const credentials = { password, passcode };
  const { value, error } = splitWalletResult(await runWithPasscode(credentials, () => (
    callApi('exportWalletRecoveryPhrase', { address: savedAddress, ...credentials })
  )), 'value');

  global = getGlobal();
  // Words answered after the user left must not stay in the tab state
  if (selectTabState(global, tabId).walletMnemonic?.status !== 'pending') return;

  if (error) {
    failCredentialFlow('walletMnemonic', error, credentials, tabId);
    return;
  }

  global = updateTabState(global, { walletMnemonic: { status: 'ready', words: value!.words } }, tabId);
  setGlobal(global);
});

addActionHandler('enableWalletBackup', async (global, actions, payload): Promise<void> => {
  const {
    words, password, passcode, tabId = getCurrentTabId(),
  } = payload;
  const credentials = { password, passcode };

  await runKeyFlow('walletBackup', credentials, tabId, () => (
    callApi('setWalletBackup', { isEnabled: true, words, ...credentials })
  ), () => {
    actions.showNotification({ message: { key: 'WalletBackupEnabled' }, tabId });
  });
});

addActionHandler('disableWalletBackup', async (global, actions, payload): Promise<void> => {
  const {
    fromAddress, shouldRotateKey, password, passcode, tabId = getCurrentTabId(),
  } = payload;
  if (selectWalletAddress(global) !== fromAddress) {
    failCredentialFlow('walletBackup', 'NOT_FOUND', {}, tabId);
    return;
  }

  const credentials = { password, passcode };

  if (shouldRotateKey) {
    global = updateTabState(global, { walletBackup: { status: 'pending' } }, tabId);
    setGlobal(global);

    const { value, error } = splitWalletResult(await runWithPasscode(credentials, () => (
      callApi('prepareWalletKeyRotation', credentials)
    )), 'value');
    if (error) {
      failCredentialFlow('walletBackup', error, credentials, tabId);
      return;
    }

    global = getGlobal();
    if (selectTabState(global, tabId).walletBackup?.status !== 'pending') {
      void callApi('cancelWalletKeyRotation');
      return;
    }

    // The user writes the new words down and confirms before the keys change
    const { words } = value!;
    global = updateTabState(global, {
      walletBackup: { status: 'done' },
      walletKeyRotation: { fromAddress, words },
      walletMnemonic: { status: 'ready', words },
    }, tabId);
    setGlobal(global);
    return;
  }

  await runKeyFlow('walletBackup', credentials, tabId, () => (
    callApi('setWalletBackup', { isEnabled: false, ...credentials })
  ), () => {
    actions.showNotification({ message: { key: 'WalletBackupDisabled' }, tabId });
    // The phrase is now the only copy, so the user sees it right away
    global = getGlobal();
    if (selectCapability(global, 'wallet.hasRecoveryPhrase')) {
      actions.loadWalletMnemonic({ ...credentials, tabId });
    }
  });
});

addActionHandler('confirmWalletKeyRotation', async (global, actions, payload): Promise<void> => {
  const { password, passcode, tabId = getCurrentTabId() } = payload;
  if (!selectTabState(global, tabId).walletKeyRotation) return;

  const credentials = { password, passcode };
  await runKeyFlow('walletBackup', credentials, tabId, () => (
    callApi('confirmWalletKeyRotation', credentials)
  ), () => {
    global = getGlobal();
    global = updateTabState(global, { walletKeyRotation: undefined }, tabId);
    setGlobal(global);
    actions.showNotification({ message: { key: 'WalletBackupDisabled' }, tabId });
  });
});

addActionHandler('clearWalletKeyRotation', (global, actions, payload): ActionReturnType => {
  const { tabId = getCurrentTabId() } = payload || {};
  if (!selectTabState(global, tabId).walletKeyRotation) return undefined;

  void callApi('cancelWalletKeyRotation');

  return updateTabState(global, { walletKeyRotation: undefined }, tabId);
});

addActionHandler('loadWalletKeyRotationFee', async (global): Promise<void> => {
  const keyRotationFee = await callApi('fetchWalletKeyRotationFee');

  global = getGlobal();
  global = updateWallet(global, { keyRotationFee });
  setGlobal(global);
});

addActionHandler('replaceWallet', async (global, actions, payload): Promise<void> => {
  const {
    fromAddress, words, savedAddress, shouldSaveCurrent, password, passcode, tabId = getCurrentTabId(),
  } = payload;
  if (selectWalletAddress(global) !== fromAddress) {
    failCredentialFlow('walletReplace', 'NOT_FOUND', {}, tabId);
    return;
  }

  const credentials = { password, passcode };
  await runKeyFlow('walletReplace', credentials, tabId, () => callApi('replaceWallet', {
    words, savedAddress, shouldSaveCurrent, ...credentials,
  }), () => {
    actions.showNotification(words || savedAddress
      ? { message: { key: 'WalletRestored' }, tabId }
      : { title: { key: 'WalletCreatedTitle' }, message: { key: 'WalletReplaced' }, tabId });

    actions.loadWalletBalances();
    actions.loadWalletTransactions({ shouldRefresh: true });
    actions.loadSavedWallets();
    actions.loadFullUser({ userId: global.currentUserId! });
    if (selectCapability(global, 'wallet.collectibles')) actions.loadWalletCollectibles({ shouldRefresh: true });
  });
});

addActionHandler('keepWalletPhrase', async (global, actions, payload): Promise<void> => {
  const { words, tabId = getCurrentTabId() } = payload;

  await runKeyFlow('walletReplace', {}, tabId, () => callApi('keepWalletPhrase', { words }), () => {
    actions.showNotification({ message: { key: 'WalletRestored' }, tabId });
  });
});

addActionHandler('loadSavedWallets', async (global): Promise<void> => {
  if (!selectCapability(global, 'wallet.multiWallet')) return;

  const savedWallets = await callApi('fetchSavedWallets');
  if (!savedWallets) return;

  global = getGlobal();
  global = updateWallet(global, { savedWallets });
  setGlobal(global);
});

// The phrase can have no other copy, so it goes only with the right passcode
addActionHandler('removeSavedWallet', async (global, actions, payload): Promise<void> => {
  const { address, passcode, tabId = getCurrentTabId() } = payload;

  global = updateTabState(global, { walletSavedRemoval: { status: 'pending' } }, tabId);
  setGlobal(global);

  const credentials = { passcode };
  const { error } = splitWalletResult(await runWithPasscode(credentials, () => (
    callApi('removeSavedWallet', { address, ...credentials })
  )), 'value');
  if (error) {
    failCredentialFlow('walletSavedRemoval', error, credentials, tabId);
    return;
  }

  global = getGlobal();
  global = updateTabState(global, { walletSavedRemoval: { status: 'done' } }, tabId);
  setGlobal(global);

  actions.loadSavedWallets();
});

// Dropped in the same step as the passcode that protects them
addActionHandler('forgetWalletKeys', (global, actions, payload): ActionReturnType => {
  const { tabId = getCurrentTabId() } = payload || {};

  actions.closeWalletModal({ tabId });
  actions.clearPasscode({ shouldDropWalletKeys: true });
});

addActionHandler('loadWalletCollectibles', async (global, actions, payload): Promise<void> => {
  const { shouldRefresh } = payload || {};
  if (!selectCapability(global, 'wallet.collectibles')) return;

  const offset = shouldRefresh ? undefined : global.wallet?.collectiblesNextOffset;
  if (!shouldRefresh && offset === undefined) return;

  const ownerAddress = selectWalletAddress(global);
  const previousCollectibles = global.wallet?.collectibles;
  const refreshId = shouldRefresh ? ++lastCollectiblesRefreshId : undefined;
  // Another request can finish first, and this result was built on the list before it
  const isOutdated = (current: GlobalState) => (
    selectWalletAddress(current) !== ownerAddress || current.wallet?.collectibles !== previousCollectibles
    || (shouldRefresh && refreshId !== lastCollectiblesRefreshId)
  );

  const result = await callApi('fetchWalletCollectibles', { offset, limit: WALLET_COLLECTIBLES_LIMIT });
  if (!result) return;

  let collectibles = mergeCollectibles(shouldRefresh ? [] : previousCollectibles || [], result.collectibles);
  let { nextOffset } = result;

  // Every loaded page is refreshed, so items that left go without discarding the tail
  while (shouldRefresh && nextOffset !== undefined && collectibles.length < (previousCollectibles?.length || 0)) {
    global = getGlobal();
    if (isOutdated(global)) return;

    const nextPage = await callApi('fetchWalletCollectibles', { offset: nextOffset, limit: WALLET_COLLECTIBLES_LIMIT });
    if (!nextPage) return;

    collectibles = mergeCollectibles(collectibles, nextPage.collectibles);
    nextOffset = nextPage.nextOffset;
  }

  global = getGlobal();
  if (isOutdated(global)) return;

  global = updateWallet(global, { collectibles, collectiblesNextOffset: nextOffset });

  // A cached card or draft would keep an item that left the wallet, and every save of the draft would then fail
  if (nextOffset === undefined) {
    const owned = new Set(collectibles.map(({ address }) => address));
    const getIsOwned = (address: string) => owned.has(address);
    global = global.wallet?.cardDraft
      ? dropCardStickers(global, getIsOwned)
      : filterSavedWalletCardStickers(global, getIsOwned);
  }

  setGlobal(global);
});

addActionHandler('loadWalletGiftDeposit', async (global, actions, payload): Promise<void> => {
  const { collectibleAddress, tabId = getCurrentTabId() } = payload;

  global = updateTabState(global, { walletGiftDeposit: { collectibleAddress, isLoading: true } }, tabId);
  setGlobal(global);

  const { value, error } = splitWalletResult(
    await callApi('quoteWalletGiftMove', { address: collectibleAddress }), 'value',
  );

  global = getGlobal();
  if (selectTabState(global, tabId).walletGiftDeposit?.collectibleAddress !== collectibleAddress) return;

  global = updateTabState(global, { walletGiftDeposit: { collectibleAddress, fee: value?.fee, error } }, tabId);
  setGlobal(global);
});

addActionHandler('displayWalletGift', async (global, actions, payload): Promise<void> => {
  const { collectibleAddress, shouldDisplay, tabId = getCurrentTabId() } = payload;

  const { error } = splitWalletResult(await callApi('setWalletCollectibleOnProfile', {
    address: collectibleAddress, isOnProfile: Boolean(shouldDisplay),
  }), 'value');
  if (error) {
    actions.showNotification({ message: { key: WALLET_ERROR_LANG_KEYS[error] }, tabId });
    return;
  }

  global = getGlobal();
  const gift = selectWalletCollectibleGift(global, collectibleAddress);
  if (!gift) return;

  global = updateWalletCollectibleGift(global, collectibleAddress, {
    ...gift, hostPeerId: shouldDisplay ? global.currentUserId : undefined,
  });
  setGlobal(global);

  // Loaded gift lists are complete and not fetched again
  actions.reloadPeerSavedGifts({ peerId: global.currentUserId! });
});

addActionHandler('updateWalletCardDraft', (global, actions, payload): ActionReturnType => {
  const { stickers, backgroundAddress } = payload;

  const address = selectWalletAddress(global);
  if (!address || !selectCanEditOwnWalletCard(global)) return undefined;

  const layout = { stickers, backgroundAddress };
  const card = selectUserFullInfo(global, global.currentUserId!)?.walletCard;
  const draft = global.wallet?.cardDraft;
  if (getAreWalletCardLayoutsEqual(draft ?? card, layout)) return undefined;

  // An edit back to the saved card needs no save, unless a save under way may still change that card
  if (!isCardSaving && card?.address === address && getAreWalletCardLayoutsEqual(card, layout)) {
    clearTimeout(cardSaveTimeout);
    return updateWallet(global, { cardDraft: undefined });
  }

  scheduleWalletCardSave();

  return updateWallet(global, { cardDraft: { address, ...layout } });
});

// The draft stays after an error: the next edit or closing the wallet tries again. The error shows only while the
// wallet is open.
addActionHandler('saveWalletCardDraft', async (global, actions): Promise<void> => {
  clearTimeout(cardSaveTimeout);
  cardSaveTimeout = undefined;

  const draft = global.wallet?.cardDraft;
  if (!draft) return;

  if (isCardSaving) {
    shouldSaveCardAgain = true;
    return;
  }

  isCardSaving = true;
  // A transport error rejects the call, and it counts as a failed save
  const result = await callApi('setWalletCardStickers', {
    stickers: draft.stickers,
    backgroundAddress: draft.backgroundAddress,
  }).catch(() => undefined);
  isCardSaving = false;

  global = getGlobal();
  const isDraftChanged = !getAreWalletCardLayoutsEqual(global.wallet?.cardDraft, draft);

  if (shouldSaveCardAgain) {
    shouldSaveCardAgain = false;
    if (isDraftChanged) actions.saveWalletCardDraft();
  }

  const { value: card, error } = splitWalletResult(result, 'value');
  if (!card) {
    const tabId = getCurrentTabId();
    if (!selectTabState(global, tabId).walletModal) return;

    actions.showNotification({
      title: { key: 'WalletStickerSaveErrorTitle' },
      message: { key: error === STICKER_LIMIT_ERROR ? 'WalletStickerInvalidError' : WALLET_ERROR_LANG_KEYS[error!] },
      tabId,
    });
    return;
  }

  if (card.address !== draft.address || selectWalletAddress(global) !== draft.address) return;

  // A profile can only be stored whole, so without one the saved card comes with the profile
  const userId = global.currentUserId!;
  if (global.users.fullInfoById[userId]) {
    global = updateUserFullInfo(global, userId, { walletCard: card });
  } else {
    actions.loadFullUser({ userId });
  }

  if (!isDraftChanged) global = updateWallet(global, { cardDraft: undefined });

  setGlobal(global);
});

addActionHandler('openCheckoutModal', async (global, actions, payload): Promise<void> => {
  const { subject, tabId = getCurrentTabId() } = payload;

  global = updateTabState(global, { checkoutModal: { subject } }, tabId);
  setGlobal(global);

  const result = await callApi('createCheckout', subject);

  global = getGlobal();
  const modal = selectTabState(global, tabId).checkoutModal;
  if (modal?.subject !== subject) return;

  const { checkout, error } = splitWalletResult(result, 'checkout');
  global = updateTabState(global, { checkoutModal: { ...modal, checkout, error } }, tabId);
  setGlobal(global);
});

addActionHandler('payCheckout', async (global, actions, payload): Promise<void> => {
  const { optionId, card, tabId = getCurrentTabId() } = payload;
  const checkout = selectTabState(global, tabId).checkoutModal?.checkout;
  if (!checkout) return;

  setCheckoutState(global, tabId, { pendingOptionId: optionId, error: undefined });

  let cardToken: string | undefined;
  if (card) {
    const token = await callApi('tokenizePaymentCard', { card });
    if (!token || 'error' in token) {
      global = getGlobal();
      setCheckoutState(global, tabId, { pendingOptionId: undefined, error: 'CARD_DECLINED' });
      return;
    }
    cardToken = token.id;
  }

  const result = await callApi('payCheckout', { checkoutId: checkout.id, optionId, cardToken });
  const { value, error } = splitWalletResult(result, 'value');
  global = getGlobal();
  global = updateCheckoutStatus(global, tabId, checkout.id, value?.status, error);
  setGlobal(global);
});

addActionHandler('payCheckoutFromWallet', async (global, actions, payload): Promise<void> => {
  const { optionId, tabId = getCurrentTabId() } = payload;
  const checkout = selectTabState(global, tabId).checkoutModal?.checkout;
  const option = checkout?.options.find(({ id }) => id === optionId);
  if (!checkout || option?.kind !== 'request') return;

  setCheckoutState(global, tabId, { pendingOptionId: optionId, error: undefined });

  const { request } = option;
  const result = await callApi('sendWalletPayment', { request, amount: request.amount ?? 0n });
  const { value, error } = splitWalletResult(result, 'value');
  // The backend reports the settled checkout with `updateCheckout`; a failed payment leaves it open
  if (!value?.isFailed && !error) return;

  global = getGlobal();
  setCheckoutState(global, tabId, { pendingOptionId: undefined, error: error ?? 'FAILED' });
});

// The app passcode is checked here, before the backend gets it to unlock keys with
export async function runWithPasscode<T>(
  { passcode }: ApiWalletCredentials, run: () => Promise<ApiWalletResult<T> | undefined>,
): Promise<ApiWalletResult<T> | undefined> {
  const passcodeError = passcode !== undefined ? await verifyPasscodeWithLimit(passcode) : undefined;
  if (passcodeError) return { error: passcodeError };

  // A transport error rejects the call, and it counts as a failure without a reason
  return run().catch(() => undefined);
}

// Runs an operation that ends in a new wallet state. The state is kept even when the user left the flow meanwhile.
async function runKeyFlow(
  flowKey: 'walletBackup' | 'walletReplace', credentials: ApiWalletCredentials, tabId: number,
  run: () => Promise<ApiWalletResult<ApiWalletState> | undefined>, onDone: NoneToVoidFunction,
) {
  let global = getGlobal();
  global = updateTabState(global, { [flowKey]: { status: 'pending' } }, tabId);
  setGlobal(global);

  const { value: state, error } = splitWalletResult(await runWithPasscode(credentials, run), 'value');
  if (error) {
    failCredentialFlow(flowKey, error, credentials, tabId);
    return;
  }

  global = getGlobal();
  global = updateWalletState(global, state!);
  if (selectTabState(global, tabId)[flowKey]?.status === 'pending') {
    global = updateTabState(global, { [flowKey]: { status: 'done' } }, tabId);
  }
  setGlobal(global);
  onDone();
}

function failCredentialFlow(
  flowKey: CredentialFlowKey, error: ApiWalletError, credentials: ApiWalletCredentials, tabId: number,
) {
  let global = getGlobal();
  global = updateTabState(global, { [flowKey]: { status: 'error', error } }, tabId);
  setGlobal(global);

  showCredentialFlowError(error, credentials, tabId);
}

// Without a credential screen the error has nowhere to go but a toast; a missing password opens its own screen
function showCredentialFlowError(
  error: ApiWalletError, { password, passcode }: ApiWalletCredentials, tabId: number,
) {
  if (password !== undefined || passcode !== undefined || error === 'PASSWORD_MISSING') return;

  getActions().showNotification({ message: { key: WALLET_ERROR_LANG_KEYS[error] }, tabId });
}

function completeWalletTransfer(result: ApiWalletResult<ApiWalletTransaction> | undefined, tabId: number) {
  let global = getGlobal();
  const { value: transaction, error } = splitWalletResult(result, 'value');
  if (transaction) global = upsertWalletTransaction(global, transaction);

  global = updateTabState(global, {
    walletTransfer: transaction ? { status: 'done', transaction } : { status: 'error', error },
  }, tabId);
  setGlobal(global);
}

function mergeCollectibles(list: ApiWalletCollectible[], page: ApiWalletCollectible[]) {
  const byAddress = new Map(list.map((item) => [item.address, item]));
  page.forEach((item) => byAddress.set(item.address, item));

  return [...byAddress.values()];
}

function scheduleWalletCardSave() {
  clearTimeout(cardSaveTimeout);
  cardSaveTimeout = window.setTimeout(() => {
    cardSaveTimeout = undefined;
    getActions().saveWalletCardDraft();
  }, CARD_SAVE_DELAY_MS);
}

function dropCardStickers<T extends GlobalState>(global: T, getIsKept: (address: string) => boolean): T {
  const draft = global.wallet?.cardDraft;
  global = filterWalletCardStickers(global, getIsKept);
  if (global.wallet?.cardDraft !== draft) scheduleWalletCardSave();

  return global;
}

function setCheckoutState<T extends GlobalState>(global: T, tabId: number, update: Partial<CheckoutModalState>) {
  const modal = selectTabState(global, tabId).checkoutModal;
  if (!modal) return;

  global = updateTabState(global, { checkoutModal: { ...modal, ...update } }, tabId);
  setGlobal(global);
}

// A refusal becomes `error`, any other answer the named field; no answer is a failure
export function splitWalletResult<T extends object, K extends string>(
  result: ApiWalletResult<T> | undefined, key: K,
): Partial<Record<K, T>> & { error?: ApiWalletError } {
  if (!result) return { error: 'FAILED' } as Partial<Record<K, T>> & { error?: ApiWalletError };
  if ('error' in result) return { error: result.error } as Partial<Record<K, T>> & { error?: ApiWalletError };

  return { [key]: result } as Partial<Record<K, T>> & { error?: ApiWalletError };
}
