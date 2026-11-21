// SPDX-License-Identifier: GPL-3.0-only

import type {
  AppRequestContent, ConnectedApp, PhotoMedia, SpendingAllowance, WalletConnectionProposal,
} from '@laleo/protocol';

import { buildMedia } from './media';
import { WALLET_ASSETS } from './money';

// The fixture's own connection links: `testconnect:<code>`, each code a kind of app or answer
export const CONNECTION_SCHEME = 'testconnect';
export const CONNECTION_LINK_REGEX = /^testconnect:([a-z]+)$/i;
export const EXPIRED_CONNECTION_CODE = 'expired';

const ICON_MEDIA_ID = '720000';
const ICON_SIZE = 640;

export const APPS = {
  ledger: { name: 'Ledger Lane', url: 'https://ledgerlane.example/app', icon: ICON_MEDIA_ID },
  podfan: { name: 'Podfan', url: 'https://podfan.example' },
  shop: { name: 'Pocket Shop', url: 'https://shop.pocket.example/connect' },
  forum: { name: 'Quiet Forum', url: 'https://forum.quiet.example' },
};

export const PODFAN_ALLOWANCE: SpendingAllowance = {
  amount: { asset: WALLET_ASSETS.lightning, value: 10_000n }, period: 'month',
};

const PROPOSAL_SPECS: Record<string, Omit<WalletConnectionProposal, 'id' | 'app'> & { app: keyof typeof APPS }> = {
  shop: { app: 'shop' },
  forum: { app: 'forum', isSignInRequested: true },
  podfan: { app: 'podfan', allowance: PODFAN_ALLOWANCE },
};

const SWAP_AMOUNT = { asset: WALLET_ASSETS.dollar, value: 2_500_000n };
const SWAP_FEE = { asset: WALLET_ASSETS.dollar, value: 30_000n };
const SWAP_TARGET = `0x${'c0'.repeat(20)}`;

// A contract call that swaps dollars for coins, with what the dry run says about it
export const SWAP_REQUEST: AppRequestContent = {
  type: 'payment',
  payments: [{ target: SWAP_TARGET, amount: SWAP_AMOUNT, contractData: '0xa9059cbb00000000c0c0c0c0' }],
  fee: SWAP_FEE,
  simulation: {
    status: 'complete',
    effects: [
      { type: 'contractCall', amount: SWAP_AMOUNT, target: SWAP_TARGET },
      { type: 'deposit', amount: { asset: WALLET_ASSETS.coin, value: 16_000_000_000n } },
    ],
  },
};

export const SIGN_REQUEST: AppRequestContent = {
  type: 'signature', text: 'Sign in to Ledger Lane\nNonce: 7f3a91c2',
};

export function buildApp(key: keyof typeof APPS): ConnectedApp {
  const { name, url, ...rest } = APPS[key];
  const iconId = 'icon' in rest ? rest.icon : undefined;
  return {
    name,
    url,
    icon: iconId ? buildMedia({
      kind: 'photo', id: iconId, width: ICON_SIZE, height: ICON_SIZE,
    }) as PhotoMedia : undefined,
  };
}

export function buildProposal(code: string, id: string): WalletConnectionProposal | undefined {
  const spec = PROPOSAL_SPECS[code];
  return spec && { ...spec, id, app: buildApp(spec.app) };
}
