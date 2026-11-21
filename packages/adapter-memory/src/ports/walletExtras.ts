// SPDX-License-Identifier: GPL-3.0-only

import type {
  PaymentRequest, SavedWallet, UserRef, WalletCard, WalletCardPort, WalletCollectible, WalletCollectiblesPort,
  WalletKeysPort, WalletPort, WalletState, WalletTransaction,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';

import { emit, getNow, getWorld } from '../state';
import { PEERS, SELF_ID } from '../world';
import { ASSET_SPECS, WALLET_ASSETS } from '../world/money';
import {
  ALEX_WALLET_ID, buildCollectibles, CARD_LIMITS, CREATED_WALLET_ID, IMPORTED_WALLET_ID, MAIN_WALLET_ID, PHRASES,
  ROTATED_PHRASE, SAVED_WALLET_ID,
} from '../world/walletExtras';
import { createConnectionsPort } from './connections';
import {
  addToBalance, buildBalances, buildUserRequest, emitBalance, getHistory, getMoney, nextId, recordTransaction, respond,
  takeFromBalance,
} from './money';
import { createStakingPort } from './staking';

const PHRASE_LENGTHS = [12, 24];
const SAVED_WALLET_BALANCE = 750_000_000_000n;
const TOP_UP_DOLLARS = 25_000_000n;
const ALEX_BALANCE = 12_500_000_000_000n;
const ALEX_STICKER_PLACEMENT = {
  x: 70, y: 55, width: 30, height: 45, rotation: -8,
};

type KeyState = {
  walletId: string;
  phrases: Map<string, string[]>;
  // Wallets kept on the device besides the current one, with what they hold
  saved: Map<string, bigint>;
  isOnDevice?: true;
  hasBackup?: true;
  preparedPhrase?: string[];
};

export type WalletExtrasState = {
  keys: KeyState;
  collectibles: WalletCollectible[];
  // Items moved from the wallet to the account's gifts, by the gift's id
  gifted: Map<string, WalletCollectible>;
  card: WalletCard;
};

type WalletExtras = Pick<WalletPort,
  'state' | 'owners' | 'readMemo' | 'topUp' | 'keys' | 'collectibles' | 'card' | 'connections' | 'staking'>;

export function createWalletExtras(state: MemoryState): Required<WalletExtras> {
  return {
    state: () => respond(() => buildState(state)),

    // Addresses embed the id of the user they belong to; the wallet's own address belongs to the current user
    owners(targets) {
      return respond(() => Object.fromEntries(targets.flatMap((target) => {
        const owner = findOwner(state, target);
        return owner ? [[target, owner]] : [];
      })));
    },

    readMemo({ transactionId }) {
      return respond(() => {
        const transaction = getHistory(state).find(({ id }) => id === transactionId);
        const memo = state.privateMemos.get(transactionId);
        if (!transaction || !memo) throw new ProtocolError({ code: 'NOT_FOUND', message: 'No private memo' });
        return memo;
      });
    },

    // The provider's page; the scripted purchase lands with the `walletTopUp` event
    topUp: ({ asset }) => respond(() => ({ url: `https://pay.laleo.test/buy?asset=${encodeURIComponent(asset)}` })),

    keys: createKeysPort(state),
    collectibles: createCollectiblesPort(state),
    card: createCardPort(state),
    connections: createConnectionsPort(state),
    staking: createStakingPort(state),
  };
}

export function getExtras(state: MemoryState) {
  state.walletExtras ||= {
    keys: {
      walletId: MAIN_WALLET_ID,
      phrases: new Map(Object.entries(PHRASES)),
      saved: new Map([[SAVED_WALLET_ID, SAVED_WALLET_BALANCE]]),
      hasBackup: true,
    },
    collectibles: buildCollectibles(),
    gifted: new Map(),
    card: { walletId: MAIN_WALLET_ID, stickers: [] },
  };
  return state.walletExtras;
}

// A purchase through the provider arrives
export function settleTopUp(state: MemoryState) {
  addToBalance(state, 'dollar', TOP_UP_DOLLARS);
  recordTransaction(state, {
    id: `tx-${nextId(state)}`,
    asset: WALLET_ASSETS.dollar,
    rail: 'address',
    isIncoming: true,
    amount: TOP_UP_DOLLARS,
    date: getNow(),
    status: 'completed',
    counterparty: { kind: 'topUp', name: 'Demo Pay' },
  }, 'dollar');
}

function createKeysPort(state: MemoryState): WalletKeysPort {
  function getKeys() {
    return getExtras(state).keys;
  }

  // Tells the engine about every change, as a backend would after one made on another device
  function changeKeys(update: Partial<KeyState>) {
    Object.assign(getKeys(), update);
    const walletState = buildState(state);
    emit(state, { type: 'wallet.state', state: walletState });
    return walletState;
  }

  return {
    recoveryPhrase({ walletId }) {
      return respond(() => {
        const keys = getKeys();
        const phrase = keys.phrases.get(walletId ?? keys.walletId);
        if (!phrase) throw new ProtocolError({ code: 'NOT_FOUND', message: 'The phrase is not on this device' });
        return phrase;
      });
    },

    // Any phrase of a valid length restores some wallet; an unknown one restores the import fixture
    identifyPhrase(words) {
      return respond(() => {
        if (!PHRASE_LENGTHS.includes(words.length)) return undefined;

        const phrase = words.join(' ');
        const known = [...getKeys().phrases].find(([, knownWords]) => knownWords.join(' ') === phrase);
        return known?.[0] ?? IMPORTED_WALLET_ID;
      });
    },

    keepPhrase({ words }) {
      return respond(() => {
        const keys = getKeys();
        keys.phrases.set(keys.walletId, words);
        return changeKeys({ isOnDevice: true });
      });
    },

    setBackup({ isEnabled }) {
      return respond(() => changeKeys(isEnabled ? { hasBackup: true } : { hasBackup: undefined, isOnDevice: true }));
    },

    rotation: {
      fee: () => respond(() => ({ asset: WALLET_ASSETS.coin, value: ASSET_SPECS.coin.fee! })),
      prepare() {
        return respond(() => {
          getKeys().preparedPhrase = ROTATED_PHRASE;
          return ROTATED_PHRASE;
        });
      },
      confirm() {
        return respond(() => {
          const keys = getKeys();
          if (!keys.preparedPhrase) throw new ProtocolError({ code: 'INVALID', message: 'No rotation was prepared' });

          const { fee } = ASSET_SPECS.coin;
          takeFromBalance(state, 'coin', fee!);
          keys.phrases.set(keys.walletId, keys.preparedPhrase);
          recordTransaction(state, {
            id: `tx-${nextId(state)}`, asset: WALLET_ASSETS.coin, rail: 'address', amount: 0n, fee, date: getNow(),
            status: 'completed', isKeyChange: true,
          }, 'coin');
          return changeKeys({ preparedPhrase: undefined, hasBackup: undefined, isOnDevice: true });
        });
      },
      cancel() {
        return respond(() => {
          getKeys().preparedPhrase = undefined;
        });
      },
    },

    saved: {
      list() {
        return respond(() => [...getKeys().saved].map(([id, balance]): SavedWallet => ({
          id, balance: { asset: WALLET_ASSETS.coin, value: balance },
        })));
      },
      remove({ walletId }) {
        return respond(() => {
          const keys = getKeys();
          keys.saved.delete(walletId);
          keys.phrases.delete(walletId);
        });
      },
    },

    replace({ words, walletId, shouldKeepCurrent }) {
      return respond(() => {
        const keys = getKeys();
        const formerId = keys.walletId;
        const { balances } = getMoney(state);
        const formerBalance = balances.get('coin')!;
        const known = words && [...keys.phrases].find(([, phrase]) => phrase.join(' ') === words.join(' '))?.[0];
        const nextWalletId = walletId ?? (words ? known ?? IMPORTED_WALLET_ID : CREATED_WALLET_ID);

        // Every balance stays in the wallet it belongs to; a wallet new to this device starts empty
        balances.forEach((_, key) => balances.set(key, 0n));
        balances.set('coin', keys.saved.get(nextWalletId) ?? 0n);
        keys.saved.delete(nextWalletId);
        if (shouldKeepCurrent) {
          keys.saved.set(formerId, formerBalance);
        } else {
          keys.phrases.delete(formerId);
        }
        if (!keys.phrases.has(nextWalletId)) keys.phrases.set(nextWalletId, words ?? ROTATED_PHRASE);

        getHistory(state).length = 0;
        const extras = getExtras(state);
        extras.collectibles = [];
        extras.card = { walletId: nextWalletId, stickers: [] };
        const nextState = changeKeys({ walletId: nextWalletId, isOnDevice: true, hasBackup: undefined });
        buildBalances(state).forEach((balance) => emit(state, { type: 'wallet.balance', balance }));
        return nextState;
      });
    },

    forgetLocal() {
      return respond(() => {
        const keys = getKeys();
        keys.saved.clear();
        changeKeys({ isOnDevice: undefined });
      });
    },
  };
}

function createCollectiblesPort(state: MemoryState): WalletCollectiblesPort {
  function requireCollectible(id: string) {
    const collectible = getExtras(state).collectibles.find((item) => item.id === id);
    if (!collectible) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown collectible ${id}` });
    return collectible;
  }

  function payFee() {
    takeFromBalance(state, 'coin', ASSET_SPECS.coin.fee!);
    emitBalance(state, 'coin');
  }

  function removeCollectible(id: string) {
    const extras = getExtras(state);
    extras.collectibles = extras.collectibles.filter((item) => item.id !== id);
    const stickers = extras.card.stickers?.filter(({ collectible }) => collectible.id !== id);
    extras.card = { ...extras.card, stickers };
    if (extras.card.backgroundId === id) extras.card.backgroundId = undefined;
    emit(state, { type: 'wallet.collectibles' });
  }

  const fee = () => respond(() => ({ fee: { asset: WALLET_ASSETS.coin, value: ASSET_SPECS.coin.fee! } }));

  return {
    list({ cursor, limit }) {
      return respond(() => {
        const items = getExtras(state).collectibles;
        const start = cursor ? Number(cursor) : 0;
        const end = start + limit;
        return { items: items.slice(start, end), next: end < items.length ? String(end) : undefined };
      });
    },

    quote: fee,

    recipientFor: (user) => respond(() => buildUserRequest(state, user, WALLET_ASSETS.coin.id)),

    send({ collectibleId, request, memo }) {
      return respond(() => {
        const collectible = requireCollectible(collectibleId);
        payFee();
        removeCollectible(collectibleId);
        return recordTransaction(state, buildItemTransaction(state, collectible, request, memo), 'coin');
      });
    },

    setOnProfile({ collectibleId, isOnProfile }) {
      return respond(() => {
        requireCollectible(collectibleId).isOnProfile = isOnProfile || undefined;
      });
    },

    toGifts: {
      quote: fee,
      move({ collectibleId }) {
        return respond(() => {
          const collectible = requireCollectible(collectibleId);
          payFee();
          removeCollectible(collectibleId);
          getExtras(state).gifted.set(collectibleId, collectible);
          return recordTransaction(state, {
            ...buildItemTransaction(state, collectible), counterparty: { kind: 'gifts' }, status: 'completed',
          }, 'coin');
        });
      },
    },

    fromGifts: {
      quote: fee,
      move({ giftId, shouldStayOnProfile }) {
        return respond(() => {
          const extras = getExtras(state);
          const collectible = extras.gifted.get(giftId);
          if (!collectible) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown gift ${giftId}` });

          payFee();
          extras.gifted.delete(giftId);
          extras.collectibles = [
            { ...collectible, isOnProfile: shouldStayOnProfile || undefined }, ...extras.collectibles,
          ];
          emit(state, { type: 'wallet.collectibles' });
          recordTransaction(state, {
            ...buildItemTransaction(state, collectible),
            isIncoming: true,
            counterparty: { kind: 'gifts' },
            status: 'completed',
          }, 'coin');
        });
      },
    },
  };
}

function createCardPort(state: MemoryState): WalletCardPort {
  return {
    get(user) {
      return respond(() => {
        const extras = getExtras(state);
        if (user.id === SELF_ID) {
          const value = getMoney(state).balances.get('coin')!;
          return { ...extras.card, balance: { asset: WALLET_ASSETS.coin, value } };
        }
        if (user.id !== PEERS.alex.id) return undefined;

        const [collectible] = buildCollectibles();
        return {
          walletId: ALEX_WALLET_ID,
          balance: { asset: WALLET_ASSETS.coin, value: ALEX_BALANCE },
          stickers: [{ collectible, placement: ALEX_STICKER_PLACEMENT }],
          backgroundId: collectible.id,
        };
      });
    },

    save({ stickers, backgroundId }) {
      return respond(() => {
        const extras = getExtras(state);
        if (stickers.length > CARD_LIMITS.maxStickers) {
          throw new ProtocolError({ code: 'INVALID', field: 'stickers', message: 'Too many stickers' });
        }

        extras.card = {
          walletId: extras.keys.walletId,
          stickers: stickers.map(({ collectibleId, placement }) => {
            const collectible = extras.collectibles.find(({ id }) => id === collectibleId);
            if (!collectible) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown item ${collectibleId}` });
            return { collectible, placement };
          }),
          backgroundId,
        };
        return { ...extras.card, balance: { asset: WALLET_ASSETS.coin, value: getMoney(state).balances.get('coin')! } };
      });
    },
  };
}

function buildState(state: MemoryState): WalletState {
  const { walletId, isOnDevice, hasBackup } = getExtras(state).keys;
  return {
    status: 'ready',
    id: walletId,
    keys: {
      isOnDevice, hasBackup, canEnableBackup: hasBackup ? undefined : true, canExportPhrase: true,
    },
  };
}

function buildItemTransaction(
  state: MemoryState, collectible: WalletCollectible, request?: PaymentRequest, memo?: string,
): WalletTransaction {
  return {
    id: `tx-${nextId(state)}`,
    asset: WALLET_ASSETS.coin,
    rail: 'address',
    amount: 0n,
    fee: ASSET_SPECS.coin.fee,
    date: getNow(),
    status: 'pending',
    counterparty: request && { peer: request.payee?.peer, target: request.target },
    memo,
    collectible,
  };
}

function findOwner(state: MemoryState, target: string): UserRef | undefined {
  for (const { address, buildUserAddress } of Object.values(ASSET_SPECS)) {
    if (!buildUserAddress) continue;
    if (address === target) return { kind: 'user', id: SELF_ID };

    const user = [...getWorld(state).users.values()].find(({ ref }) => buildUserAddress(ref.id) === target);
    if (user) return user.ref;
  }

  return undefined;
}
