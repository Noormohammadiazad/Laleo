// SPDX-License-Identifier: GPL-3.0-only

import type { IncomingMessage, ServerResponse } from 'node:http';

import type { Store, StoredFile } from './store';

import { MAX_UPLOAD_BYTES } from '../limits';
import { createId } from './store';

const MAX_PART_BYTES = 1024 * 1024;
const MAX_NAME_LENGTH = 255;
const PREFLIGHT_LIFETIME = 86400;
const RE_MIME_TYPE = /^[\w.+-]+\/[\w.+-]+$/;
const RE_RANGE = /^bytes=(\d*)-(\d*)$/;

const STATUS = {
  ok: 200, created: 201, noContent: 204, partial: 206, invalid: 400, unauthorized: 401, notFound: 404, conflict: 409,
  tooBig: 413, unsatisfiable: 416, notAllowed: 405,
} as const;

// Files over HTTP: `POST` announces one, `PATCH` adds its parts in order, and `GET` returns it whole or by range.
// The page may come from another origin; what protects a file is the token, never a cookie.
export async function handleFileRequest(
  store: Store, request: IncomingMessage, response: ServerResponse, fileId: string | undefined,
) {
  response.setHeader('Access-Control-Allow-Origin', '*');
  if (request.method === 'OPTIONS') {
    response.writeHead(STATUS.noContent, {
      'Access-Control-Allow-Methods': 'GET, POST, PATCH',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type, Range, Upload-Length, Upload-Name, Upload-Offset',
      'Access-Control-Max-Age': PREFLIGHT_LIFETIME,
    }).end();
    return;
  }

  const token = request.headers.authorization?.replace(/^Bearer /, '');
  const session = token ? store.findSession(token) : undefined;
  if (!session) {
    response.writeHead(STATUS.unauthorized).end();
    return;
  }

  if (request.method === 'POST' && fileId === undefined) {
    createFile(store, session.userId, request, response);
    return;
  }

  const file = fileId === undefined ? undefined : store.findFile(session.userId, fileId);
  if (!file) {
    response.writeHead(STATUS.notFound).end();
  } else if (request.method === 'PATCH' && file.ownerId === session.userId) {
    await receivePart(file, request, response);
  } else if (request.method === 'GET') {
    sendFile(file, request, response);
  } else {
    response.writeHead(STATUS.notAllowed).end();
  }
}

function createFile(store: Store, ownerId: string, { headers }: IncomingMessage, response: ServerResponse) {
  const size = Number(headers['upload-length']);
  const mimeType = headers['content-type'] ?? '';
  const name = decodeName(headers['upload-name']);
  if (!Number.isInteger(size) || size <= 0 || !RE_MIME_TYPE.test(mimeType) || name === undefined) {
    response.writeHead(STATUS.invalid).end();
    return;
  }
  if (size > MAX_UPLOAD_BYTES) {
    response.writeHead(STATUS.tooBig).end();
    return;
  }

  const id = createId();
  store.files.set(id, {
    id, ownerId, mimeType, name, size, parts: [], receivedSize: 0, conversationIds: new Set(),
  });
  response.writeHead(STATUS.created, { 'Content-Type': 'application/json' }).end(JSON.stringify({ id }));
}

async function receivePart(file: StoredFile, request: IncomingMessage, response: ServerResponse) {
  response.setHeader('Access-Control-Expose-Headers', 'Upload-Offset');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_PART_BYTES) {
      response.writeHead(STATUS.tooBig, { Connection: 'close' }).end();
      return;
    }
    chunks.push(chunk);
  }

  // A part that is sent again after its answer got lost is already here
  const offset = Number(request.headers['upload-offset']);
  if (offset === file.receivedSize && size <= file.size - offset) {
    file.parts.push(...chunks);
    file.receivedSize += size;
  } else if (!(offset + size <= file.receivedSize)) {
    response.writeHead(STATUS.conflict).end();
    return;
  }
  response.writeHead(STATUS.noContent, { 'Upload-Offset': file.receivedSize }).end();
}

function sendFile(file: StoredFile, { headers }: IncomingMessage, response: ServerResponse) {
  if (file.receivedSize !== file.size) {
    response.writeHead(STATUS.notFound).end();
    return;
  }
  if (file.parts.length > 1) file.parts = [Buffer.concat(file.parts)];
  const [data] = file.parts;

  // An uploaded page or picture must not run as a page of this server
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Content-Disposition', 'attachment');
  response.setHeader('Content-Type', file.mimeType);
  response.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  response.setHeader('Accept-Ranges', 'bytes');
  response.setHeader('Access-Control-Expose-Headers', 'Content-Range');
  if (!headers.range) {
    response.writeHead(STATUS.ok, { 'Content-Length': data.length }).end(data);
    return;
  }

  const range = parseRange(headers.range, data.length);
  if (!range) {
    response.writeHead(STATUS.unsatisfiable, { 'Content-Range': `bytes */${data.length}` }).end();
    return;
  }
  response.writeHead(STATUS.partial, {
    'Content-Length': range.end - range.start + 1,
    'Content-Range': `bytes ${range.start}-${range.end}/${data.length}`,
  }).end(data.subarray(range.start, range.end + 1));
}

// One range: `start-end`, `start-` or the last bytes as `-count`
function parseRange(header: string, size: number) {
  const [, first, last] = RE_RANGE.exec(header) || [];
  if (!first && !last) return undefined;

  const start = first ? Number(first) : Math.max(size - Number(last), 0);
  const end = first && last ? Math.min(Number(last), size - 1) : size - 1;
  return start <= end ? { start, end } : undefined;
}

function decodeName(header: string | string[] | undefined) {
  try {
    return decodeURIComponent(String(header ?? '')).replace(/[/\\\0]/g, '_').slice(0, MAX_NAME_LENGTH);
  } catch {
    return undefined;
  }
}
