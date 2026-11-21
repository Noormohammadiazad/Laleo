// SPDX-License-Identifier: GPL-3.0-only

import type {
  AssetDescriptor, CreditTopUpOption, SettlementRail, TierPlan, WalletTransaction,
} from '@laleo/protocol';

import { PEERS } from '.';

const HOUR = 3600;

export const USD: AssetDescriptor = {
  id: 'fiat:USD', symbol: 'USD', decimals: 2, name: 'US Dollar', isFiat: true,
};

// The currencies balances can be shown in, with their price in US cents
export const FIAT_CURRENCIES: Record<string, { asset: AssetDescriptor; cents: bigint }> = {
  USD: { asset: USD, cents: 100n },
  EUR: {
    asset: {
      id: 'fiat:EUR', symbol: 'EUR', decimals: 2, name: 'Euro', isFiat: true,
    },
    cents: 125n,
  },
};

// The tier every plan leads to
export const PLUS_TIER_ID = 'plus';

export const CREDITS_ASSET: AssetDescriptor = {
  id: 'credits', symbol: 'CRD', decimals: 0, name: 'Credits',
};

// One asset per settlement paradigm, on made-up networks and a made-up mint, with fixture formats that nothing
// outside this adapter accepts:
// - invoices: `lnfix1<amount>n<id>`, optionally behind `lightning:`; amount `0` lets the payer choose
// - tokens: `cashufix<amount>n<id>`
// - names: `<user>.tcn`, and the domain handles of users, which lead to their coin address
// - payment URIs: `testcoin:<address>?amount=<major units>&memo=<text>`
// - addresses: `0x` and 40 hex digits for the dollar token, `tcn1` and 38 lowercase letters or digits for the coin
export const WALLET_ASSETS = {
  lightning: {
    id: 'ln:sat',
    symbol: 'sat',
    decimals: 0,
    name: 'Lightning',
    network: { id: 'lightning-fixture', name: 'Lightning (demo)' },
  },
  ecash: {
    id: 'cashu:mint.laleo.test:sat',
    symbol: 'sat',
    decimals: 0,
    name: 'eCash',
    issuer: { id: 'https://mint.laleo.test', name: 'Demo Mint', url: 'https://mint.laleo.test' },
  },
  dollar: {
    id: 'l2:laleo-fixture:tusd',
    symbol: 'tUSD',
    decimals: 6,
    name: 'Test Dollar',
    network: { id: 'laleo-l2', name: 'Laleo L2 (demo)' },
    issuer: { id: '0x00000000000000000000000000000000000a11e0', name: 'Test Dollar contract' },
  },
  coin: {
    id: 'chain:laleo-fixture:tcn',
    symbol: 'TCN',
    decimals: 12,
    name: 'Test Coin',
    network: { id: 'laleo-testnet', name: 'Laleo Testnet (demo)' },
  },
} satisfies Record<string, AssetDescriptor>;

export type WalletAssetKey = keyof typeof WALLET_ASSETS;

type AssetSpec = {
  rails: SettlementRail[];
  balance: bigint;
  // US cents per `per` minor units, for the balance's fiat value
  rate: { cents: bigint; per: bigint };
  // A transfer's fee, for the `address` rail
  fee?: bigint;
  // The current user's own address, for the `address` rail
  address?: string;
  addressRegex?: RegExp;
  buildUserAddress?: (userId: string) => string;
};

export const ASSET_SPECS: Record<WalletAssetKey, AssetSpec> = {
  lightning: {
    rails: ['invoice'],
    balance: 125_000n,
    rate: { cents: 6_000_000n, per: 100_000_000n },
  },
  ecash: {
    rails: ['token'],
    balance: 21_000n,
    rate: { cents: 6_000_000n, per: 100_000_000n },
  },
  dollar: {
    rails: ['address'],
    balance: 48_250_000n,
    rate: { cents: 100n, per: 1_000_000n },
    fee: 20_000n,
    address: '0x5e1f000000000000000000000000000000000100',
    addressRegex: /^0x[0-9a-f]{40}$/i,
    buildUserAddress: (userId) => `0x${userId.padStart(40, '0')}`,
  },
  coin: {
    rails: ['address'],
    balance: 3_141_592_653_589n,
    rate: { cents: 15_000n, per: 1_000_000_000_000n },
    fee: 50_000_000n,
    address: 'tcn1nika0000000000000000000000000000000000',
    addressRegex: /^tcn1[0-9a-z]{38}$/,
    buildUserAddress: (userId) => `tcn1${userId.padStart(38, '0')}`,
  },
};

export const INVOICE_REGEX = /^(?:lightning:)?(lnfix1(\d+)n([0-9a-z]+))$/i;
export const TOKEN_REGEX = /^cashufix(\d+)n([0-9a-z]+)$/i;
export const COIN_URI_REGEX = /^testcoin:(tcn1[0-9a-z]{38})(?:\?(.*))?$/i;
export const COIN_NAME_REGEX = /^([a-z][a-z0-9_]*)\.tcn$/i;
export const INVOICE_TTL = 600;
// One percent of an invoice's amount, at least one sat
export const INVOICE_FEE_DIVISOR = 100n;
// What an invoice without an amount is paid with when the scripted payer pays it
export const SCRIPTED_INVOICE_PAYMENT = 1_000n;

export const TIER_PLANS: TierPlan[] = [
  { id: 'yearly', periodMonths: 12, price: { asset: USD, value: 3999n } },
  { id: 'monthly', periodMonths: 1, price: { asset: USD, value: 499n } },
];

export const CREDITS_BALANCE = 1250n;
export const TOP_UP_OPTIONS: CreditTopUpOption[] = [
  { id: 'credits-100', credits: 100n, price: { asset: USD, value: 199n } },
  { id: 'credits-500', credits: 500n, price: { asset: USD, value: 899n } },
  { id: 'credits-1000', credits: 1000n, price: { asset: USD, value: 1699n } },
  {
    id: 'credits-2500', credits: 2500n, price: { asset: USD, value: 3999n }, isExtended: true,
  },
];
// A credit is worth a cent when a purchase priced in dollars is paid with credits
export const CREDITS_PER_CENT = 1n;

export const GIFT_SPECS = [
  { id: 'gift-orbit', emoji: '🪐', title: 'Orbit', price: 15n },
  { id: 'gift-rose', emoji: '🌹', title: 'Rose', price: 50n },
  { id: 'gift-lamp', emoji: '🪔', title: 'Lamp', price: 100n },
  {
    id: 'gift-comet', emoji: '☄️', title: 'Comet', price: 500n, supply: { total: 1000, remaining: 312 },
  },
];

// The tUSD it takes to pay a cent
export const DOLLAR_MINOR_PER_CENT = 10_000n;

export function buildWalletHistory(epoch: number): WalletTransaction[] {
  const { lightning, ecash, dollar, coin } = WALLET_ASSETS;

  return [
    {
      id: 'tx-ln-3', asset: lightning, rail: 'invoice', isIncoming: true, amount: 21_000n, date: epoch - 2 * HOUR,
      status: 'completed', counterparty: { peer: PEERS.leila }, memo: 'Lunch 🍜',
    },
    {
      id: 'tx-tusd-2', asset: dollar, rail: 'address', amount: 12_500_000n, fee: ASSET_SPECS.dollar.fee,
      date: epoch - 5 * HOUR, status: 'completed', counterparty: { peer: PEERS.alex },
    },
    {
      id: 'tx-cashu-1', asset: ecash, rail: 'token', isIncoming: true, amount: 5_000n, date: epoch - 26 * HOUR,
      status: 'completed', counterparty: { peer: PEERS.omar },
    },
    {
      id: 'tx-ln-2', asset: lightning, rail: 'invoice', amount: 2_100n, fee: 21n, date: epoch - 30 * HOUR,
      status: 'completed', memo: 'Coffee',
    },
    {
      id: 'tx-tcn-1', asset: coin, rail: 'address', isIncoming: true, amount: 1_000_000_000_000n,
      date: epoch - 50 * HOUR, status: 'completed',
      counterparty: { target: ASSET_SPECS.coin.buildUserAddress!(PEERS.hana.id) },
    },
    {
      id: 'tx-ln-1', asset: lightning, rail: 'invoice', amount: 9_000n, date: epoch - 75 * HOUR, status: 'failed',
      memo: 'No route',
    },
  ];
}
