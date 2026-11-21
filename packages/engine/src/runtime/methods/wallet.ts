// SPDX-License-Identifier: GPL-3.0-only

import type { WalletKeysPort, WalletPort } from '@laleo/protocol';
import { isProtocolError, ProtocolError } from '@laleo/protocol';

import type { ApiWalletCollectible, ApiWalletError } from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import {
  buildApiAmount, buildApiPaymentRequest, buildApiReceiveTarget, buildPaymentRequest,
} from '../normalize/money';
import {
  buildApiPaymentQuote, buildApiSavedWallet, buildApiWalletBalance, buildApiWalletCard, buildApiWalletCollectible,
  buildApiWalletStaking, buildApiWalletState, buildApiWalletTransaction,
} from '../normalize/wallet';
import { buildDeliveredUsers, deliverPeers, requireUserRef } from '../runtime';

const TRANSACTIONS_LIMIT = 50;
const COLLECTIBLES_LIMIT = 50;

export const WALLET_METHODS = {
  // A wallet that reports no state is always ready and names itself nowhere
  async fetchWalletState(runtime) {
    const { wallet } = runtime.adapter;
    if (!wallet) return undefined;

    return buildApiWalletState(await wallet.state?.() ?? { status: 'ready' });
  },

  async fetchWalletBalances(runtime, { fiatCurrency }) {
    const balances = await runtime.adapter.wallet?.balances({ fiatCurrency });
    return balances?.map(buildApiWalletBalance);
  },

  async fetchWalletTransactions(runtime, { assetId, offset, limit = TRANSACTIONS_LIMIT }) {
    const page = await runtime.adapter.wallet?.history({ asset: assetId, cursor: offset, limit });
    if (!page) return undefined;

    deliverPeers(runtime, page.users, page.chats);
    return {
      transactions: page.items.map((item) => buildApiWalletTransaction(runtime.context, item)),
      nextOffset: page.next,
    };
  },

  async fetchWalletOwners(runtime, { addresses }) {
    const owners = await runtime.adapter.wallet?.owners?.(addresses);
    if (!owners) return undefined;

    const userRefs = Object.values(owners).flatMap((ref) => (ref.kind === 'user' ? [{ ...ref, kind: ref.kind }] : []));
    const users = buildDeliveredUsers(runtime, userRefs.length ? await runtime.adapter.peers.users(userRefs) : []);
    const peerIdsByAddress = Object.fromEntries(
      Object.entries(owners).map(([address, ref]) => [address, runtime.context.identity.toEngineId(ref)]),
    );
    return { peerIdsByAddress, users };
  },

  async parseWalletInput(runtime, input) {
    const request = await runtime.adapter.wallet?.parse(input);
    return request && buildApiPaymentRequest(runtime.context, request);
  },

  async fetchWalletUserRequest(runtime, { user, assetId }) {
    const request = await runtime.adapter.wallet?.requestFor?.(requireUserRef(runtime, user.id), assetId);
    return request && buildApiPaymentRequest(runtime.context, request);
  },

  createWalletReceiveTarget(runtime, query) {
    return callWallet(runtime, async (wallet) => buildApiReceiveTarget(await wallet.receive(query)));
  },

  quoteWalletPayment(runtime, { request, amount }) {
    return callWallet(runtime, async (wallet) => (
      buildApiPaymentQuote(await wallet.quote(buildPaymentRequest(runtime.context, request), amount))
    ));
  },

  sendWalletPayment(runtime, { request, ...options }) {
    return callWallet(runtime, async (wallet) => {
      const transaction = await wallet.send(buildPaymentRequest(runtime.context, request), options);
      return buildApiWalletTransaction(runtime.context, transaction);
    });
  },

  async fetchWalletStaking(runtime) {
    const position = await runtime.adapter.wallet?.staking?.position();
    return position && buildApiWalletStaking(position);
  },

  sendWalletStaking(runtime, { operation, ...query }) {
    return callWallet(runtime, async (wallet) => (
      buildApiWalletTransaction(runtime.context, await requirePart(wallet.staking)[operation](query))
    ));
  },

  issueWalletToken(runtime, { assetId, ...query }) {
    return callWallet(runtime, async (wallet) => {
      const issueToken = requirePart(wallet.issueToken);
      return buildApiWalletTransaction(runtime.context, await issueToken({ asset: assetId, ...query }));
    });
  },

  decryptWalletComment(runtime, query) {
    return callWallet(runtime, async (wallet) => ({ comment: await requirePart(wallet.readMemo)(query) }));
  },

  fetchWalletTopUpUrl(runtime, { assetId, fiatCurrency }) {
    return callWallet(runtime, (wallet) => requirePart(wallet.topUp)({ asset: assetId, fiatCurrency }));
  },

  exportWalletRecoveryPhrase(runtime, { address, ...credentials }) {
    return callKeys(runtime, async (keys) => ({
      words: await requirePart(keys.recoveryPhrase)({ walletId: address, ...credentials }),
    }));
  },

  async identifyWalletPhrase(runtime, { words }) {
    const address = await runtime.adapter.wallet?.keys?.identifyPhrase?.(words);
    return address !== undefined ? { address } : undefined;
  },

  keepWalletPhrase(runtime, query) {
    return callKeys(runtime, async (keys) => buildApiWalletState(await requirePart(keys.keepPhrase)(query)));
  },

  setWalletBackup(runtime, query) {
    return callKeys(runtime, async (keys) => buildApiWalletState(await requirePart(keys.setBackup)(query)));
  },

  async fetchWalletKeyRotationFee(runtime) {
    const fee = await runtime.adapter.wallet?.keys?.rotation?.fee();
    return fee && buildApiAmount(fee);
  },

  prepareWalletKeyRotation(runtime, credentials) {
    return callKeys(runtime, async (keys) => ({ words: await requirePart(keys.rotation).prepare(credentials) }));
  },

  confirmWalletKeyRotation(runtime, credentials) {
    return callKeys(runtime, async (keys) => (
      buildApiWalletState(await requirePart(keys.rotation).confirm(credentials))
    ));
  },

  async cancelWalletKeyRotation(runtime) {
    await runtime.adapter.wallet?.keys?.rotation?.cancel();
  },

  async fetchSavedWallets(runtime) {
    const wallets = await runtime.adapter.wallet?.keys?.saved?.list();
    return wallets?.map(buildApiSavedWallet);
  },

  removeSavedWallet(runtime, { address, ...credentials }) {
    return callKeys(runtime, async (keys) => {
      await requirePart(keys.saved).remove({ walletId: address, ...credentials });
      return { address };
    });
  },

  replaceWallet(runtime, { savedAddress, shouldSaveCurrent, ...query }) {
    return callKeys(runtime, async (keys) => buildApiWalletState(await requirePart(keys.replace)({
      ...query, walletId: savedAddress, shouldKeepCurrent: shouldSaveCurrent,
    })));
  },

  async forgetWalletKeys(runtime) {
    const { wallet } = runtime.adapter;
    await wallet?.keys?.forgetLocal?.();
    const state = await wallet?.state?.();
    return state && buildApiWalletState(state);
  },

  async fetchWalletCollectibles(runtime, { offset, limit = COLLECTIBLES_LIMIT }) {
    const page = await runtime.adapter.wallet?.collectibles?.list({ cursor: offset, limit });
    if (!page) return undefined;

    return {
      collectibles: page.items.map((item): ApiWalletCollectible => buildApiWalletCollectible(runtime.context, item)),
      nextOffset: page.next,
    };
  },

  async fetchWalletCollectibleRequest(runtime, { user }) {
    const request = await runtime.adapter.wallet?.collectibles?.recipientFor(requireUserRef(runtime, user.id));
    return request && buildApiPaymentRequest(runtime.context, request);
  },

  quoteWalletCollectible(runtime, { address, request }) {
    return callWallet(runtime, async (wallet) => buildApiFee(await requirePart(wallet.collectibles).quote({
      collectibleId: address, request: buildPaymentRequest(runtime.context, request),
    })));
  },

  sendWalletCollectible(runtime, { address, request, ...options }) {
    return callWallet(runtime, async (wallet) => {
      const transaction = await requirePart(wallet.collectibles).send({
        collectibleId: address, request: buildPaymentRequest(runtime.context, request), ...options,
      });
      return buildApiWalletTransaction(runtime.context, transaction);
    });
  },

  setWalletCollectibleOnProfile(runtime, { address, isOnProfile }) {
    return callWallet(runtime, async (wallet) => {
      await requirePart(requirePart(wallet.collectibles).setOnProfile)({ collectibleId: address, isOnProfile });
      return { isOnProfile };
    });
  },

  quoteWalletGiftMove(runtime, move) {
    return callWallet(runtime, async (wallet) => {
      const { toGifts, fromGifts } = requirePart(wallet.collectibles);
      return buildApiFee('address' in move
        ? await requirePart(toGifts).quote(move.address) : await requirePart(fromGifts).quote(move.giftId));
    });
  },

  moveWalletCollectibleToGifts(runtime, { address, ...credentials }) {
    return callWallet(runtime, async (wallet) => {
      const transaction = await requirePart(requirePart(wallet.collectibles).toGifts).move({
        collectibleId: address, ...credentials,
      });
      return buildApiWalletTransaction(runtime.context, transaction);
    });
  },

  moveGiftToWallet(runtime, { giftId, shouldKeepOnProfile, ...credentials }) {
    return callWallet(runtime, async (wallet) => {
      await requirePart(requirePart(wallet.collectibles).fromGifts).move({
        giftId, shouldStayOnProfile: shouldKeepOnProfile, ...credentials,
      });
      return { giftId };
    });
  },

  setWalletCardStickers(runtime, { stickers, backgroundAddress }) {
    return callWallet(runtime, async (wallet) => buildApiWalletCard(runtime.context, await requirePart(
      requirePart(wallet.card).save,
    )({
      stickers: stickers.map(({ address, coordinates }) => ({
        collectibleId: address,
        placement: {
          x: coordinates.x,
          y: coordinates.y,
          width: coordinates.width,
          height: coordinates.height,
          rotation: coordinates.rotation,
        },
      })),
      backgroundId: backgroundAddress,
    })));
  },
} satisfies RuntimeMethods;

// The UI shows a refusal next to the field at fault; other failures reject the call
export async function catchWalletError<T>(run: () => Promise<T>): Promise<T | { error: ApiWalletError }> {
  try {
    return await run();
  } catch (err) {
    const error = isProtocolError(err) ? getWalletError(err) : undefined;
    if (!error) throw err;

    return { error };
  }
}

export function callWallet<T>(runtime: Runtime, run: (wallet: WalletPort) => Promise<T>) {
  const { wallet } = runtime.adapter;
  if (!wallet) return Promise.resolve(undefined);

  return catchWalletError(() => run(wallet));
}

function callKeys<T>(runtime: Runtime, run: (keys: WalletKeysPort) => Promise<T>) {
  return callWallet(runtime, (wallet) => run(requirePart(wallet.keys)));
}

// The UI offers a part of the wallet only when its capability is on, so a missing one is a stale screen
export function requirePart<T>(part: T | undefined): T {
  if (!part) throw new ProtocolError({ code: 'UNSUPPORTED', message: 'The wallet lacks this part' });
  return part;
}

function buildApiFee({ fee }: { fee?: Parameters<typeof buildApiAmount>[0] }) {
  return { fee: fee && buildApiAmount(fee) };
}

function getWalletError({ code, field }: ProtocolError): ApiWalletError | undefined {
  switch (code) {
    case 'INSUFFICIENT_FUNDS':
    case 'EXPIRED':
    case 'UNSUPPORTED':
      return code;
    case 'UNAUTHORIZED':
      return field === 'password' ? 'PASSWORD_MISSING' : undefined;
    case 'FORBIDDEN':
      return 'NOT_ALLOWED';
    case 'INVALID':
      return getInvalidFieldError(field);
    case 'NOT_FOUND':
      return 'NOT_FOUND';
    default:
      return undefined;
  }
}

function getInvalidFieldError(field: string | undefined): ApiWalletError {
  switch (field) {
    case 'amount':
      return 'INVALID_AMOUNT';
    case 'passcode':
      return 'PASSCODE_INVALID';
    case 'password':
      return 'PASSWORD_INVALID';
    case 'words':
      return 'WRONG_PHRASE';
    default:
      return 'INVALID_TARGET';
  }
}
