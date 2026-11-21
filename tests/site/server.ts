// SPDX-License-Identifier: GPL-3.0-only

import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

import { SITE_PATH, SITE_PORT } from './address';

const SITE_DIR = path.resolve('dist');
const CONTENT_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const DEFAULT_CONTENT_TYPE = 'application/octet-stream';

// Serves the production build like GitHub Pages: below the name of the repository, without headers of its own, with
// byte ranges and with a real 404 for everything else
createServer((request, response) => {
  const { pathname } = new URL(request.url!, `http://localhost:${SITE_PORT}`);
  const file = getFile(decodeURIComponent(pathname));
  if (!file) {
    response.writeHead(404, { 'Content-Type': CONTENT_TYPES['.html'] }).end('Not found');
    return;
  }

  const headers = {
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'max-age=600',
    'Content-Type': CONTENT_TYPES[path.extname(file.path)] ?? DEFAULT_CONTENT_TYPE,
  };
  const [, first, last] = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '') ?? [];
  const start = Number(first ?? 0);
  const end = last ? Math.min(Number(last), file.size - 1) : file.size - 1;
  response.writeHead(first ? 206 : 200, {
    ...headers,
    'Content-Length': end - start + 1,
    ...first && { 'Content-Range': `bytes ${start}-${end}/${file.size}` },
  });
  createReadStream(file.path, { start, end }).pipe(response);
}).listen(SITE_PORT);

function getFile(pathname: string) {
  if (!pathname.startsWith(SITE_PATH)) return undefined;

  const relativePath = pathname.slice(SITE_PATH.length) || 'index.html';
  const filePath = path.join(SITE_DIR, relativePath);
  const stats = filePath.startsWith(SITE_DIR) ? statSync(filePath, { throwIfNoEntry: false }) : undefined;
  return stats?.isFile() ? { path: filePath, size: stats.size } : undefined;
}
