// SPDX-License-Identifier: GPL-3.0-only

import type { CheckoutSubject, CreditTransaction, Gift } from '@laleo/protocol';
import { isProtocolError, ProtocolError } from '@laleo/protocol';

import type { ApiCheckoutSubject, ApiStarGiftRegular, ApiStarsTransaction } from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { buildApiSticker } from '../normalize/media';
import { buildApiAmount, buildApiCheckout, buildApiCreditsAmount } from '../normalize/money';
import { buildApiFormattedText, buildFormattedText } from '../normalize/text';
import { buildCollectibleGift } from '../normalize/wallet';
import { deliverPeers, requirePeerRef } from '../runtime';
import { catchWalletError } from './wallet';

const TRANSACTIONS_LIMIT = 50;
const GIFTS_LIMIT = 50;

export const MONEY_METHODS = {
  async fetchPremiumPromo(runtime) {
    const offer = await runtime.adapter.tiers?.offer();
    if (!offer) return undefined;

    const description = offer.description && buildApiFormattedText(runtime.context, offer.description);
    return {
      promo: {
        videoSections: [],
        videos: [],
        statusText: description?.text ?? '',
        statusEntities: description?.entities ?? [],
        options: offer.plans.map(({ id, periodMonths, price }) => ({
          months: periodMonths,
          // The plan screens format fiat prices with the currency's own rules
          currency: price.asset.isFiat ? price.asset.symbol : '',
          amount: Number(price.value),
          botUrl: '',
          planId: id,
          price: buildApiAmount(price),
        })),
      },
    };
  },

  // A plan given to another user is the same plan, bought for them
  async getPremiumGiftCodeOptions(runtime) {
    const offer = await runtime.adapter.tiers?.offer();
    return offer?.plans.map(({ id, periodMonths, price }) => ({
      users: 1,
      months: periodMonths,
      currency: price.asset.isFiat ? price.asset.symbol : '',
      amount: Number(price.value),
      planId: id,
      price: buildApiAmount(price),
    }));
  },

  async fetchStarsStatus(runtime) {
    const { credits } = runtime.adapter;
    if (!credits) return undefined;

    const [balance, history] = await Promise.all([credits.balance(), credits.history({ limit: TRANSACTIONS_LIMIT })]);
    return {
      balance: buildCreditsAmount(runtime, balance),
      history: history.items.map((item) => buildApiCreditTransaction(runtime, item)),
      nextHistoryOffset: history.next,
      subscriptions: [],
      nextSubscriptionOffset: undefined,
    };
  },

  async fetchStarsTransactions(runtime, { offset, limit = TRANSACTIONS_LIMIT }) {
    const { credits } = runtime.adapter;
    if (!credits) return undefined;

    const [balance, history] = await Promise.all([credits.balance(), credits.history({ cursor: offset, limit })]);
    return {
      history: history.items.map((item) => buildApiCreditTransaction(runtime, item)),
      nextOffset: history.next,
      balance: buildCreditsAmount(runtime, balance),
    };
  },

  async fetchStarsTopupOptions(runtime) {
    const options = await runtime.adapter.credits?.topUpOptions();
    const decimals = getCreditsDecimals(runtime);
    return options?.map(({
      id, credits, price, isExtended,
    }) => ({
      id,
      stars: Number(credits / 10n ** BigInt(decimals)),
      currency: price.asset.isFiat ? price.asset.symbol : '',
      amount: Number(price.value),
      price: buildApiAmount(price),
      isExtended,
    }));
  },

  async fetchStarGifts(runtime) {
    const catalog = await runtime.adapter.gifts?.catalog();
    if (!catalog) return undefined;

    return { gifts: catalog.map((gift) => buildApiGift(runtime, gift)), chats: [], users: [] };
  },

  async fetchSavedStarGifts(runtime, { peer, offset, limit = GIFTS_LIMIT }) {
    const page = await runtime.adapter.gifts?.received(requirePeerRef(runtime, peer.id), { cursor: offset, limit });
    if (!page) return undefined;

    deliverPeers(runtime, page.users, page.chats);
    const { context } = runtime;
    const isOwn = context.selfRef && peer.id === context.identity.toEngineId(context.selfRef);
    return {
      gifts: page.items.map(({
        id, gift, item, date, sender, message, isHidden,
      }) => ({
        savedId: id,
        date,
        gift: (item && buildCollectibleGift(context, item, peer.id)) ?? buildApiGift(runtime, gift),
        inputGift: item && isOwn ? { type: 'user', savedId: id } : undefined,
        fromId: sender && context.identity.toEngineId(sender),
        isNameHidden: !sender,
        isUnsaved: isHidden,
        message: message && buildApiFormattedText(context, message),
      })),
      nextOffset: page.next,
    };
  },

  async createCheckout(runtime, subject) {
    const { payments } = runtime.adapter;
    if (!payments) return undefined;

    return catchWalletError(async () => {
      const checkout = await payments.checkout(buildCheckoutSubject(runtime, subject));
      return buildApiCheckout(runtime.context, checkout);
    });
  },

  async payCheckout(runtime, { checkoutId, optionId, cardToken }) {
    const { payments } = runtime.adapter;
    if (!payments) return undefined;

    return catchWalletError(async () => ({ status: await payments.pay({ checkoutId, optionId, cardToken }) }));
  },

  async tokenizePaymentCard(runtime, { card }) {
    const tokenizeCard = runtime.adapter.payments?.tokenizeCard;
    if (!tokenizeCard) return undefined;

    const expiryYear = Number(card.expiryYear);
    try {
      const { token } = await tokenizeCard({
        number: card.cardNumber,
        expiryMonth: Number(card.expiryMonth),
        expiryYear: expiryYear < CENTURY ? expiryYear + CURRENT_CENTURY : expiryYear,
        cvc: card.cvv,
        holder: card.cardholder || undefined,
        country: card.country || undefined,
        postcode: card.zip || undefined,
      });
      return { type: 'card', id: token };
    } catch (err) {
      if (isProtocolError(err) && err.code === 'INVALID') return { error: { field: err.field } };
      throw err;
    }
  },
} satisfies RuntimeMethods;

const CENTURY = 100;
const CURRENT_CENTURY = 2000;

function buildCheckoutSubject(runtime: Runtime, subject: ApiCheckoutSubject): CheckoutSubject {
  switch (subject.type) {
    case 'tier': {
      const recipient = subject.recipient && requirePeerRef(runtime, subject.recipient.id);
      if (recipient && recipient.kind !== 'user') {
        throw new ProtocolError({ code: 'INVALID', field: 'recipient', message: 'A plan goes to a user' });
      }
      return { type: 'tier', planId: subject.planId, recipient: recipient && { kind: 'user', id: recipient.id } };
    }
    case 'credits':
      return subject;
    case 'gift':
      return {
        type: 'gift',
        giftId: subject.giftId,
        recipient: requirePeerRef(runtime, subject.recipient.id),
        message: subject.message && buildFormattedText(runtime.context, subject.message.text, subject.message.entities),
        isAnonymous: subject.isAnonymous,
      };
    case 'message': {
      const chat = requirePeerRef(runtime, subject.chat.id);
      const id = runtime.context.ordering.toNativeId(chat, subject.messageId);
      if (id === undefined) throw new ProtocolError({ code: 'NOT_FOUND', message: 'Unknown message' });
      return { type: 'message', message: { chat, id } };
    }
  }
}

function buildApiGift(runtime: Runtime, gift: Gift): ApiStarGiftRegular {
  const { price, supply } = gift;
  const isCredits = price.asset.id === runtime.adapter.manifest.capabilities.credits?.asset.id;

  return {
    type: 'starGift',
    id: gift.id,
    sticker: buildApiSticker(runtime.context, gift.sticker),
    stars: isCredits ? Number(price.value / 10n ** BigInt(price.asset.decimals)) : 0,
    price: buildApiAmount(price),
    starsToConvert: 0,
    title: gift.title,
    isLimited: supply ? true : undefined,
    availabilityTotal: supply?.total,
    availabilityRemains: supply?.remaining,
    isSoldOut: supply && !supply.remaining ? true : undefined,
  };
}

function buildCreditsAmount(runtime: Runtime, value: bigint) {
  return buildApiCreditsAmount(value, getCreditsDecimals(runtime));
}

function getCreditsDecimals(runtime: Runtime) {
  return runtime.adapter.manifest.capabilities.credits?.asset.decimals ?? 0;
}

function buildApiCreditTransaction(runtime: Runtime, item: CreditTransaction): ApiStarsTransaction {
  return {
    id: item.id,
    peer: item.peer ? { type: 'peer', id: runtime.context.identity.toEngineId(item.peer) } : { type: 'unsupported' },
    amount: buildCreditsAmount(runtime, item.amount),
    date: item.date,
    title: item.title,
  };
}
