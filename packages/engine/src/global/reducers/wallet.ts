import type {
  ApiStarGiftUnique, ApiWalletAppRequest, ApiWalletBalance, ApiWalletCard, ApiWalletConnection, ApiWalletState,
  ApiWalletTransaction,
} from '../../api/types';
import type { GlobalState, TabState } from '../types';

import { selectTabState } from '../selectors/tabs';
import { selectOwnWalletCardDecoration, selectWalletAddress } from '../selectors/wallet';
import { updateTabState } from './tabs';
import { updateUserFullInfo } from './users';

type ConnectionFlow = NonNullable<TabState['walletConnection']>;

export function updateWallet<T extends GlobalState>(global: T, update: NonNullable<GlobalState['wallet']>): T {
  return {
    ...global,
    wallet: { ...global.wallet, ...update },
  };
}

// The card or draft of a replaced wallet, or of one that went away, is dropped until the profile loads again
export function updateWalletState<T extends GlobalState>(global: T, state: ApiWalletState): T {
  const isReplaced = selectWalletAddress(global) !== undefined && selectWalletAddress(global) !== state.address;
  if (isReplaced) {
    global = clearWalletRecords(global);
    const userId = global.currentUserId!;
    if (global.users.fullInfoById[userId]?.walletCard) {
      global = updateUserFullInfo(global, userId, { walletCard: undefined });
    }
  }

  return updateWallet(global, { state, hasStateError: undefined });
}

export function clearWalletRecords<T extends GlobalState>(global: T): T {
  return updateWallet(global, {
    balances: undefined,
    transactions: undefined,
    nextOffset: undefined,
    collectibles: undefined,
    collectiblesNextOffset: undefined,
    cardDraft: undefined,
    decryptedComments: undefined,
    keyRotationFee: undefined,
    staking: undefined,
    connections: undefined,
    appRequests: undefined,
  });
}

export function updateWalletBalance<T extends GlobalState>(global: T, balance: ApiWalletBalance): T {
  const balances = global.wallet?.balances;
  if (!balances) return global;

  const index = balances.findIndex(({ asset }) => asset.id === balance.asset.id);
  const newBalances = index === -1 ? [...balances, balance] : balances.with(index, balance);
  return updateWallet(global, { balances: newBalances });
}

// A known transaction keeps its place in the history; a new one goes first
export function upsertWalletTransaction<T extends GlobalState>(global: T, transaction: ApiWalletTransaction): T {
  const transactions = global.wallet?.transactions;
  if (!transactions) return global;

  const index = transactions.findIndex(({ id }) => id === transaction.id);
  return updateWallet(global, {
    transactions: index === -1 ? [transaction, ...transactions] : transactions.with(index, transaction),
  });
}

export function addWalletAppRequest<T extends GlobalState>(global: T, request: ApiWalletAppRequest): T {
  const requests = global.wallet?.appRequests?.filter(({ id }) => id !== request.id) ?? [];
  return updateWallet(global, { appRequests: [...requests, request] });
}

export function removeWalletAppRequest<T extends GlobalState>(global: T, requestId: string): T {
  return updateWallet(global, { appRequests: global.wallet?.appRequests?.filter(({ id }) => id !== requestId) });
}

// A request that is gone from the list was answered elsewhere, so a window that still asks about it says so
export function updateWalletConnections<T extends GlobalState>(
  global: T, connections: ApiWalletConnection[], appRequests: ApiWalletAppRequest[],
): T {
  const openIds = new Set(appRequests.map(({ id }) => id));
  Object.values(global.byTabId).forEach(({ id: tabId, walletConnection: flow }) => {
    if (flow?.status !== 'ready' || !flow.request || openIds.has(flow.request.id)) return;
    global = updateTabState(global, { walletConnection: { ...flow, status: 'error', error: 'NOT_FOUND' } }, tabId);
  });

  return updateWallet(global, { connections, appRequests });
}

// A flow the user left meanwhile, or one that replaced it, keeps its own state
export function finishWalletConnection<T extends GlobalState>(
  global: T, tabId: number, pending: ConnectionFlow, update: Partial<ConnectionFlow>,
): T {
  if (selectTabState(global, tabId).walletConnection !== pending) return global;

  return updateTabState(global, { walletConnection: { ...pending, ...update } }, tabId);
}

export function appendWalletTransactions<T extends GlobalState>(
  global: T, transactions: ApiWalletTransaction[], nextOffset: string | undefined, shouldReplace?: boolean,
): T {
  const known = shouldReplace ? [] : global.wallet?.transactions ?? [];
  const knownIds = new Set(known.map(({ id }) => id));
  return updateWallet(global, {
    transactions: [...known, ...transactions.filter(({ id }) => !knownIds.has(id))],
    nextOffset,
  });
}

// Puts the card without the dropped stickers into the draft, which is then saved
export function filterWalletCardStickers<T extends GlobalState>(
  global: T, getIsKept: (address: string) => boolean,
): T {
  const address = selectWalletAddress(global);
  const decoration = selectOwnWalletCardDecoration(global);
  const layout = address && decoration && filterCardLayout(decoration, getIsKept);
  if (!layout) return global;

  return updateWallet(global, { cardDraft: { address, ...layout } });
}

// The backend drops an item that left the wallet from the saved card itself, so only the cached one needs it
export function filterSavedWalletCardStickers<T extends GlobalState>(
  global: T, getIsKept: (address: string) => boolean,
): T {
  const userId = global.currentUserId!;
  const card = global.users.fullInfoById[userId]?.walletCard;
  const layout = card && filterCardLayout(card, getIsKept);
  if (!layout) return global;

  return updateUserFullInfo(global, userId, { walletCard: { ...card, ...layout } });
}

function filterCardLayout(
  { stickers, backgroundAddress }: Pick<ApiWalletCard, 'stickers' | 'backgroundAddress'>,
  getIsKept: (address: string) => boolean,
) {
  if (!stickers) return undefined;

  const keptStickers = stickers.filter((sticker) => getIsKept(sticker.address));
  if (keptStickers.length === stickers.length) return undefined;

  return {
    stickers: keptStickers,
    backgroundAddress: backgroundAddress && getIsKept(backgroundAddress) ? backgroundAddress : undefined,
  };
}

export function updateWalletCollectibleGift<T extends GlobalState>(
  global: T, collectibleAddress: string, gift: ApiStarGiftUnique,
): T {
  const collectibles = global.wallet?.collectibles;
  if (!collectibles) return global;

  return updateWallet(global, {
    collectibles: collectibles.map((collectible) => (
      collectible.address === collectibleAddress && collectible.type === 'gift'
        ? { ...collectible, gift }
        : collectible
    )),
  });
}
