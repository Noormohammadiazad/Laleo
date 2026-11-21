// SPDX-License-Identifier: GPL-3.0-only

const ASSET_URLS = {
  clip: new URL('./assets/clip.mp4', import.meta.url),
  loop: new URL('./assets/loop.mp4', import.meta.url),
  tone: new URL('./assets/tone.ogg', import.meta.url),
};

export type AssetName = keyof typeof ASSET_URLS;

export const ASSET_MIME_TYPES: Record<AssetName, string> = {
  clip: 'video/mp4',
  loop: 'video/mp4',
  tone: 'audio/ogg',
};

// Reads an asset's bytes from its URL; environments without `fetch` for module URLs pass their own
export type AssetLoader = (url: URL) => Promise<ArrayBuffer>;

const assetBuffers = new Map<AssetName, ArrayBuffer>();

// Loaded before the world is built, so every media object advertises the exact byte size that range requests serve
export async function loadAssets(loadAsset: AssetLoader = fetchAsset) {
  await Promise.all(Object.entries(ASSET_URLS).map(async ([name, url]) => {
    assetBuffers.set(name as AssetName, await loadAsset(url));
  }));
}

export function getAssetBuffer(name: AssetName) {
  return assetBuffers.get(name)!;
}

export function getAssetSize(name: AssetName) {
  return getAssetBuffer(name).byteLength;
}

async function fetchAsset(url: URL) {
  const response = await fetch(url);
  return response.arrayBuffer();
}
