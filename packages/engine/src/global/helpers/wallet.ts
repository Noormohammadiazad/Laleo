import type {
  ApiAmount, ApiPaymentRequest, ApiSettlementRail, ApiWalletBalance, ApiWalletCardSticker, ApiWalletError,
  ApiWalletTransaction, ApiWalletTransactionPeer,
} from '../../api/types';
import type { RegularLangKey } from '../../types/language';
import type { TabState } from '../types';

export type WalletCardLayout = {
  stickers?: ApiWalletCardSticker[];
  backgroundAddress?: string;
};

// `walletUserRequests` keeps where the user takes collectibles under this key, next to the requests per asset
export const COLLECTIBLE_REQUEST_KEY = 'collectible';

// Positions closer than this are the same, so an edit back to the saved card is not saved again
const CARD_LAYOUT_TOLERANCE = 1e-6;
const CARD_COORDINATE_KEYS = ['x', 'y', 'width', 'height', 'rotation', 'radius'] as const;

export const WALLET_ERROR_LANG_KEYS: Record<ApiWalletError, RegularLangKey> = {
  INSUFFICIENT_FUNDS: 'WalletErrorInsufficientFunds',
  EXPIRED: 'WalletErrorExpired',
  INVALID_AMOUNT: 'WalletErrorInvalidAmount',
  INVALID_TARGET: 'WalletErrorInvalidTarget',
  PASSCODE_INVALID: 'WalletPasscodeInvalid',
  PASSCODE_LOCKED: 'PasscodeTooManyAttempts',
  PASSWORD_INVALID: 'ErrorIncorrectPassword',
  PASSWORD_MISSING: 'ErrorPasswordMissing',
  WRONG_PHRASE: 'WalletWrongPhraseError',
  NOT_FOUND: 'WalletErrorNotFound',
  NOT_ALLOWED: 'WalletErrorNotAllowed',
  CARD_DECLINED: 'CheckoutCardDeclined',
  UNSUPPORTED: 'WalletErrorUnsupported',
  FAILED: 'ErrorUnexpected',
};

export const WALLET_RAIL_LANG_KEYS: Record<ApiSettlementRail, RegularLangKey> = {
  address: 'WalletRailAddress',
  invoice: 'WalletRailInvoice',
  token: 'WalletRailToken',
};

// The receive target and fee in tab state answer the request with the same key
export function buildWalletReceiveKey(assetId: string, rail: ApiSettlementRail, amount?: bigint, memo?: string) {
  return [assetId, rail, amount ?? '', memo ?? ''].join('\n');
}

export function buildWalletTransferFeeKey(
  { asset, rail, target }: ApiPaymentRequest, amount: bigint, collectibleAddress?: string,
) {
  return [asset.id, rail, target, amount, collectibleAddress ?? ''].join('\n');
}

// The worth of every balance, when the backend quotes each of them in the same currency
export function getWalletFiatTotal(balances?: ApiWalletBalance[]): ApiAmount | undefined {
  const asset = balances?.[0]?.fiatValue?.asset;
  if (!asset || !balances.every(({ fiatValue }) => fiatValue?.asset.id === asset.id)) return undefined;

  return { asset, value: balances.reduce((sum, { fiatValue }) => sum + fiatValue!.value, 0n) };
}

export function getIsWalletTransferSubmitted(flow?: TabState['walletTransfer'] | TabState['walletStaking']) {
  return flow?.status === 'pending' || flow?.status === 'done';
}

export function getAreWalletCardLayoutsEqual(first?: WalletCardLayout, second?: WalletCardLayout) {
  if (first?.backgroundAddress !== second?.backgroundAddress) return false;

  const firstStickers = first?.stickers || [];
  const secondStickers = second?.stickers || [];
  if (firstStickers.length !== secondStickers.length) return false;

  return firstStickers.every(({ address, coordinates }, i) => {
    const other = secondStickers[i];

    return address === other.address && CARD_COORDINATE_KEYS.every((key) => (
      Math.abs((coordinates[key] ?? 0) - (other.coordinates[key] ?? 0)) < CARD_LAYOUT_TOLERANCE
    ));
  });
}

export function getWalletPeerId(peer: ApiWalletTransactionPeer) {
  if (peer.type === 'user') return peer.userId;
  if (peer.type === 'channel') return peer.channelId;

  return undefined;
}

export function getWalletGiftMoveKey({ peer, isIncoming }: ApiWalletTransaction): RegularLangKey | undefined {
  if (peer.type !== 'gifts') return undefined;

  return isIncoming ? 'WalletTransactionMovedFromProfile' : 'WalletTransactionMovedToProfile';
}
