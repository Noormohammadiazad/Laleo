import type { ApiPeer, ApiWalletBalance, ApiWalletTransactionPeer } from '../../api/types';
import type { GlobalState } from '../types';

import { SERVICE_NOTIFICATIONS_USER_ID } from '../../config';
import { getWalletPeerId, isDeletedUser, isUserBot } from '../helpers';
import { selectCapability } from './capabilities';
import { selectPeer } from './peers';
import { selectUser, selectUserFullInfo } from './users';

export function selectIsWalletAvailable<T extends GlobalState>(global: T) {
  return selectCapability(global, 'wallet');
}

export function selectWalletAddress<T extends GlobalState>(global: T) {
  return global.wallet?.state?.address;
}

export function selectWalletBalances<T extends GlobalState>(global: T) {
  return global.wallet?.balances;
}

export function selectWalletBalance<T extends GlobalState>(global: T, assetId: string): ApiWalletBalance | undefined {
  return global.wallet?.balances?.find(({ asset }) => asset.id === assetId);
}

// The backend lists the wallet's main asset first; the card, the profile and the amounts without an asset use it
export function selectWalletMainBalance<T extends GlobalState>(global: T): ApiWalletBalance | undefined {
  return global.wallet?.balances?.[0];
}

export function selectWalletStaking<T extends GlobalState>(global: T) {
  return selectCapability(global, 'wallet.staking') ? global.wallet?.staking : undefined;
}

export function selectWalletTransactions<T extends GlobalState>(global: T) {
  return global.wallet?.transactions;
}

export function selectWalletAppRequests<T extends GlobalState>(global: T) {
  return global.wallet?.appRequests;
}

export function selectWalletTransaction<T extends GlobalState>(global: T, transactionId: string) {
  return global.wallet?.transactions?.find(({ id }) => id === transactionId);
}

export function selectWalletCollectible<T extends GlobalState>(global: T, collectibleAddress: string) {
  return global.wallet?.collectibles?.find(({ address }) => address === collectibleAddress);
}

export function selectWalletCollectibleGift<T extends GlobalState>(global: T, collectibleAddress: string) {
  const collectible = selectWalletCollectible(global, collectibleAddress);

  return collectible?.type === 'gift' ? collectible.gift : undefined;
}

// The draft shows instead of the card from the profile until the backend takes it
export function selectOwnWalletCardDecoration<T extends GlobalState>(global: T) {
  const draft = global.wallet?.cardDraft;
  if (draft && draft.address === selectWalletAddress(global)) return draft;

  return selectUserFullInfo(global, global.currentUserId!)?.walletCard;
}

// The card can be edited only once the card of the current wallet is loaded. Otherwise an edit starts from an empty
// card, and its save deletes the saved stickers.
export function selectCanEditOwnWalletCard<T extends GlobalState>(global: T) {
  if (!selectCapability(global, 'wallet.profileCard')) return false;

  const card = selectUserFullInfo(global, global.currentUserId!)?.walletCard;

  return Boolean(global.wallet?.cardDraft || (card && card.address === selectWalletAddress(global)));
}

export function selectWalletCardStickersLimit<T extends GlobalState>(global: T) {
  return global.capabilities?.walletCard?.maxStickers ?? 0;
}

// Whether the user may be offered as a payee; the backend says per asset how they can be paid
export function selectCanSendMoneyToUser<T extends GlobalState>(global: T, userId: string) {
  const user = selectUser(global, userId);

  return Boolean(selectIsWalletAvailable(global) && user && !user.isSelf && !user.isSupport
    && !isUserBot(user) && !isDeletedUser(user) && userId !== SERVICE_NOTIFICATIONS_USER_ID);
}

// `false` means the backend names no owner; `undefined` means no answer yet or the owner is not loaded
export function selectWalletAddressOwner<T extends GlobalState>(global: T, address: string) {
  const peerId = global.wallet?.resolvedAddresses?.[address];

  return peerId === false ? false : peerId ? selectPeer(global, peerId) : undefined;
}

// A collectible moved between the wallet and the own gifts shows the current user
export function selectWalletCounterparty<T extends GlobalState>(
  global: T, peer: ApiWalletTransactionPeer,
): ApiPeer | undefined {
  const peerId = getWalletPeerId(peer);
  if (peerId) return selectPeer(global, peerId);

  if (peer.type === 'address') return selectWalletAddressOwner(global, peer.address) || undefined;

  return peer.type === 'gifts' ? selectUser(global, global.currentUserId!) : undefined;
}

export function selectHasLocalOnlyWalletPhrase<T extends GlobalState>(global: T) {
  const state = global.wallet?.state;

  return Boolean(state?.hasLocalSecret && !state.isBackupEnabled);
}

export function selectWalletSavedWallets<T extends GlobalState>(global: T) {
  return global.wallet?.savedWallets;
}

// The keys are neither on the device nor in a backup, so nobody can export them until the user types the phrase
export function selectIsWalletKeyMissing<T extends GlobalState>(global: T) {
  const state = global.wallet?.state;

  return Boolean(state?.address && state.hasKeys && !state.isBackupEnabled && !state.hasLocalSecret);
}

export function selectCanExportWalletPhrase<T extends GlobalState>(global: T) {
  const state = global.wallet?.state;

  return selectCapability(global, 'wallet.hasRecoveryPhrase')
    && Boolean(state?.canExportPhrase || state?.hasLocalSecret);
}

// Phrases on this device that go with the app passcode
export function selectHasWalletKeysOnDevice<T extends GlobalState>(global: T) {
  return Boolean(global.wallet?.state?.hasLocalSecret || global.wallet?.savedWallets?.length);
}

// The user's choice, else the currency the backend quotes the balances in
export function selectWalletCurrency<T extends GlobalState>(global: T) {
  return global.walletCurrency ?? selectWalletMainBalance(global)?.fiatValue?.asset.symbol;
}

export function selectAvailableCurrencies<T extends GlobalState>(global: T) {
  return global.capabilities?.walletCurrencies;
}

export function selectWalletTermsUrl<T extends GlobalState>(global: T) {
  return global.capabilities?.walletTermsUrl;
}

// A custodial wallet has no keys to show, back up or replace
export function selectHasWalletKeys<T extends GlobalState>(global: T) {
  return Boolean(global.wallet?.state?.hasKeys);
}
