// SPDX-License-Identifier: GPL-3.0-only

import type {
  Amount, AssetDescriptor, Checkout, GiftAcceptance, PaymentRequest, ReceiveTarget, SettlementOption,
} from '@laleo/protocol';

import type {
  ApiAmount, ApiAsset, ApiCheckout, ApiDisallowedGiftsSettings, ApiPaymentRequest, ApiReceiveTarget,
  ApiSettlementOption, ApiStarsAmount,
} from '../../api/types';
import type { NormalizeContext } from './context';

import { STARS_CURRENCY_CODE } from '../../config';

// The credit screens count in whole credits and billionths (`nanos`), whatever the credits asset's decimals are
const NANO_DECIMALS = 9;

export function buildApiAsset({
  id, symbol, decimals, name, network, issuer, isFiat,
}: AssetDescriptor): ApiAsset {
  return {
    id, symbol, decimals, name, network, issuer, isFiat,
  };
}

export function buildApiAmount({ asset, value }: Amount): ApiAmount {
  return { asset: buildApiAsset(asset), value };
}

export function buildApiCreditsAmount(value: bigint, decimals: number): ApiStarsAmount {
  const unit = 10n ** BigInt(decimals);
  const fraction = value % unit;
  const nanos = decimals <= NANO_DECIMALS
    ? fraction * 10n ** BigInt(NANO_DECIMALS - decimals)
    : fraction / 10n ** BigInt(decimals - NANO_DECIMALS);

  return { currency: STARS_CURRENCY_CODE, amount: Number(value / unit), nanos: Number(nanos) };
}

export function buildApiPaymentRequest(context: NormalizeContext, request: PaymentRequest): ApiPaymentRequest {
  const { payee } = request;
  return {
    ...request,
    asset: buildApiAsset(request.asset),
    payee: payee && {
      peerId: payee.peer && context.identity.toEngineId(payee.peer),
      name: payee.name,
    },
  };
}

// The request goes back to the adapter as it came, with the payee's engine id turned back into its ref
export function buildPaymentRequest(context: NormalizeContext, request: ApiPaymentRequest): PaymentRequest {
  const { payee } = request;
  return {
    ...request,
    payee: payee && {
      peer: payee.peerId !== undefined ? context.identity.toPeerRef(payee.peerId) : undefined,
      name: payee.name,
    },
  };
}

export function buildApiReceiveTarget(target: ReceiveTarget): ApiReceiveTarget {
  return { ...target, asset: buildApiAsset(target.asset) };
}

export function buildApiCheckout(context: NormalizeContext, checkout: Checkout): ApiCheckout {
  return {
    ...checkout,
    price: buildApiAmount(checkout.price),
    options: checkout.options.map((option) => buildApiSettlementOption(context, option)),
  };
}

function buildApiSettlementOption(context: NormalizeContext, option: SettlementOption): ApiSettlementOption {
  switch (option.kind) {
    case 'balance':
      return { ...option, amount: buildApiAmount(option.amount) };
    case 'request':
      return { ...option, request: buildApiPaymentRequest(context, option.request) };
    case 'card':
      return { ...option, total: buildApiAmount(option.total) };
    case 'external':
      return option;
  }
}

export function buildApiDisallowedGifts({ refused }: GiftAcceptance = {}): ApiDisallowedGiftsSettings | undefined {
  return refused?.length ? {
    shouldDisallowUnlimitedStarGifts: refused.includes('unlimited') || undefined,
    shouldDisallowLimitedStarGifts: refused.includes('limited') || undefined,
    shouldDisallowUniqueStarGifts: refused.includes('unique') || undefined,
    shouldDisallowPremiumGifts: refused.includes('tier') || undefined,
  } : undefined;
}
