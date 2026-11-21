// SPDX-License-Identifier: GPL-3.0-only

import type {
  CollectibleArtwork, PhotoMedia, StickerMedia, WalletCollectible,
} from '@laleo/protocol';

import { buildMedia } from './media';
import { USD } from './money';

export const MAIN_WALLET_ID = 'lwfixmain00nika00000000000000000000000000000001';
export const SAVED_WALLET_ID = 'lwfixsaved0nika00000000000000000000000000000002';
// What a phrase of twelve words that no fixture wallet uses restores
export const IMPORTED_WALLET_ID = 'lwfiximport0nika0000000000000000000000000000003';
export const CREATED_WALLET_ID = 'lwfixcreated0nika000000000000000000000000000004';
export const ALEX_WALLET_ID = 'lwfixalex000000000000000000000000000000000000005';

// Words from the standard BIP-39 list, which the phrase form suggests from. No real wallet uses these phrases.
export const PHRASES: Record<string, string[]> = {
  [MAIN_WALLET_ID]: [
    'orbit', 'ladder', 'meadow', 'harbor', 'velvet', 'canyon', 'enjoy', 'quantum', 'window', 'saddle',
    'pepper', 'glance',
  ],
  [SAVED_WALLET_ID]: [
    'ribbon', 'marble', 'copper', 'violin', 'sunset', 'island', 'garden', 'planet', 'silver', 'timber',
    'lemon', 'anchor',
  ],
};
export const ROTATED_PHRASE = ['bridge', 'castle', 'dragon', 'eagle', 'forest', 'guitar', 'hammer', 'jacket', 'magnet',
  'noble', 'olive', 'puzzle'];

const COLLECTIBLE_MEDIA_ID_BASE = 710_000;
const IMAGE_SIZE = 640;

type ArtworkSpec = {
  model: string;
  modelName: string;
  pattern: string;
  patternName: string;
  backdropName: string;
  colors: CollectibleArtwork['colors'];
};

type CollectibleSpec = Omit<WalletCollectible, 'artwork' | 'image'> & {
  artwork?: ArtworkSpec;
  hasImage?: true;
};

// One of each look: animated artwork, a plain picture, and items named after a handle or a number
const COLLECTIBLE_SPECS: CollectibleSpec[] = [
  {
    id: 'chain:laleo-fixture:comets:7',
    name: 'Comet #7',
    collection: { id: 'comets', name: 'Comets' },
    number: 7,
    supply: { issued: 312, total: 1000 },
    value: { asset: USD, value: 4200n },
    url: 'https://market.laleo.test/comets/7',
    artwork: {
      model: '☄️',
      modelName: 'Night Flight',
      pattern: '⭐',
      patternName: 'Star',
      backdropName: 'Deep Sea',
      colors: {
        center: '#4a7fb5', edge: '#1f3f66', pattern: '#0f2a4a', text: '#cfe4ff',
      },
    },
  },
  {
    id: 'chain:laleo-fixture:orbits:21',
    name: 'Orbit #21',
    collection: { id: 'orbits', name: 'Orbits' },
    number: 21,
    supply: { issued: 80, total: 500 },
    value: { asset: USD, value: 1800n },
    url: 'https://market.laleo.test/orbits/21',
    artwork: {
      model: '🪐',
      modelName: 'Ringed',
      pattern: '🌙',
      patternName: 'Moon',
      backdropName: 'Saffron',
      colors: {
        center: '#e0a94b', edge: '#a4651d', pattern: '#7a4510', text: '#fff0d4',
      },
    },
  },
  {
    id: 'inscription:laleo-fixture:9001',
    name: 'Inscription 9001',
    description: 'A picture written into a test chain.',
    collection: { id: 'inscriptions', name: 'Inscriptions' },
    attributes: [{ name: 'Block', value: '1024' }, { name: 'Type', value: 'image/png' }],
    url: 'https://market.laleo.test/inscriptions/9001',
    hasImage: true,
  },
  {
    id: 'name:laleo-fixture:nika.tcn',
    kind: 'handle',
    name: 'nika.tcn',
    description: 'A name in the test chain\'s own naming system.',
    url: 'https://market.laleo.test/names/nika.tcn',
  },
];

export const CARD_LIMITS = {
  maxStickers: 10,
  colorCollections: [{ id: 'comets', name: 'Comet' }, { id: 'orbits', name: 'Orbit' }],
};

export function buildCollectibles(): WalletCollectible[] {
  return COLLECTIBLE_SPECS.map(({ artwork, hasImage, ...collectible }, index) => {
    const mediaId = COLLECTIBLE_MEDIA_ID_BASE + index * 10;
    return {
      ...collectible,
      image: hasImage ? buildMedia({
        kind: 'photo', id: String(mediaId), width: IMAGE_SIZE, height: IMAGE_SIZE,
      }) as PhotoMedia : undefined,
      artwork: artwork && {
        ...artwork,
        model: buildMedia({ kind: 'sticker', id: String(mediaId + 1), emoji: artwork.model }) as StickerMedia,
        pattern: buildMedia({ kind: 'sticker', id: String(mediaId + 2), emoji: artwork.pattern }) as StickerMedia,
      },
    };
  });
}
