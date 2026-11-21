// SPDX-License-Identifier: GPL-3.0-only

import type { PeerRef } from './refs';
import type { WalletCollectible } from './wallet';

// A unit of value the backend moves or prices in: a chain's own coin, a token on a network, a unit of an eCash
// mint, the backend's credits or a national currency. Amounts are integers in the asset's minor units, as `bigint`,
// so no amount is ever rounded through a float.
export type AssetDescriptor = {
  // Stable and unique within the backend, such as `ln:sat`, `cashu:<mint>:sat` or `<chain>:<contract>`
  id: string;
  // Shown with amounts, such as `sat`, `XMR`, `USDC` or `EUR`
  symbol: string;
  // How many decimal places the major unit has: 0 for sats or credits, 2 for cents, 12 for piconero, 18 for wei
  decimals: number;
  name?: string;
  // The chain or layer the asset moves on
  network?: { id: string; name: string };
  // Who backs the asset: an eCash mint, a token contract or a custodian
  issuer?: { id: string; name?: string; url?: string };
  // A national currency; `symbol` is then its ISO 4217 code
  isFiat?: true;
};

export type Amount = {
  asset: AssetDescriptor;
  value: bigint;
};

// How value moves between two parties:
// - `address`: a transfer to an address on a network, as with on-chain coins and tokens
// - `invoice`: payment of a request the payee created, as with Lightning invoices, LNURL or payment URIs
// - `token`: a bearer token handed over and redeemed by whoever holds it, as with eCash
export type SettlementRail = 'address' | 'invoice' | 'token';

// Something the user can pay or redeem, as the adapter reads it from pasted or scanned text, or prepares for paying
// a user. The engine never parses addresses, invoices or tokens itself.
export type PaymentRequest = {
  rail: SettlementRail;
  asset: AssetDescriptor;
  // The address, the encoded invoice or the token, which the engine hands back to `WalletPort.send` or `claim`
  target: string;
  // Fixed by an invoice or carried by a token; absent when the payer chooses the amount
  amount?: bigint;
  // Bounds for an amount the payer chooses
  minAmount?: bigint;
  maxAmount?: bigint;
  // An invoice's description, or a note the request asks to send along
  memo?: string;
  // Unix seconds after which an invoice or a token can no longer be paid or claimed
  expiresAt?: number;
  // The target in an explorer
  url?: string;
  // The party paid, when the backend knows them
  payee?: { peer?: PeerRef; name?: string };
};

// What the user shows to get paid: an address or an invoice, as text and as a QR code
export type ReceiveTarget = {
  // Matches the incoming `WalletTransaction` that settles an invoice
  id: string;
  rail: 'address' | 'invoice';
  asset: AssetDescriptor;
  // Copied as text
  target: string;
  // Encoded in the QR code when it differs from `target`, such as a payment URI with the amount
  uri?: string;
  amount?: bigint;
  memo?: string;
  expiresAt?: number;
};

export type WalletBalance = {
  asset: AssetDescriptor;
  // Spendable now
  available: bigint;
  // On its way in, not spendable yet
  pending?: bigint;
  // How this asset is sent and received
  rails: SettlementRail[];
  // The balance's worth in the user's display currency, when the backend quotes one
  fiatValue?: Amount;
  // The price of one major unit in the currency of `fiatValue`. A float is enough: it only turns typed amounts into
  // approximate ones.
  fiatRate?: number;
};

export type WalletTransactionStatus = 'pending' | 'completed' | 'failed' | 'expired';

export type WalletTransaction = {
  id: string;
  asset: AssetDescriptor;
  rail: SettlementRail;
  isIncoming?: true;
  // Always positive; `isIncoming` gives the direction
  amount: bigint;
  fee?: bigint;
  date: number;
  status: WalletTransactionStatus;
  counterparty?: {
    peer?: PeerRef;
    target?: string;
    // A name for the target, such as a domain handle or a provider
    name?: string;
    // `topUp`: a provider the user bought the asset from; `gifts`: a collectible that moved from or to the user's own
    // received gifts; `staking`: the pool of `WalletPort.staking`, with `stakingAction`
    kind?: 'topUp' | 'gifts' | 'staking';
    // `withdrawalRequest` moves no funds: the pool pays it out later, as a separate `withdrawal`
    stakingAction?: 'deposit' | 'withdrawal' | 'withdrawalRequest';
  };
  memo?: string;
  // Only the two parties can read the memo; `WalletPort.readMemo` unlocks it
  isMemoPrivate?: true;
  // Set when an item moved instead of money; `amount` is then 0
  collectible?: WalletCollectible;
  // The wallet moved to new keys, and no money changed hands
  isKeyChange?: true;
  // Someone else paid `fee`, such as the backend's relayer
  isFeeSponsored?: true;
  // The `ReceiveTarget` this payment settles
  receiveId?: string;
  // A bearer token this transfer issued, which the receiver has not claimed yet
  token?: string;
  // A receipt or block explorer page
  url?: string;
};

export type PaymentQuote = {
  fee?: bigint;
  // What leaves the balance: the amount and the fee
  total: bigint;
  // Someone else pays the fee, within a daily allowance when there is one
  sponsorship?: { left?: number; perDay?: number };
};
