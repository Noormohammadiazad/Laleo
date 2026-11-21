// SPDX-License-Identifier: GPL-3.0-only

import type { FetchedMedia, MapPictureQuery } from '@laleo/protocol';
import { gzipSync, strToU8 } from 'fflate';

import type { AssetName } from './assets';
import type { RenderSpec } from './world/media';

import { buildStickerAnimation } from './world/lottie';
import { createRandom } from './random';

import { ASSET_MIME_TYPES, getAssetBuffer } from './assets';

const DEFAULT_IMAGE_SIZE = 800;
const AVATAR_SIZE = 320;
const STICKER_PREVIEW_SIZE = 128;
const EMOJI_IMAGE_SIZE = 128;
const EMOJI_BASELINE_SHIFT = 6;
const JPEG_QUALITY = 0.86;
const SHAPE_COUNT = 7;
const MINIMAL_PDF = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n'
  + '2 0 obj<</Type/Pages/Count 0/Kids[]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n';

type RenderedMedia = Pick<FetchedMedia, 'data' | 'mimeType'>;

// Draws the bytes behind a media ref. Images are drawn deterministically from their ref, so each photo, avatar and
// story looks the same on every run; video and audio come from the generated assets. `size` asks for a still image
// no larger than that on its longest side.
const MAP_TILE_SIZE = 256;
const MAP_BLOCK_WIDTH = 88;
const MAP_BLOCK_HEIGHT = 56;
const MAP_STREET_WIDTH = 10;
const MAP_BLOCK_RADIUS = 4;
const MAP_PARK_ODDS = 6;
const MAP_CANAL_PERIOD = 5;
const MAP_COLORS = {
  ground: '#ffffff', block: '#eceae4', park: '#cfe8c6', water: '#b9dcf0',
};

export function renderMedia(ref: string, spec: RenderSpec, size?: number): Promise<RenderedMedia> | RenderedMedia {
  switch (spec.kind) {
    case 'avatar':
      return renderImage(spec.seed, AVATAR_SIZE, AVATAR_SIZE);
    case 'photo':
      return renderPhoto(ref, spec.width, spec.height, size);
    case 'video':
      return size ? renderPhoto(ref, spec.width, spec.height, size) : readAsset(spec.isGif ? 'loop' : 'clip');
    case 'voice':
    case 'audio':
      return readAsset('tone');
    case 'sticker':
      return size ? renderImage(`sticker-${ref}`, STICKER_PREVIEW_SIZE, STICKER_PREVIEW_SIZE) : buildSticker(ref);
    case 'document':
      return { data: new Blob([MINIMAL_PDF], { type: spec.mimeType }), mimeType: spec.mimeType };
    case 'emoji':
      return renderEmoji(spec.emoji);
  }
}

export function fitInto(width: number, height: number, maxSide: number) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

function renderPhoto(ref: string, width: number, height: number, size = DEFAULT_IMAGE_SIZE) {
  const fitted = fitInto(width, height, size);
  return renderImage(`media-${ref}`, fitted.width, fitted.height);
}

function readAsset(name: AssetName): RenderedMedia {
  const mimeType = ASSET_MIME_TYPES[name];
  return { data: new Blob([getAssetBuffer(name)], { type: mimeType }), mimeType };
}

function buildSticker(ref: string): RenderedMedia {
  const mimeType = 'application/x-tgsticker';
  const json = JSON.stringify(buildStickerAnimation(hashSeed(ref)));
  return { data: new Blob([gzipSync(strToU8(json))], { type: mimeType }), mimeType };
}

async function renderImage(seed: string, width: number, height: number): Promise<RenderedMedia> {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d')!;
  const random = createRandom(hashSeed(seed));
  const hue = random.int(0, 359);

  const gradient = context.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, `hsl(${hue} 65% 58%)`);
  gradient.addColorStop(1, `hsl(${(hue + 55) % 360} 60% 32%)`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);

  for (let index = 0; index < SHAPE_COUNT; index++) {
    const radius = random.int(Math.round(width * 0.06), Math.round(width * 0.3));
    context.fillStyle = `hsl(${(hue + random.int(-40, 120) + 360) % 360} 80% ${random.int(55, 85)}% / 0.35)`;
    context.beginPath();
    context.arc(random.int(0, width), random.int(0, height), radius, 0, Math.PI * 2);
    context.fill();
  }

  const mimeType = 'image/jpeg';
  return { data: await canvas.convertToBlob({ type: mimeType, quality: JPEG_QUALITY }), mimeType };
}

// An invented city: blocks between streets, a canal, and parks. Its grid is fixed to the ground, so that neighboring
// maps agree.
export async function renderMap({
  latitude, longitude, width, height, scale, zoom,
}: MapPictureQuery): Promise<RenderedMedia> {
  const canvas = new OffscreenCanvas(width * scale, height * scale);
  const context = canvas.getContext('2d')!;
  context.scale(scale, scale);
  context.fillStyle = MAP_COLORS.ground;
  context.fillRect(0, 0, width, height);

  const { x, y } = projectToMap(latitude, longitude, zoom);
  const left = x - width / 2;
  const top = y - height / 2;
  const firstColumn = Math.floor(left / MAP_BLOCK_WIDTH);
  const firstRow = Math.floor(top / MAP_BLOCK_HEIGHT);

  for (let column = firstColumn; column * MAP_BLOCK_WIDTH < left + width; column++) {
    for (let row = firstRow; row * MAP_BLOCK_HEIGHT < top + height; row++) {
      const random = createRandom(hashSeed(`${column}:${row}`));
      const isPark = random.int(0, MAP_PARK_ODDS) === 0;
      context.fillStyle = row % MAP_CANAL_PERIOD === 0 ? MAP_COLORS.water : isPark ? MAP_COLORS.park : MAP_COLORS.block;
      context.beginPath();
      context.roundRect(
        column * MAP_BLOCK_WIDTH - left + MAP_STREET_WIDTH / 2,
        row * MAP_BLOCK_HEIGHT - top + MAP_STREET_WIDTH / 2,
        MAP_BLOCK_WIDTH - MAP_STREET_WIDTH,
        MAP_BLOCK_HEIGHT - MAP_STREET_WIDTH,
        MAP_BLOCK_RADIUS,
      );
      context.fill();
    }
  }

  const mimeType = 'image/png';
  return { data: await canvas.convertToBlob({ type: mimeType }), mimeType };
}

// Web Mercator, in pixels from the map's top left corner
function projectToMap(latitude: number, longitude: number, zoom: number) {
  const size = MAP_TILE_SIZE * 2 ** zoom;
  const sine = Math.sin(latitude * Math.PI / 180);
  return {
    x: (longitude / 360 + 0.5) * size,
    y: (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * size,
  };
}

async function renderEmoji(emoji: string): Promise<RenderedMedia> {
  const canvas = new OffscreenCanvas(EMOJI_IMAGE_SIZE, EMOJI_IMAGE_SIZE);
  const context = canvas.getContext('2d')!;
  context.font = `${Math.round(EMOJI_IMAGE_SIZE * 0.8)}px sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(emoji, EMOJI_IMAGE_SIZE / 2, EMOJI_IMAGE_SIZE / 2 + EMOJI_BASELINE_SHIFT);

  const mimeType = 'image/png';
  return { data: await canvas.convertToBlob({ type: mimeType }), mimeType };
}

// FNV-1a: a stable 32-bit seed from any string id
function hashSeed(value: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return hash >>> 0;
}
