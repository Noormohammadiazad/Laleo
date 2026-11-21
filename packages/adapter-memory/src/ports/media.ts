// SPDX-License-Identifier: GPL-3.0-only

import type { FetchedMedia, MediaPort, Wallpaper } from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';

import { renderMap, renderMedia } from '../render';
import { pause } from '../state';
import { getRenderSpec } from '../world/media';

const UPLOAD_STEP_MS = 100;
const UPLOAD_REF_PREFIX = 'upload-';
const WALLPAPERS: Wallpaper[] = [
  { id: 'meadow', colors: [0xDCEBC6, 0xA9D5B5, 0x86C7C0, 0xE9E3A8] },
  { id: 'dawn', colors: [0xFAD9C8, 0xF2B8C6, 0xC9B6E4, 0xF7E6B5] },
  { id: 'lagoon', colors: [0xBFE3F2, 0x8FC1E3] },
  { id: 'night', colors: [0x1E2A44, 0x3A2E58, 0x24505A, 0x2B2540], isDark: true },
];

export function createMediaPort(state: MemoryState): MediaPort {
  const uploadedWallpapers: Wallpaper[] = [];
  const rendered = new Map<string, Promise<Pick<FetchedMedia, 'data' | 'mimeType'>>>();

  function resolveBytes(ref: string, size?: number) {
    const upload = state.uploads.get(ref);
    if (upload) return Promise.resolve({ data: upload, mimeType: upload.type });

    const spec = getRenderSpec(ref);
    if (!spec) return Promise.reject(new ProtocolError({ code: 'NOT_FOUND', message: `Unknown media ${ref}` }));

    const key = size ? `${ref}?${size}` : ref;
    if (!rendered.has(key)) rendered.set(key, Promise.resolve(renderMedia(ref, spec, size)));
    return rendered.get(key)!;
  }

  return {
    async fetch(ref, { size, range, onProgress }) {
      const { data, mimeType } = await resolveBytes(ref, size);
      onProgress?.(data.size, data.size);
      if (!range) return { data, mimeType };

      const end = range.end === undefined ? undefined : range.end + 1;
      return { data: data.slice(range.start, end), mimeType, totalSize: data.size };
    },

    // Keeps the file in memory and reports progress in two steps, like a slow network would
    async upload(file, { onProgress }) {
      onProgress?.(file.size / 2, file.size);
      await pause(UPLOAD_STEP_MS);
      onProgress?.(file.size, file.size);

      const ref = `${UPLOAD_REF_PREFIX}${state.uploads.size + 1}`;
      state.uploads.set(ref, file);
      return ref;
    },

    wallpapers: () => Promise.resolve([...uploadedWallpapers, ...WALLPAPERS]),

    uploadWallpaper(file) {
      const ref = `${UPLOAD_REF_PREFIX}${state.uploads.size + 1}`;
      state.uploads.set(ref, file);
      const wallpaper: Wallpaper = {
        id: ref,
        media: {
          type: 'document', ref, fileName: file instanceof File ? file.name : '', size: file.size, mimeType: file.type,
        },
        isOwn: true,
      };
      uploadedWallpapers.unshift(wallpaper);
      return Promise.resolve(wallpaper);
    },

    map: renderMap,
  };
}
