// SPDX-License-Identifier: GPL-3.0-only

import type {
  Amount, AssetDescriptor, PaymentQuote, PaymentRequest, ReceiveTarget, WalletBalance, WalletTransaction,
} from './assets';
import type { WalletConnectionsCapability, WalletConnectionsPort } from './connections';
import type { Page } from './entities';
import type { PhotoMedia, StickerMedia } from './media';
import type { PeerRef, UserRef } from './refs';

// What the `wallet` capability offers beyond balances and payments. Each key turns on its screens, and the member of
// `WalletPort` named next to it must be present. A simple wallet leaves them all out.
export type WalletCapability = {
  // `keys.recoveryPhrase`: the user can see the words that restore the wallet
  hasRecoveryPhrase?: true;
  // `keys.setBackup`: an encrypted copy of the keys with the backend, which the user turns on and off
  backup?: true;
  // `keys.rotation`: the wallet can move to new keys and keep its funds
  keyRotation?: true;
  // `keys.saved` and `keys.replace`: several wallets kept on the device, and restoring one from its words
  multiWallet?: true;
  // `collectibles`: unique items, such as NFTs, inscriptions or the app's own collectibles
  collectibles?: true;
  // `card`: a card with the wallet's balance on the owner's profile, decorated with collectibles
  profileCard?: {
    maxStickers: number;
    // The collections whose items may color the card; without it, any item with artwork may
    colorCollections?: { id: string; name: string }[];
  };
  // `card`: the balance next to the name on the owner's profile
  profileBalance?: true;
  // `connections`: apps the user lets see the wallet and ask it to pay or sign
  connections?: WalletConnectionsCapability;
  // `staking`: earning rewards on an asset lent to a pool
  staking?: true;
  // `topUp`: buying assets through a provider
  topUp?: true;
  // `readMemo`: memos only the two parties can read
  privateMemos?: true;
  // ISO 4217 codes of the currencies balances can be shown in; `balances` takes the user's choice. Without it the
  // wallet shows whatever `fiatValue` the backend gives.
  fiatCurrencies?: string[];
  // The terms of the wallet service, linked where the wallet introduces itself
  termsUrl?: string;
  // Schemes of payment URIs without the colon, such as `lightning`, `bitcoin`, `ethereum` or `ton`. Links with them
  // open the wallet, which gives the whole URI to `parse`.
  uriSchemes?: string[];
};

export type WalletState = {
  // `provisioning`: the backend is still creating the wallet
  status: 'provisioning' | 'ready' | 'unavailable';
  // Names the wallet once it is ready, such as its address, its public key or a node id. The engine shows it as
  // opaque text.
  id?: string;
  // Absent when the backend holds the keys and the user never sees them
  keys?: {
    // The words are kept on this device, behind the app passcode when there is one
    isOnDevice?: true;
    hasBackup?: true;
    canEnableBackup?: true;
    canExportPhrase?: true;
  };
};

// What the user typed to confirm a key operation. The engine checks the app passcode on its own first; an adapter that
// encrypts keys on the device may derive the encryption key from it. An operation that also needs the account password
// rejects with `UNAUTHORIZED` and `field: 'password'` until it gets one, and with `INVALID` and `field: 'password'`
// for a wrong one.
export type WalletCredentials = {
  passcode?: string;
  password?: string;
};

export type SavedWallet = {
  id: string;
  balance?: Amount;
};

// All key derivation, encryption and signing happen in the adapter. The engine shows the screens, carries the words
// between them and the adapter, and drops them when a screen closes.
export interface WalletKeysPort {
  // The words of the current wallet, or of the saved wallet `walletId`
  recoveryPhrase?(query: { walletId?: string } & WalletCredentials): Promise<string[]>;
  // The id of the wallet that `words` restore; `undefined` when they are not a valid phrase
  identifyPhrase?(words: string[]): Promise<string | undefined>;
  // Keeps the current wallet's words on this device, when neither the device nor a backup has them
  keepPhrase?(query: { words: string[] } & WalletCredentials): Promise<WalletState>;
  // `words` when turning the backup on needs them typed
  setBackup?(query: { isEnabled: boolean; words?: string[] } & WalletCredentials): Promise<WalletState>;
  // Two steps, so the user writes the new words down before the keys change
  rotation?: {
    fee(): Promise<Amount | undefined>;
    prepare(credentials: WalletCredentials): Promise<string[]>;
    confirm(credentials: WalletCredentials): Promise<WalletState>;
    cancel(): Promise<void>;
  };
  saved?: {
    // The wallets kept on this device besides the current one
    list(): Promise<SavedWallet[]>;
    remove(query: { walletId: string } & WalletCredentials): Promise<void>;
  };
  // Makes another wallet current: the one `words` restore, the saved `walletId`, or a new one without either. The
  // former one stays on the device with `shouldKeepCurrent`.
  replace?(query: { words?: string[]; walletId?: string; shouldKeepCurrent?: boolean } & WalletCredentials): Promise<
    WalletState>;
  // Removes every phrase from this device, before the app passcode that protects them goes
  forgetLocal?(): Promise<void>;
}

// How a collectible is drawn instead of a plain picture: an animated model over a patterned backdrop
export type CollectibleArtwork = {
  model: StickerMedia;
  modelName?: string;
  pattern?: StickerMedia;
  patternName?: string;
  backdropName?: string;
  // Six hexadecimal digits after `#`
  colors: { center: string; edge: string; pattern: string; text: string };
};

export type WalletCollectible = {
  // Stable and unique in the wallet, such as `<chain>:<contract>:<token id>` or an inscription id
  id: string;
  // `handle` and `number` are drawn as a name or a phone number when there is no picture
  kind?: 'handle' | 'number';
  name?: string;
  description?: string;
  collection?: { id: string; name?: string };
  // Its place in the collection
  number?: number;
  supply?: { issued: number; total: number };
  attributes?: { name: string; value: string }[];
  image?: PhotoMedia;
  artwork?: CollectibleArtwork;
  // What it was last valued at
  value?: Amount;
  // Its page on a marketplace or an explorer
  url?: string;
  // Shown among the gifts on the owner's profile
  isOnProfile?: true;
};

export interface WalletCollectiblesPort {
  list(query: { cursor?: string; limit: number }): Promise<Page<WalletCollectible>>;
  // `fee` is in the asset it is taken from
  quote(query: { collectibleId: string; request: PaymentRequest }): Promise<{ fee?: Amount }>;
  // `request` comes from `parse` or `recipientFor`; its amount is ignored
  send(query: { collectibleId: string; request: PaymentRequest; memo?: string } & WalletCredentials): Promise<
    WalletTransaction>;
  // Where a user takes collectibles, `undefined` when they cannot
  recipientFor(user: UserRef): Promise<PaymentRequest | undefined>;
  setOnProfile?(query: { collectibleId: string; isOnProfile: boolean }): Promise<void>;
  // Moves an item between the wallet and the account's received gifts, with the `gifts` capability
  toGifts?: {
    quote(collectibleId: string): Promise<{ fee?: Amount }>;
    move(query: { collectibleId: string } & WalletCredentials): Promise<WalletTransaction>;
  };
  fromGifts?: {
    quote(giftId: string): Promise<{ fee?: Amount }>;
    // With `shouldStayOnProfile` the item stays among the gifts on the owner's profile
    move(query: { giftId: string; shouldStayOnProfile?: boolean } & WalletCredentials): Promise<void>;
  };
}

export type WalletCardSticker = {
  collectible: WalletCollectible;
  // The center and size in percent of the card's width and height, and the rotation in degrees
  placement: { x: number; y: number; width: number; height: number; rotation: number };
};

export type WalletCard = {
  // The `WalletState.id` of the wallet it belongs to
  walletId: string;
  balance?: Amount;
  stickers?: WalletCardSticker[];
  // The sticker whose artwork colors the card
  backgroundId?: string;
};

export interface WalletCardPort {
  // `undefined` when the user has no card, or hides it
  get(user: UserRef): Promise<WalletCard | undefined>;
  save?(query: {
    stickers: { collectibleId: string; placement: WalletCardSticker['placement'] }[];
    backgroundId?: string;
  }): Promise<WalletCard>;
}

// The user's position in the pool. Amounts are in minor units of `asset`, which is one of the wallet's balances.
export type StakingPosition = {
  asset: AssetDescriptor;
  staked: bigint;
  // The part of `staked` the pool can pay out at once
  available: bigint;
  // Paid out to the balance after the current round
  pending: bigint;
  // The expected reward for a year as a share: 0.042 is 4.2%
  yearlyRate: number;
  // The pool pays rewards and delayed withdrawals when a round ends. `endsAt` is a Unix time, `duration` is in seconds.
  round: { endsAt: number; duration: number };
  minStake: bigint;
  minUnstake: bigint;
  // What staking leaves in the balance, such as the fee, so the most the user can stake is the balance without it
  stakeReserve?: bigint;
  // What the balance must hold for the fee of a withdrawal
  unstakeReserve?: bigint;
  // `halted`: the pool takes no requests; `depositsClosed`: it takes withdrawals only
  status?: 'halted' | 'depositsClosed';
};

export interface WalletStakingPort {
  // `undefined` when this user cannot stake
  position(): Promise<StakingPosition | undefined>;
  // With `isAll` the adapter counts the amount itself from the current balance or position. Rejects with `INVALID` and
  // `field: 'amount'` for an amount the pool refuses.
  stake(query: { amount: bigint; isAll?: boolean } & WalletCredentials): Promise<WalletTransaction>;
  unstake(query: { amount: bigint; isAll?: boolean } & WalletCredentials): Promise<WalletTransaction>;
}

// The user's own balances, held in whatever assets the backend supports. Each asset names the rails it settles on,
// which pick the screens: an address to send to, an invoice to pay or a token to hand over. Addresses, invoices,
// tokens and payment URIs are the adapter's to read and write; the engine shows them as opaque text and QR codes.
export interface WalletPort {
  // Without it the wallet is always ready and has no id to show
  state?(): Promise<WalletState>;
  // In the order to show them; the first one is the wallet's main asset
  balances(query?: { fiatCurrency?: string }): Promise<WalletBalance[]>;
  // Newest first; without `asset`, every asset's transactions
  history(query: { asset?: string; cursor?: string; limit: number; signal?: AbortSignal }): Promise<
    Page<WalletTransaction>>;
  // Reads an address, an invoice, a payment URI or a bearer token from pasted or scanned text. Names are read here
  // too: a handle, a domain handle or a name of the network's own naming system, such as `name.eth` or `name.ton`,
  // whose `payee` then names who it leads to.
  parse(input: string): Promise<PaymentRequest | undefined>;
  // How to pay a user in `asset`, such as their address or an invoice from their wallet; `undefined` when the user
  // cannot be paid in it
  requestFor?(user: UserRef, asset: string): Promise<PaymentRequest | undefined>;
  // The peers behind addresses, by address; an address nobody known holds is left out
  owners?(targets: string[]): Promise<Record<string, PeerRef>>;
  // An address, or an invoice for `amount` (any amount without it), with the `address` or `invoice` rail
  receive(query: { asset: string; rail: 'address' | 'invoice'; amount?: bigint; memo?: string }): Promise<
    ReceiveTarget>;
  // The fee and total of paying `request` with `amount`
  quote(request: PaymentRequest, amount: bigint): Promise<PaymentQuote>;
  // Pays an `address` or `invoice` request, or claims a `token` request into the balance. Rejects with
  // `INSUFFICIENT_FUNDS` or `EXPIRED` when it cannot.
  send(request: PaymentRequest, options: {
    amount: bigint;
    memo?: string;
    // With `privateMemos`: only the two parties can read the memo
    isMemoPrivate?: boolean;
    signal?: AbortSignal;
  } & WalletCredentials): Promise<WalletTransaction>;
  // With the `token` rail: takes `amount` off the balance as a bearer token to hand over
  issueToken?(query: { asset: string; amount: bigint; memo?: string } & WalletCredentials): Promise<
    WalletTransaction & { token: string }>;
  readMemo?(query: { transactionId: string } & WalletCredentials): Promise<string>;
  // A page of the provider that sells `asset`
  topUp?(query: { asset: string; fiatCurrency?: string }): Promise<{ url: string }>;

  keys?: WalletKeysPort;
  collectibles?: WalletCollectiblesPort;
  card?: WalletCardPort;
  connections?: WalletConnectionsPort;
  staking?: WalletStakingPort;
}
