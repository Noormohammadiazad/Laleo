// SPDX-License-Identifier: GPL-3.0-only

import type {
  PaymentQuote, SavedWallet, StakingPosition, StickerMedia, WalletBalance, WalletCard, WalletCollectible, WalletState,
  WalletTransaction,
} from '@laleo/protocol';

import type {
  ApiPaymentQuote, ApiStarGiftAttribute, ApiStarGiftUnique, ApiWalletBalance, ApiWalletCard, ApiWalletCardSticker,
  ApiWalletCollectible, ApiWalletSavedWallet, ApiWalletStakingInfo, ApiWalletState, ApiWalletTransaction,
  ApiWalletTransactionPeer, ApiWebDocument,
} from '../../api/types';
import type { NormalizeContext } from './context';

import { buildApiSticker, PHOTO_SIZE_LIMITS } from './media';
import { buildApiAmount, buildApiAsset } from './money';

const COLLECTIBLE_IMAGE_SIZE = 'y';
const COLLECTIBLE_THUMB_SIZE = 'm';
const IMAGE_MIME_TYPE = 'image/jpeg';
const STAKING_ACTIONS = { deposit: 'deposit', withdrawal: 'withdraw', withdrawalRequest: 'withdrawPending' } as const;
// Collections say nothing about how rare an attribute is
const NO_RARITY = { type: 'regular', rarityPercent: 0 } as const;

export function buildApiWalletState({ status, id, keys }: WalletState): ApiWalletState {
  return {
    status,
    address: id,
    hasKeys: Boolean(keys),
    hasLocalSecret: Boolean(keys?.isOnDevice),
    isBackupEnabled: Boolean(keys?.hasBackup),
    canExportPhrase: Boolean(keys?.canExportPhrase),
    canEnableBackup: Boolean(keys?.canEnableBackup),
  };
}

export function buildApiWalletBalance(balance: WalletBalance): ApiWalletBalance {
  return {
    ...balance,
    asset: buildApiAsset(balance.asset),
    fiatValue: balance.fiatValue && buildApiAmount(balance.fiatValue),
  };
}

export function buildApiPaymentQuote({ fee, total, sponsorship }: PaymentQuote): ApiPaymentQuote {
  return { fee, total, sponsorship };
}

export function buildApiSavedWallet({ id, balance }: SavedWallet): ApiWalletSavedWallet {
  return { address: id, balance: balance && buildApiAmount(balance) };
}

export function buildApiWalletTransaction(
  context: NormalizeContext, transaction: WalletTransaction,
): ApiWalletTransaction {
  const {
    id, asset, rail, isIncoming, amount, fee, date, status, memo, isMemoPrivate, collectible, isKeyChange,
    isFeeSponsored, receiveId, token, url,
  } = transaction;
  return {
    id,
    asset: buildApiAsset(asset),
    rail,
    isIncoming: Boolean(isIncoming),
    isPending: status === 'pending' || undefined,
    isFailed: status === 'failed' || undefined,
    isExpired: status === 'expired' || undefined,
    isGasless: isFeeSponsored,
    isKeyChange,
    peer: buildApiTransactionPeer(context, transaction),
    amount,
    fee,
    comment: memo,
    hasEncryptedComment: isMemoPrivate,
    timestamp: date,
    collectible: collectible && buildApiWalletCollectible(context, collectible),
    receiveId,
    token,
    url,
  };
}

function buildApiTransactionPeer(
  context: NormalizeContext, { counterparty, rail }: WalletTransaction,
): ApiWalletTransactionPeer {
  const {
    peer, target: address, name: domain, kind, stakingAction,
  } = counterparty || {};

  if (kind === 'gifts') return { type: 'gifts' };
  if (kind === 'staking') return { type: 'staking', action: STAKING_ACTIONS[stakingAction ?? 'deposit'] };
  if (kind === 'topUp') return { type: 'onramp', address, providerName: domain ?? '' };
  if (peer) {
    const peerId = context.identity.toEngineId(peer);
    return peer.kind === 'user'
      ? { type: 'user', userId: peerId, address, domain }
      : { type: 'channel', channelId: peerId, address, domain };
  }

  return address !== undefined && rail === 'address'
    ? { type: 'address', address, domain } : { type: 'unsupported', address, domain };
}

export function buildApiWalletStaking({
  asset, staked, available, pending, yearlyRate, round, minStake, minUnstake, stakeReserve = 0n, unstakeReserve = 0n,
  status,
}: StakingPosition): ApiWalletStakingInfo {
  return {
    asset: buildApiAsset(asset),
    isHalted: status === 'halted' || undefined,
    areDepositsClosed: status === 'depositsClosed' || undefined,
    apr: yearlyRate,
    staked,
    available,
    pending,
    roundClosesAt: round.endsAt,
    roundDuration: round.duration,
    minStake,
    minUnstake,
    stakeReserve,
    unstakeReserve,
  };
}

export function buildApiWalletCollectible(
  context: NormalizeContext, collectible: WalletCollectible,
): ApiWalletCollectible {
  const {
    id, kind, name, description, attributes, image, artwork, url,
  } = collectible;
  const base = {
    address: id,
    name,
    description,
    attributes: attributes?.map((attribute) => ({ traitType: attribute.name, value: attribute.value })),
    image: image && buildApiImageDocument(context, image.ref, COLLECTIBLE_IMAGE_SIZE),
    imageSmall: image && buildApiImageDocument(context, image.ref, COLLECTIBLE_THUMB_SIZE),
    marketUrl: url,
  };

  if (artwork) return { ...base, type: 'gift', gift: buildCollectibleGift(context, collectible) };

  return { ...base, type: kind === 'handle' ? 'username' : kind === 'number' ? 'number' : 'other' };
}

export function buildApiWalletCard(
  context: NormalizeContext, {
    walletId, balance, stickers, backgroundId,
  }: WalletCard,
): ApiWalletCard {
  return {
    address: walletId,
    balance: balance && buildApiAmount(balance),
    stickers: stickers?.flatMap(({ collectible, placement }): ApiWalletCardSticker[] => {
      const gift = buildCollectibleGift(context, collectible);
      return gift ? [{ address: collectible.id, coordinates: placement, gift }] : [];
    }),
    backgroundAddress: backgroundId,
  };
}

// An item with artwork is drawn by the unique gift screens, so it becomes a gift that names the item as its NFT
export function buildCollectibleGift(
  context: NormalizeContext, collectible: WalletCollectible, ownerId?: string,
): ApiStarGiftUnique | undefined {
  const {
    id, name, artwork, collection, number, supply, value, isOnProfile,
  } = collectible;
  if (!artwork) return undefined;

  const { colors, pattern } = artwork;
  const attributes: ApiStarGiftAttribute[] = [
    {
      type: 'model',
      name: artwork.modelName ?? '',
      sticker: buildApiSticker(context, artwork.model),
      rarity: NO_RARITY,
    },
    {
      type: 'backdrop',
      backdropId: 0,
      name: artwork.backdropName ?? '',
      centerColor: colors.center,
      edgeColor: colors.edge,
      patternColor: colors.pattern,
      textColor: colors.text,
      rarity: NO_RARITY,
    },
  ];
  if (pattern) attributes.push(buildPatternAttribute(context, pattern, artwork.patternName));

  return {
    type: 'starGiftUnique',
    id,
    regularGiftId: collection?.id ?? id,
    title: collection?.name ?? name ?? '',
    number: number ?? 0,
    issuedCount: supply?.issued ?? 0,
    totalCount: supply?.total ?? 0,
    attributes,
    slug: id,
    ownerId,
    // Only an item outside the account's gifts has a place of its own
    giftAddress: ownerId ? undefined : id,
    // The gift screens format this value as fiat in the currency's minor units
    valueCurrency: value?.asset.isFiat ? value.asset.symbol : undefined,
    valueAmount: value?.asset.isFiat ? Number(value.value) : undefined,
    hostPeerId: isOnProfile && context.selfRef ? context.identity.toEngineId(context.selfRef) : undefined,
  };
}

function buildPatternAttribute(
  context: NormalizeContext, pattern: StickerMedia, name = '',
): ApiStarGiftAttribute {
  return {
    type: 'pattern', name, sticker: buildApiSticker(context, pattern), rarity: NO_RARITY,
  };
}

// The media hash of a web document ends with its `url`, which the runtime resolves like a photo's own hash
export function buildApiImageDocument(context: NormalizeContext, ref: string, size: string): ApiWebDocument {
  const side = PHOTO_SIZE_LIMITS[size];
  return {
    mediaType: 'webDocument',
    url: `photo${context.media.toEngineId(ref)}?size=${size}`,
    size: 0,
    mimeType: IMAGE_MIME_TYPE,
    dimensions: { width: side, height: side },
  };
}
