// SPDX-License-Identifier: GPL-3.0-only

import type {
  Amount, CardDetails, Checkout, CheckoutStatus, CheckoutSubject, CreditsPort, Gift, GiftAcceptance, GiftsPort,
  PaymentRequest, PaymentsPort, PeerRef, ReceivedGift, ReceiveTarget, SettlementOption, StickerMedia, TiersPort,
  UserRef, WalletBalance, WalletPort, WalletTransaction,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';
import type { WalletAssetKey } from '../world/money';

import { emit, getNow, getWorld } from '../state';
import { PEERS, SELF_ID } from '../world';
import { buildMedia } from '../world/media';
import {
  ASSET_SPECS, buildWalletHistory, COIN_NAME_REGEX, COIN_URI_REGEX, CREDITS_ASSET, CREDITS_BALANCE, CREDITS_PER_CENT,
  DOLLAR_MINOR_PER_CENT, FIAT_CURRENCIES, GIFT_SPECS, INVOICE_FEE_DIVISOR, INVOICE_REGEX, INVOICE_TTL, PLUS_TIER_ID,
  SCRIPTED_INVOICE_PAYMENT, TIER_PLANS, TOKEN_REGEX, TOP_UP_OPTIONS, USD, WALLET_ASSETS,
} from '../world/money';

const GIFT_STICKER_ID_BASE = 700_000;
const RECEIVED_GIFT_HOURS = [3, 28, 140];
const HOUR = 3600;
const CHECKOUT_TTL = 900;
const CARD_NUMBER_REGEX = /^\d{12,19}$/;
const CARD_TITLE_DIGITS = 4;
const CVC_REGEX = /^\d{3,4}$/;
const MONTHS_PER_YEAR = 12;
const LUHN_DOUBLE_LIMIT = 9;
const DECIMAL_RADIX = 10;
const COIN_AMOUNT_REGEX = /^(\d+)(?:\.(\d{1,12}))?$/;
const CENTS_PER_DOLLAR = 100n;

type OpenInvoice = {
  id: string;
  target: string;
  amount?: bigint;
  expiresAt: number;
  // An invoice of a checkout's `request` option, which paying settles
  checkoutId?: string;
  // An invoice the current user created to get paid
  isOwn?: true;
  isPaid?: true;
};

type CheckoutRecord = {
  checkout: Checkout;
  subject: CheckoutSubject;
  status: CheckoutStatus;
};

export type MoneyState = {
  sequence: number;
  // The user's choice, in which every later balance is quoted
  fiatCurrency: string;
  balances: Map<WalletAssetKey, bigint>;
  // Built on first use, from the world's epoch
  history?: WalletTransaction[];
  invoices: Map<string, OpenInvoice>;
  // Tokens this adapter issued that nobody claimed yet, by token
  issuedTokens: Map<string, WalletTransaction>;
  claimedTokens: Set<string>;
  credits: bigint;
  checkouts: Map<string, CheckoutRecord>;
  cardTokens: Set<string>;
};

// Answers through a promise, so a throw inside rejects it as a port call must
export function respond<T>(run: () => T): Promise<T> {
  return new Promise((resolve) => {
    resolve(run());
  });
}

export function getMoney(state: MemoryState): MoneyState {
  state.money ||= {
    sequence: 0,
    fiatCurrency: USD.symbol,
    balances: new Map(Object.entries(ASSET_SPECS).map(([key, spec]) => [key as WalletAssetKey, spec.balance])),
    invoices: new Map(),
    issuedTokens: new Map(),
    claimedTokens: new Set(),
    credits: CREDITS_BALANCE,
    checkouts: new Map(),
    cardTokens: new Set(),
  };
  return state.money;
}

export function createTiersPort(): TiersPort {
  return {
    offer: () => respond(() => ({
      description: { text: 'Plans unlock larger limits and extra customization.' },
      plans: TIER_PLANS,
    })),
  };
}

export function createCreditsPort(state: MemoryState): CreditsPort {
  return {
    balance: () => respond(() => getMoney(state).credits),
    history: () => respond(() => ({ items: [] })),
    topUpOptions: () => respond(() => TOP_UP_OPTIONS),
  };
}

export function createGiftsPort(state: MemoryState): GiftsPort {
  let acceptance: GiftAcceptance = { hasChatButton: true };

  return {
    catalog: () => respond(() => buildGiftCatalog()),

    // The current user has gifts from three contacts; nobody else has any
    received(peer) {
      return respond(() => {
        if (!isSelf(peer)) return { items: [] };

        const { epoch } = getWorld(state);
        const catalog = buildGiftCatalog();
        const senders = [PEERS.leila, PEERS.omar, undefined];
        const items: ReceivedGift[] = RECEIVED_GIFT_HOURS.map((hours, index) => ({
          id: `received-${index + 1}`,
          gift: catalog[index],
          date: epoch - hours * HOUR,
          sender: senders[index],
          message: index === 0 ? { text: 'تولدت مبارک 🎉' } : undefined,
        }));
        // Items moved from the wallet join the gifts
        state.walletExtras?.gifted.forEach((item, id) => {
          items.unshift({
            id, gift: catalog[0], item, date: getNow(),
          });
        });
        return { items, users: [PEERS.leila, PEERS.omar].map(({ id }) => getWorld(state).users.get(id)!) };
      });
    },

    acceptance: {
      get: () => Promise.resolve(acceptance),

      set(newAcceptance) {
        acceptance = newAcceptance;
        return Promise.resolve();
      },
    },
  };
}

// As many as `received` lists
export function countReceivedGifts(state: MemoryState, peer: PeerRef) {
  return isSelf(peer) ? RECEIVED_GIFT_HOURS.length + (state.walletExtras?.gifted.size ?? 0) : 0;
}

function isSelf(peer: PeerRef) {
  return peer.kind === 'user' && peer.id === SELF_ID;
}

// Plays the user's wallet and everyone they pay: invoices settle at once, address transfers stay pending until the
// `walletSettle` script event, and tokens are claimed by whoever redeems them first
export function createWalletPort(state: MemoryState): WalletPort {
  return {
    balances: ({ fiatCurrency = USD.symbol } = {}) => respond(() => {
      getMoney(state).fiatCurrency = fiatCurrency;
      return buildBalances(state);
    }),

    history({ asset, cursor, limit }) {
      return respond(() => {
        const items = getHistory(state).filter((transaction) => !asset || transaction.asset.id === asset);
        const start = cursor ? Number(cursor) : 0;
        const end = start + limit;
        return { items: items.slice(start, end), next: end < items.length ? String(end) : undefined };
      });
    },

    parse: (input) => respond(() => parseInput(state, input.trim())),

    requestFor(user, assetId) {
      return respond(() => buildUserRequest(state, user, assetId));
    },

    receive({
      asset: assetId, rail, amount, memo,
    }) {
      return respond(() => {
        const key = requireAssetKey(assetId);
        const spec = ASSET_SPECS[key];
        if (!spec.rails.includes(rail)) {
          throw new ProtocolError({ code: 'UNSUPPORTED', message: `${assetId} has no ${rail} rail` });
        }

        const asset = WALLET_ASSETS[key];
        if (rail === 'address') {
          const target: ReceiveTarget = {
            id: `address:${assetId}`, rail, asset, target: spec.address!, amount, memo,
          };
          return target;
        }

        const invoice = createInvoice(state, amount, { isOwn: true });
        return {
          id: invoice.id,
          rail,
          asset,
          target: invoice.target,
          uri: `lightning:${invoice.target}`,
          amount,
          memo,
          expiresAt: invoice.expiresAt,
        };
      });
    },

    quote(request, amount) {
      return respond(() => {
        const fee = getFee(request, amount);
        return { fee, total: request.rail === 'token' ? 0n : amount + (fee ?? 0n) };
      });
    },

    send(request, { amount, memo, isMemoPrivate }) {
      return respond(() => sendPayment(state, request, amount, memo, isMemoPrivate));
    },

    issueToken({ asset: assetId, amount, memo }) {
      return respond(() => {
        const key = requireAssetKey(assetId);
        if (!ASSET_SPECS[key].rails.includes('token')) {
          throw new ProtocolError({ code: 'UNSUPPORTED', message: `${assetId} has no token rail` });
        }
        takeFromBalance(state, key, amount);

        const money = getMoney(state);
        const token = `cashufix${amount}n${nextId(state)}`;
        const transaction: WalletTransaction & { token: string } = {
          id: `tx-${nextId(state)}`,
          asset: WALLET_ASSETS[key],
          rail: 'token',
          amount,
          date: getNow(),
          status: 'pending',
          memo,
          token,
        };
        money.issuedTokens.set(token, transaction);
        recordTransaction(state, transaction, key);
        return transaction;
      });
    },
  };
}

export function createPaymentsPort(state: MemoryState): PaymentsPort {
  return {
    checkout(subject) {
      return respond(() => {
        return createCheckout(state, subject);
      });
    },

    pay({ checkoutId, optionId, cardToken }) {
      return respond(() => {
        const record = getMoney(state).checkouts.get(checkoutId);
        if (!record) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown checkout ${checkoutId}` });
        if (record.status === 'paid') return record.status;
        if (record.checkout.expiresAt! < getNow()) {
          throw new ProtocolError({ code: 'EXPIRED', message: 'The checkout expired' });
        }

        const option = record.checkout.options.find(({ id }) => id === optionId);
        if (!option) throw new ProtocolError({ code: 'INVALID', field: 'optionId', message: 'Unknown option' });

        switch (option.kind) {
          case 'balance':
            spendBalance(state, option.amount);
            break;
          case 'card':
            if (!cardToken || !getMoney(state).cardTokens.has(cardToken)) {
              throw new ProtocolError({ code: 'INVALID', field: 'cardToken', message: 'Unknown card token' });
            }
            break;
          default:
            record.status = 'pending';
            return record.status;
        }

        settleCheckout(state, record);
        return record.status;
      });
    },

    tokenizeCard(card) {
      return respond(() => {
        const field = getInvalidCardField(card);
        if (field) throw new ProtocolError({ code: 'INVALID', field, message: 'The card was declined' });

        const token = `card-${nextId(state)}`;
        getMoney(state).cardTokens.add(token);
        return { token, title: `•••• ${card.number.slice(-CARD_TITLE_DIGITS)}` };
      });
    },
  };
}

// The scripted payer pays the newest open invoice the user created, and every pending address transfer confirms
export function settleWallet(state: MemoryState) {
  const money = getMoney(state);
  const now = getNow();

  getHistory(state).forEach((transaction) => {
    if (transaction.status !== 'pending' || transaction.rail !== 'address') return;

    updateTransaction(state, { ...transaction, status: 'completed' });
  });

  const invoice = [...money.invoices.values()].reverse()
    .find(({ isOwn, isPaid, expiresAt }) => isOwn && !isPaid && expiresAt >= now);
  if (!invoice) return;

  invoice.isPaid = true;
  const amount = invoice.amount || SCRIPTED_INVOICE_PAYMENT;
  addToBalance(state, 'lightning', amount);
  recordTransaction(state, {
    id: `tx-${nextId(state)}`,
    asset: WALLET_ASSETS.lightning,
    rail: 'invoice',
    isIncoming: true,
    amount,
    date: now,
    status: 'completed',
    counterparty: { peer: PEERS.leila },
    receiveId: invoice.id,
  }, 'lightning');
}

// A payment made outside the app settles the newest pending checkout
export function settleCheckouts(state: MemoryState) {
  const record = [...getMoney(state).checkouts.values()].reverse().find(({ status }) => status === 'pending');
  if (record) settleCheckout(state, record);
}

export function buildBalances(state: MemoryState): WalletBalance[] {
  const money = getMoney(state);
  const fiat = FIAT_CURRENCIES[money.fiatCurrency];
  if (!fiat) throw new ProtocolError({ code: 'INVALID', message: `Unknown currency ${money.fiatCurrency}` });

  return (Object.keys(WALLET_ASSETS) as WalletAssetKey[]).map((key) => {
    const spec = ASSET_SPECS[key];
    const available = money.balances.get(key)!;
    const pending = getHistory(state)
      .filter(({ asset, isIncoming, status }) => (
        asset.id === WALLET_ASSETS[key].id && isIncoming && status === 'pending'
      ))
      .reduce((sum, { amount }) => sum + amount, 0n);

    return {
      asset: WALLET_ASSETS[key],
      available,
      pending: pending || undefined,
      rails: spec.rails,
      fiatValue: {
        asset: fiat.asset, value: (available * spec.rate.cents * CENTS_PER_DOLLAR) / spec.rate.per / fiat.cents,
      },
      fiatRate: (Number(spec.rate.cents) / Number(fiat.cents) / Number(spec.rate.per))
        * 10 ** WALLET_ASSETS[key].decimals,
    };
  });
}

export function getHistory(state: MemoryState) {
  const money = getMoney(state);
  money.history ||= buildWalletHistory(getWorld(state).epoch);
  return money.history;
}

function parseInput(state: MemoryState, input: string): PaymentRequest | undefined {
  const invoiceMatch = input.match(INVOICE_REGEX);
  if (invoiceMatch) {
    const target = invoiceMatch[1].toLowerCase();
    const known = getMoney(state).invoices.get(target);
    const amount = BigInt(invoiceMatch[2]);
    return {
      rail: 'invoice',
      asset: WALLET_ASSETS.lightning,
      target,
      amount: amount || undefined,
      minAmount: amount ? undefined : 1n,
      expiresAt: known?.expiresAt ?? getWorld(state).epoch + INVOICE_TTL,
    };
  }

  const tokenMatch = input.match(TOKEN_REGEX);
  if (tokenMatch) {
    return {
      rail: 'token', asset: WALLET_ASSETS.ecash, target: input, amount: BigInt(tokenMatch[1]),
    };
  }

  const uriMatch = input.match(COIN_URI_REGEX);
  if (uriMatch) {
    const params = new URLSearchParams(uriMatch[2]);
    return {
      rail: 'address',
      asset: WALLET_ASSETS.coin,
      target: uriMatch[1].toLowerCase(),
      amount: parseCoinAmount(params.get('amount')),
      memo: params.get('memo') || undefined,
    };
  }

  const named = findNamedUser(state, input);
  if (named) {
    const request = buildUserRequest(state, named, WALLET_ASSETS.coin.id);
    return request && { ...request, payee: { ...request.payee, name: input.toLowerCase() } };
  }

  const key = (Object.keys(ASSET_SPECS) as WalletAssetKey[])
    .find((assetKey) => ASSET_SPECS[assetKey].addressRegex?.test(input));
  if (!key) return undefined;

  return { rail: 'address', asset: WALLET_ASSETS[key], target: input };
}

// Names lead to users: `alex.tcn` in the chain's own naming system, and domain handles such as `alex@laleo.test`
function findNamedUser(state: MemoryState, input: string) {
  const name = input.toLowerCase();
  const plainHandle = name.match(COIN_NAME_REGEX)?.[1];
  const user = [...getWorld(state).users.values()].find(({ handles }) => handles?.some(({ value, kind }) => (
    kind === 'domain' ? value.toLowerCase() === name : value.toLowerCase() === plainHandle
  )));
  return user?.ref;
}

function parseCoinAmount(text: string | null) {
  const match = text?.match(COIN_AMOUNT_REGEX);
  if (!match) return undefined;

  const { decimals } = WALLET_ASSETS.coin;
  return BigInt(match[1] + (match[2] ?? '').padEnd(decimals, '0')) || undefined;
}

export function buildUserRequest(state: MemoryState, user: UserRef, assetId: string): PaymentRequest | undefined {
  const key = requireAssetKey(assetId);
  const spec = ASSET_SPECS[key];
  const world = getWorld(state);
  const target = world.users.get(user.id);
  if (!target || target.isBot || user.id === SELF_ID) return undefined;

  const payee = { peer: user, name: target.firstName };
  if (spec.buildUserAddress) {
    return {
      rail: 'address', asset: WALLET_ASSETS[key], target: spec.buildUserAddress(user.id), payee,
    };
  }
  if (!spec.rails.includes('invoice')) return undefined;

  const invoice = createInvoice(state, undefined);
  return {
    rail: 'invoice',
    asset: WALLET_ASSETS[key],
    target: invoice.target,
    minAmount: 1n,
    expiresAt: invoice.expiresAt,
    payee,
  };
}

function getFee(request: PaymentRequest, amount: bigint) {
  switch (request.rail) {
    case 'invoice':
      return amount ? amount / INVOICE_FEE_DIVISOR || 1n : 0n;
    case 'address':
      return ASSET_SPECS[requireAssetKey(request.asset.id)].fee;
    case 'token':
      return undefined;
  }
}

function sendPayment(
  state: MemoryState, request: PaymentRequest, amount: bigint, memo?: string, isMemoPrivate?: boolean,
) {
  const key = requireAssetKey(request.asset.id);
  const money = getMoney(state);
  const now = getNow();

  if (request.rail === 'token') {
    const issued = money.issuedTokens.get(request.target);
    if (money.claimedTokens.has(request.target)) {
      throw new ProtocolError({ code: 'INVALID', field: 'target', message: 'The token was already claimed' });
    }
    money.claimedTokens.add(request.target);
    if (issued) {
      money.issuedTokens.delete(request.target);
      updateTransaction(state, { ...issued, status: 'completed' });
    }

    addToBalance(state, key, request.amount!);
    return recordTransaction(state, {
      id: `tx-${nextId(state)}`, asset: request.asset, rail: 'token', isIncoming: true, amount: request.amount!,
      date: now, status: 'completed',
    }, key);
  }

  const value = request.amount ?? amount;
  if (value <= 0n || (request.minAmount && value < request.minAmount)
    || (request.maxAmount && value > request.maxAmount)) {
    throw new ProtocolError({ code: 'INVALID', field: 'amount', message: 'The amount is out of range' });
  }

  const invoice = request.rail === 'invoice' ? money.invoices.get(request.target) : undefined;
  if (invoice?.isOwn || invoice?.isPaid) {
    throw new ProtocolError({ code: 'INVALID', field: 'target', message: 'The invoice cannot be paid' });
  }
  if (request.expiresAt && request.expiresAt < now) {
    throw new ProtocolError({ code: 'EXPIRED', message: 'The invoice expired' });
  }

  const fee = getFee(request, value);
  takeFromBalance(state, key, value + (fee ?? 0n));

  const transaction = recordTransaction(state, {
    id: `tx-${nextId(state)}`,
    asset: request.asset,
    rail: request.rail,
    amount: value,
    fee,
    date: now,
    status: request.rail === 'address' ? 'pending' : 'completed',
    counterparty: { peer: request.payee?.peer, target: request.payee?.peer ? undefined : request.target },
    memo: isMemoPrivate ? undefined : memo ?? request.memo,
    isMemoPrivate: isMemoPrivate && memo ? true : undefined,
  }, key);
  if (transaction.isMemoPrivate) state.privateMemos.set(transaction.id, memo!);

  if (invoice) {
    invoice.isPaid = true;
    const record = invoice.checkoutId ? money.checkouts.get(invoice.checkoutId) : undefined;
    if (record) settleCheckout(state, record);
  }

  return transaction;
}

function createCheckout(state: MemoryState, subject: CheckoutSubject): Checkout {
  const id = `checkout-${nextId(state)}`;
  const { title, price } = describeSubject(subject);
  const options: SettlementOption[] = [];

  if (price.asset.id === CREDITS_ASSET.id) {
    options.push({ id: 'credits', kind: 'balance', amount: price });
  } else {
    options.push({ id: 'card', kind: 'card', total: price });
    options.push({
      id: 'credits', kind: 'balance', amount: { asset: CREDITS_ASSET, value: price.value * CREDITS_PER_CENT },
    });
    options.push({
      id: 'dollar',
      kind: 'balance',
      amount: { asset: WALLET_ASSETS.dollar, value: price.value * DOLLAR_MINOR_PER_CENT },
    });
  }

  const sats = toSats(price);
  const invoice = createInvoice(state, sats, { checkoutId: id });
  options.push({
    id: 'lightning',
    kind: 'request',
    request: {
      rail: 'invoice', asset: WALLET_ASSETS.lightning, target: invoice.target, amount: sats, memo: title,
      expiresAt: invoice.expiresAt,
    },
  });
  options.push({ id: 'external', kind: 'external', url: `https://laleo.test/pay/${id}` });

  const checkout: Checkout = {
    id, title, price, options, expiresAt: getNow() + CHECKOUT_TTL,
  };
  getMoney(state).checkouts.set(id, { checkout, subject, status: 'pending' });
  return checkout;
}

function describeSubject(subject: CheckoutSubject): { title: string; price: Amount } {
  switch (subject.type) {
    case 'tier': {
      const plan = TIER_PLANS.find(({ id }) => id === subject.planId);
      if (!plan) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown plan ${subject.planId}` });
      return { title: `Plus for ${plan.periodMonths} months`, price: plan.price };
    }
    case 'credits': {
      const option = TOP_UP_OPTIONS.find(({ id }) => id === subject.optionId);
      if (!option) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown option ${subject.optionId}` });
      return { title: `${option.credits} credits`, price: option.price };
    }
    case 'gift': {
      const gift = GIFT_SPECS.find(({ id }) => id === subject.giftId);
      if (!gift) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown gift ${subject.giftId}` });
      return { title: gift.title, price: { asset: CREDITS_ASSET, value: gift.price } };
    }
    case 'message':
      throw new ProtocolError({ code: 'NOT_FOUND', message: 'The fixture world has no paid messages' });
  }
}

function settleCheckout(state: MemoryState, record: CheckoutRecord) {
  record.status = 'paid';

  const { subject } = record;
  if (subject.type === 'credits') {
    const option = TOP_UP_OPTIONS.find(({ id }) => id === subject.optionId)!;
    const money = getMoney(state);
    money.credits += option.credits;
    emit(state, { type: 'credits.balance', balance: money.credits });
  } else if (subject.type === 'tier' && !subject.recipient) {
    const world = getWorld(state);
    const self = { ...world.users.get(SELF_ID)!, tierId: PLUS_TIER_ID };
    world.users.set(SELF_ID, self);
    emit(state, { type: 'user.upsert', user: self });
  }

  emit(state, { type: 'checkout', checkoutId: record.checkout.id, status: record.status });
}

function spendBalance(state: MemoryState, amount: Amount) {
  if (amount.asset.id === CREDITS_ASSET.id) {
    const money = getMoney(state);
    if (money.credits < amount.value) {
      throw new ProtocolError({ code: 'INSUFFICIENT_FUNDS', message: 'Not enough credits' });
    }
    money.credits -= amount.value;
    emit(state, { type: 'credits.balance', balance: money.credits });
    return;
  }

  const key = requireAssetKey(amount.asset.id);
  takeFromBalance(state, key, amount.value);
  recordTransaction(state, {
    id: `tx-${nextId(state)}`, asset: amount.asset, rail: 'address', amount: amount.value, date: getNow(),
    status: 'completed', memo: 'Checkout',
  }, key);
}

function createInvoice(
  state: MemoryState, amount: bigint | undefined, options: { isOwn?: true; checkoutId?: string } = {},
): OpenInvoice {
  const id = nextId(state);
  const invoice: OpenInvoice = {
    id: `invoice-${id}`,
    target: `lnfix1${amount ?? 0n}n${id}`,
    amount,
    expiresAt: getNow() + INVOICE_TTL,
    ...options,
  };
  getMoney(state).invoices.set(invoice.target, invoice);
  return invoice;
}

// A user pays the current user in the coin; the network confirms it with the `walletSettle` event
export function receivePayment(state: MemoryState, user: UserRef, amount: bigint, memo: string) {
  addToBalance(state, 'coin', amount);
  return recordTransaction(state, {
    id: `tx-${nextId(state)}`,
    asset: WALLET_ASSETS.coin,
    rail: 'address',
    isIncoming: true,
    amount,
    date: getNow(),
    status: 'pending',
    memo,
    counterparty: { peer: user, target: ASSET_SPECS.coin.buildUserAddress!(user.id) },
  }, 'coin');
}

export function recordTransaction(state: MemoryState, transaction: WalletTransaction, key: WalletAssetKey) {
  getHistory(state).unshift(transaction);
  emitBalance(state, key);
  emit(state, { type: 'wallet.transaction', transaction });
  return transaction;
}

function updateTransaction(state: MemoryState, transaction: WalletTransaction) {
  const history = getHistory(state);
  const index = history.findIndex(({ id }) => id === transaction.id);
  if (index !== -1) history[index] = transaction;
  emit(state, { type: 'wallet.transaction', transaction });
}

export function takeFromBalance(state: MemoryState, key: WalletAssetKey, value: bigint) {
  const { balances } = getMoney(state);
  const balance = balances.get(key)!;
  if (balance < value) throw new ProtocolError({ code: 'INSUFFICIENT_FUNDS', message: 'Not enough funds' });
  balances.set(key, balance - value);
}

export function addToBalance(state: MemoryState, key: WalletAssetKey, value: bigint) {
  const { balances } = getMoney(state);
  balances.set(key, balances.get(key)! + value);
}

export function emitBalance(state: MemoryState, key: WalletAssetKey) {
  const balance = buildBalances(state).find(({ asset }) => asset.id === WALLET_ASSETS[key].id)!;
  emit(state, { type: 'wallet.balance', balance });
}

function requireAssetKey(assetId: string): WalletAssetKey {
  const key = (Object.keys(WALLET_ASSETS) as WalletAssetKey[])
    .find((assetKey) => WALLET_ASSETS[assetKey].id === assetId);
  if (!key) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown asset ${assetId}` });
  return key;
}

function toSats({ asset, value }: Amount) {
  const { rate } = ASSET_SPECS.lightning;
  const cents = asset.id === CREDITS_ASSET.id ? value / CREDITS_PER_CENT : value;
  return (cents * rate.per) / rate.cents;
}

export function nextId(state: MemoryState) {
  const money = getMoney(state);
  money.sequence += 1;
  return String(money.sequence);
}

function buildGiftCatalog(): Gift[] {
  return GIFT_SPECS.map(({
    id, emoji, title, price, supply,
  }, index) => ({
    id,
    title,
    sticker: buildMedia({ kind: 'sticker', id: String(GIFT_STICKER_ID_BASE + index), emoji }) as StickerMedia,
    price: { asset: CREDITS_ASSET, value: price },
    supply,
  }));
}

function getInvalidCardField(card: CardDetails) {
  const number = card.number.replace(/\s/g, '');
  if (!CARD_NUMBER_REGEX.test(number) || !isLuhnValid(number)) return 'number';

  const now = new Date();
  const expiry = card.expiryYear * MONTHS_PER_YEAR + card.expiryMonth;
  if (card.expiryMonth < 1 || card.expiryMonth > MONTHS_PER_YEAR
    || expiry < now.getUTCFullYear() * MONTHS_PER_YEAR + now.getUTCMonth() + 1) {
    return 'expiry';
  }

  return CVC_REGEX.test(card.cvc) ? undefined : 'cvc';
}

function isLuhnValid(number: string) {
  const sum = [...number].reverse().reduce((total, char, index) => {
    const digit = parseInt(char, DECIMAL_RADIX) * (index % 2 ? 2 : 1);
    return total + (digit > LUHN_DOUBLE_LIMIT ? digit - LUHN_DOUBLE_LIMIT : digit);
  }, 0);
  return sum % DECIMAL_RADIX === 0;
}
