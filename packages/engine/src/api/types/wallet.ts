// SPDX-License-Identifier: GPL-3.0-only

import type { ApiWebDocument } from './bots';
import type { ApiPeer } from './chats';
import type { ApiFormattedText } from './messages';
import type { ApiStarGiftUnique } from './stars';
import type { ApiMediaAreaCoordinates } from './stories';

// A unit of value: a chain's own coin, a token on a network, an eCash mint's unit, the backend's credits or a national
// currency. Amounts are integers in its minor units, so `decimals` places separate the major unit.
export interface ApiAsset {
  id: string;
  symbol: string;
  decimals: number;
  name?: string;
  network?: { id: string; name: string };
  // An eCash mint, a token contract or a custodian
  issuer?: { id: string; name?: string; url?: string };
  // `symbol` is then an ISO 4217 code
  isFiat?: true;
}

export interface ApiAmount {
  asset: ApiAsset;
  value: bigint;
}

// `address`: a transfer to an address; `invoice`: payment of a request the payee made; `token`: a bearer token
export type ApiSettlementRail = 'address' | 'invoice' | 'token';

// What the user can pay or claim, read by the backend from pasted or scanned text
export interface ApiPaymentRequest {
  rail: ApiSettlementRail;
  asset: ApiAsset;
  // Handed back unchanged to pay or claim it
  target: string;
  // Fixed by an invoice or carried by a token; absent when the payer picks it
  amount?: bigint;
  minAmount?: bigint;
  maxAmount?: bigint;
  memo?: string;
  expiresAt?: number;
  // The target in an explorer
  url?: string;
  payee?: { peerId?: string; name?: string };
}

// An address or invoice the user shows to get paid
export interface ApiReceiveTarget {
  id: string;
  rail: 'address' | 'invoice';
  asset: ApiAsset;
  target: string;
  // What the QR code encodes, when it differs from `target`
  uri?: string;
  amount?: bigint;
  memo?: string;
  expiresAt?: number;
}

export interface ApiWalletBalance {
  asset: ApiAsset;
  available: bigint;
  pending?: bigint;
  rails: ApiSettlementRail[];
  fiatValue?: ApiAmount;
  // The price of one major unit in the currency of `fiatValue`
  fiatRate?: number;
}

export type ApiWalletStatus = 'provisioning' | 'ready' | 'unavailable';

export interface ApiWalletState {
  status: ApiWalletStatus;
  // Names the wallet once it is ready, such as its address or its public key; opaque text to the engine
  address?: string;
  // Absent when the backend holds the keys and the user never sees them
  hasKeys?: boolean;
  hasLocalSecret?: boolean;
  isBackupEnabled?: boolean;
  canExportPhrase?: boolean;
  canEnableBackup?: boolean;
}

export type ApiWalletTransactionPeer =
  | { type: 'user'; userId: string; address?: string; domain?: string }
  | { type: 'address'; address: string; domain?: string }
  | { type: 'onramp'; address?: string; domain?: string; providerName: string }
  | { type: 'channel'; channelId: string; address?: string; domain?: string }
  // The other side is the user's own received gifts, which a collectible moved from or to
  | { type: 'gifts' }
  | { type: 'staking'; action: ApiWalletStakingAction }
  // An invoice or a token whose other side has no name. `domain` is a name the backend gives it.
  | { type: 'unsupported'; address?: string; domain?: string };

// `withdrawPending` moves no funds: the pool pays the request out when the round closes, as a separate `withdraw`
export type ApiWalletStakingAction = 'deposit' | 'withdraw' | 'withdrawPending';

export type ApiWalletStakingOperation = 'stake' | 'unstake';

// The position in the staking pool. Amounts are in the minor units of `asset`.
export interface ApiWalletStakingInfo {
  asset: ApiAsset;
  // The pool takes no operations
  isHalted?: boolean;
  areDepositsClosed?: boolean;
  // A share per year, not a percentage: 0.114 is 11.4%. An estimate for the current round.
  apr: number;
  staked: bigint;
  // The part of `staked` that the pool can pay out at once
  available: bigint;
  // Paid out to the wallet after `roundClosesAt`
  pending: bigint;
  // Unix seconds
  roundClosesAt: number;
  // In seconds. The pool pays the rewards once per round.
  roundDuration: number;
  minStake: bigint;
  minUnstake: bigint;
  // What a stake leaves in the balance, such as its fee
  stakeReserve: bigint;
  // What the balance must hold for the fee of a withdrawal
  unstakeReserve: bigint;
}

export interface ApiWalletTransaction {
  id: string;
  asset: ApiAsset;
  rail: ApiSettlementRail;
  isIncoming: boolean;
  isPending?: boolean;
  isFailed?: boolean;
  // The receive target or the token ran out before anyone used it
  isExpired?: boolean;
  isGasless?: boolean;
  isKeyChange?: boolean;
  peer: ApiWalletTransactionPeer;
  // In minor units of `asset`, always positive; the sign is derived from `isIncoming`
  amount: bigint;
  fee?: bigint;
  comment?: string;
  // Only the two parties can read the comment, see `decryptWalletComment`
  hasEncryptedComment?: boolean;
  // Unix seconds
  timestamp: number;
  // Set for a collectible transfer, whose `amount` is 0
  collectible?: ApiWalletCollectible;
  // The receive target this payment settles
  receiveId?: string;
  // A bearer token this transfer issued, until someone claims it
  token?: string;
  // The transaction in an explorer
  url?: string;
}

// A wallet whose phrase is kept on this device
export interface ApiWalletSavedWallet {
  address: string;
  balance?: ApiAmount;
}

export type ApiWalletCollectible = {
  // Stable and unique in the wallet; opaque text to the engine
  address: string;
  name?: string;
  description?: string;
  attributes?: { traitType: string; value: string }[];
  image?: ApiWebDocument;
  imageSmall?: ApiWebDocument;
  // Where the backend lists the item, such as a marketplace or an explorer
  marketUrl?: string;
} & (
  // `gift` is set for an item with artwork, which can go on the card
  | { type: 'gift'; gift?: ApiStarGiftUnique }
  | { type: 'username' | 'number' | 'other' }
);

export interface ApiWalletCardSticker {
  // The `ApiWalletCollectible.address`
  address: string;
  coordinates: ApiMediaAreaCoordinates;
  gift: ApiStarGiftUnique;
}

export interface ApiWalletCard {
  // The `ApiWalletState.address` of the wallet it belongs to
  address: string;
  balance?: ApiAmount;
  stickers?: ApiWalletCardSticker[];
  // One of the stickers, whose gift colors the card
  backgroundAddress?: string;
}

// An app, a site or a service that uses the wallet over the backend's connection protocol
export interface ApiConnectedApp {
  name?: string;
  // The engine shows its host
  url?: string;
  icon?: ApiWebDocument;
}

// What an app may spend without asking
export interface ApiSpendingAllowance {
  amount: ApiAmount;
  period?: 'day' | 'week' | 'month' | 'year';
}

export interface ApiWalletConnection {
  id: string;
  app: ApiConnectedApp;
  allowance?: ApiSpendingAllowance;
}

export interface ApiWalletConnectionProposal {
  id: string;
  app: ApiConnectedApp;
  allowance?: ApiSpendingAllowance;
  isSignInRequested?: true;
}

export interface ApiAppPayment {
  target: string;
  amount: ApiAmount;
  memo?: string;
  contractData?: string;
  deploymentData?: string;
}

export interface ApiAppPaymentEffect {
  type: 'withdrawal' | 'deposit' | 'transfer' | 'refund' | 'contractCall' | 'contractDeployment' | 'collectible'
    | 'token' | 'other';
  amount?: ApiAmount;
  target?: string;
}

export type ApiAppRequestContent =
  | {
    type: 'payment';
    payments: ApiAppPayment[];
    fee?: ApiAmount;
    // What a dry run says, when the network can make one
    simulation?: { status: 'complete' | 'incomplete' | 'failed'; effects: ApiAppPaymentEffect[] };
    // The app gets the signed payment and may send it later
    isOnlySigned?: true;
  }
  | { type: 'signature'; text?: string; data?: string }
  | { type: 'unsupported' };

export interface ApiWalletAppRequest {
  id: string;
  connectionId: string;
  app: ApiConnectedApp;
  expiresAt?: number;
  // Absent until the user unlocks the request
  content?: ApiAppRequestContent;
}

export interface ApiPaymentQuote {
  fee?: bigint;
  total: bigint;
  // Someone else pays the fee, within a daily allowance when there is one
  sponsorship?: { left?: number; perDay?: number };
}

// What the user typed to confirm a wallet operation
export interface ApiWalletCredentials {
  passcode?: string;
  password?: string;
}

export type ApiWalletError = 'INSUFFICIENT_FUNDS' | 'EXPIRED' | 'INVALID_AMOUNT' | 'INVALID_TARGET'
  | 'PASSCODE_INVALID' | 'PASSCODE_LOCKED' | 'PASSWORD_INVALID' | 'PASSWORD_MISSING' | 'WRONG_PHRASE' | 'NOT_FOUND'
  | 'NOT_ALLOWED' | 'CARD_DECLINED' | 'UNSUPPORTED' | 'FAILED';

export type ApiWalletResult<T> = T | { error: ApiWalletError };

// Something the user buys from the backend
export type ApiCheckoutSubject =
  | { type: 'tier'; planId: string; recipient?: ApiPeer }
  | { type: 'credits'; optionId: string }
  | {
    type: 'gift';
    giftId: string;
    recipient: ApiPeer;
    message?: ApiFormattedText;
    isAnonymous?: true;
  }
  | { type: 'message'; chat: ApiPeer; messageId: number };

export type ApiSettlementOption =
  | { id: string; kind: 'balance'; amount: ApiAmount }
  | { id: string; kind: 'request'; request: ApiPaymentRequest }
  | { id: string; kind: 'card'; total: ApiAmount }
  | { id: string; kind: 'external'; url: string };

export interface ApiCheckout {
  id: string;
  title: string;
  description?: string;
  price: ApiAmount;
  options: ApiSettlementOption[];
  expiresAt?: number;
}

export type ApiCheckoutStatus = 'paid' | 'pending' | 'failed' | 'expired';
