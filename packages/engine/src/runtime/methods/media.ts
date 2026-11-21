// SPDX-License-Identifier: GPL-3.0-only

import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';
import { ApiMediaFormat } from '../../api/types';

import { PHOTO_SIZE_LIMITS } from '../normalize/media';

// The UI names media with hashes built in its selectors: `photo<id>?size=x`, `document<id>`, `sticker<id>` and
// `avatar<peer id>?<photo id>`. Each id is an engine media id the registry resolves to the adapter's ref. Streaming
// requests from the service worker pass the whole `/progressive/<hash>` URL, so the hash is matched at the end.
const RE_MEDIA_HASH = /(photo|document|sticker|wallpaper|avatar|profile)(-?\d+)(?:\?([^/]*))?$/;
// Maps are drawn for a place instead of being stored, see `buildStaticMapHash`
const MAP_HASH_PREFIX = 'staticMap?';

export const MEDIA_METHODS = {
  async downloadMedia(runtime, {
    url, mediaFormat, start, end,
  }, onProgress) {
    if (url.startsWith(MAP_HASH_PREFIX)) {
      return fetchMap(runtime, new URLSearchParams(url.slice(MAP_HASH_PREFIX.length)));
    }

    const request = parseMediaHash(runtime, url);
    if (!request) return undefined;

    const abortController = new AbortController();
    if (onProgress) runtime.progressControllers.set(onProgress, abortController);

    const media = await runtime.adapter.media.fetch(request.ref, {
      size: request.size,
      range: start !== undefined ? { start, end } : undefined,
      onProgress: onProgress && ((loaded, total) => onProgress(total ? loaded / total : 1)),
      signal: abortController.signal,
    });
    const fullSize = media.totalSize ?? media.data.size;

    if (mediaFormat === ApiMediaFormat.Progressive || mediaFormat === ApiMediaFormat.DownloadUrl) {
      return {
        dataBlob: '', arrayBuffer: await media.data.arrayBuffer(), mimeType: media.mimeType, fullSize,
      };
    }

    if (mediaFormat === ApiMediaFormat.Text) {
      return {
        dataBlob: await media.data.text(), arrayBuffer: undefined, mimeType: media.mimeType, fullSize,
      };
    }

    return {
      dataBlob: media.data, arrayBuffer: undefined, mimeType: media.mimeType, fullSize,
    };
  },
} satisfies RuntimeMethods;

async function fetchMap({ adapter }: Runtime, query: URLSearchParams) {
  const media = await adapter.media.map?.({
    latitude: Number(query.get('lat')),
    longitude: Number(query.get('long')),
    width: Number(query.get('w')),
    height: Number(query.get('h')),
    scale: Number(query.get('scale')),
    zoom: Number(query.get('zoom')),
    accuracyRadius: Number(query.get('accuracyRadius')) || undefined,
  });
  return media && {
    dataBlob: media.data, arrayBuffer: undefined, mimeType: media.mimeType, fullSize: media.data.size,
  };
}

function parseMediaHash({ context }: Runtime, url: string) {
  const match = RE_MEDIA_HASH.exec(url);
  if (!match) return undefined;

  const [, kind, id, query = ''] = match;
  if (kind === 'avatar' || kind === 'profile') {
    const ref = context.media.toRef(query);
    return ref !== undefined ? { ref, size: undefined } : undefined;
  }

  const ref = context.media.toRef(id);
  const sizeType = new URLSearchParams(query).get('size');
  return ref !== undefined ? { ref, size: sizeType ? PHOTO_SIZE_LIMITS[sizeType] : undefined } : undefined;
}
