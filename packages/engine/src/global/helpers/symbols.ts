import type {
  ApiFormattedText,
  ApiMessage,
  ApiMessageEntityCustomEmoji,
  ApiRichTextCustomEmoji,
  ApiStickerSet,
  ApiStickerSetInfo,
} from '../../api/types';
import { ApiMessageEntityTypes } from '../../api/types';

import {
  COLLECTIBLE_STATUS_SET_ID,
  EFFECT_EMOJIS_SET_ID,
  EFFECT_STICKERS_SET_ID,
  FAVORITE_SYMBOL_SET_ID,
  POPULAR_SYMBOL_SET_ID,
  RECENT_SYMBOL_SET_ID,
  TOP_SYMBOL_SET_ID,
} from '../../config';
import { getRichMessageCustomEmojis } from './richMessage';

// Sets the pickers assemble from recent, favorite or suggested items; the backend has nothing to load for them
const LOCAL_SYMBOL_SET_IDS = new Set([
  TOP_SYMBOL_SET_ID,
  POPULAR_SYMBOL_SET_ID,
  RECENT_SYMBOL_SET_ID,
  COLLECTIBLE_STATUS_SET_ID,
  FAVORITE_SYMBOL_SET_ID,
  EFFECT_STICKERS_SET_ID,
  EFFECT_EMOJIS_SET_ID,
]);

export function getStickerHashById(stickerId: string, isPreview?: boolean) {
  const base = `document${stickerId}`;
  return !isPreview ? base : `${base}?size=m`;
}

export function containsCustomEmoji(formattedText: ApiFormattedText) {
  return formattedText.entities?.some((e) => e.type === ApiMessageEntityTypes.CustomEmoji);
}

export function stripCustomEmoji(text: ApiFormattedText): ApiFormattedText {
  if (!text.entities) return text;

  const entities = text.entities.filter((entity) => entity.type !== ApiMessageEntityTypes.CustomEmoji);
  return { ...text, entities };
}

// The server can report an installation date of zero
export function getIsLocalSymbolSet(stickerSetId: string) {
  return LOCAL_SYMBOL_SET_IDS.has(stickerSetId);
}

export function getIsStickerSetInstalled(stickerSet: Pick<ApiStickerSet, 'installedDate'>) {
  return stickerSet.installedDate !== undefined;
}

export function getMessageCustomEmojis(message: ApiMessage): (ApiMessageEntityCustomEmoji | ApiRichTextCustomEmoji)[] {
  const { text, richMessage } = message.content;
  const entityEmojis = text?.entities?.filter((entity): entity is ApiMessageEntityCustomEmoji => (
    entity.type === ApiMessageEntityTypes.CustomEmoji
  )) || [];

  return richMessage ? [...entityEmojis, ...getRichMessageCustomEmojis(richMessage)] : entityEmojis;
}

export function getUniqueStickerSetsInfo(sets: ApiStickerSetInfo[]) {
  return sets.reduce((acc, set) => {
    if ('shortName' in set) {
      if (acc.some((s) => 'shortName' in s && s.shortName === set.shortName)) {
        return acc;
      }
    }

    if ('id' in set) {
      if (acc.some((s) => 'id' in s && s.id === set.id)) {
        return acc;
      }
    }
    acc.push(set); // Optimization
    return acc;
  }, [] as ApiStickerSetInfo[]);
}
