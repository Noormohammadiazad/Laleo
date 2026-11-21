// SPDX-License-Identifier: GPL-3.0-only

import type { MediaPort, ProtocolErrorCode } from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import { MEDIA_PATH } from './wire';

type RequestOptions = {
  method?: string;
  headers?: Record<string, string>;
  body?: Blob;
  signal?: AbortSignal;
};

// Small enough to start over after a failure, and to show progress
const UPLOAD_PART_SIZE = 512 * 1024;
const MAX_ATTEMPTS = 4;
const RETRY_DELAY_MS = 500;
const PREVIEW_TYPE = 'image/webp';
const PREVIEW_QUALITY = 0.8;
const ERROR_CODES: Record<number, ProtocolErrorCode> = {
  401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 413: 'INVALID', 415: 'INVALID', 416: 'INVALID',
};
const RE_CONTENT_RANGE = /\/(\d+)$/;

// Files over plain HTTP: whole or by range, and in parts on the way up, so a broken upload goes on where it stopped
export function createMediaPort(baseUrl: URL, getToken: () => string | undefined): MediaPort {
  async function request(url: URL, { headers, ...options }: RequestOptions) {
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(url, {
        ...options, headers: { ...headers, Authorization: `Bearer ${getToken() ?? ''}` },
      }).catch((err: unknown) => {
        if (options.signal?.aborted || attempt === MAX_ATTEMPTS) {
          throw options.signal?.aborted ? err : new ProtocolError({ code: 'NETWORK' });
        }
        return undefined;
      });
      if (response?.ok) return response;
      if (response) throw new ProtocolError({ code: ERROR_CODES[response.status] || 'INTERNAL' });
      await pause(RETRY_DELAY_MS * attempt);
    }
  }

  return {
    async fetch(ref, {
      size, range, onProgress, signal,
    }) {
      const response = await request(new URL(`${MEDIA_PATH}/${encodeURIComponent(ref)}`, baseUrl), {
        headers: range && { Range: `bytes=${range.start}-${range.end ?? ''}` }, signal,
      });
      const mimeType = response.headers.get('Content-Type') || 'application/octet-stream';
      const [, totalSize] = response.headers.get('Content-Range')?.match(RE_CONTENT_RANGE) || [];
      const data = await readBody(response, mimeType, onProgress);

      return {
        data: size ? await shrinkImage(data, size) : data,
        mimeType,
        totalSize: totalSize ? Number(totalSize) : undefined,
      };
    },

    async upload(file, { fileName, onProgress, signal }) {
      const created = await request(new URL(MEDIA_PATH, baseUrl), {
        method: 'POST',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'Upload-Length': String(file.size),
          'Upload-Name': encodeURIComponent(fileName || ''),
        },
        signal,
      });
      const { id } = await created.json() as { id: string };

      const url = new URL(`${MEDIA_PATH}/${id}`, baseUrl);
      for (let offset = 0; offset < file.size;) {
        const response = await request(url, {
          method: 'PATCH',
          headers: { 'Upload-Offset': String(offset) },
          body: file.slice(offset, offset + UPLOAD_PART_SIZE),
          signal,
        });
        // Where to go on, whether or not a part that failed had arrived
        offset = Number(response.headers.get('Upload-Offset'));
        onProgress?.(offset, file.size);
      }
      return id;
    },
  };
}

async function readBody(response: Response, mimeType: string, onProgress?: (loaded: number, total?: number) => void) {
  if (!response.body || !onProgress) return new Blob([await response.arrayBuffer()], { type: mimeType });

  const total = Number(response.headers.get('Content-Length')) || undefined;
  const parts: BlobPart[] = [];
  const reader = response.body.getReader();
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Blob(parts, { type: mimeType });
    parts.push(value);
    loaded += value.byteLength;
    onProgress(loaded, total);
  }
}

// The server keeps files as they are, so previews of pictures are made here. It has none of videos.
async function shrinkImage(data: Blob, size: number) {
  if (!data.type.startsWith('image/')) throw new ProtocolError({ code: 'UNSUPPORTED' });
  if (typeof OffscreenCanvas === 'undefined') return data;

  const bitmap = await createImageBitmap(data);
  const scale = size / Math.max(bitmap.width, bitmap.height);
  if (scale >= 1) return data;

  const canvas = new OffscreenCanvas(Math.ceil(bitmap.width * scale), Math.ceil(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.convertToBlob({ type: PREVIEW_TYPE, quality: PREVIEW_QUALITY });
}

function pause(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
