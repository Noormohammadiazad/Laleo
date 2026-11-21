// SPDX-License-Identifier: GPL-3.0-only

import { existsSync, promises as fs, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

import { ASSET_PACKS } from '../packages/engine/brand/assets.config.ts';

type EmojiSize = keyof typeof EMOJI_TYPES;

const ROOT_DIR = path.join(import.meta.dirname, '..');
const APP_ASSETS_DIR = path.join(ROOT_DIR, 'packages', 'engine', 'src', 'assets');
const PUBLIC_DIR = path.join(ROOT_DIR, 'packages', 'engine', 'public');
const PACK_APP_DIR = 'assets';
const PACK_PUBLIC_DIR = 'public';
const EMOJI_TYPES = {
  small: { extension: 'png', mime: 'image/png' },
  big: { extension: 'svg', mime: 'image/svg+xml' },
} as const;
const RE_EMOJI_REQUEST = /^\/emoji\/(small|big)\/([\da-f-]+)\.(?:png|svg)$/;
const MIME_TYPES: Record<string, string> = {
  '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.png': 'image/png', '.svg': 'image/svg+xml',
};
const VARIATION_SELECTOR = 'fe0f';
const ZERO_WIDTH_JOINER = '200d';
const WRITE_BATCH = 256;

// Serves the asset packs chosen in `brand/assets.config.ts`. The emoji pack becomes `emoji/small` and `emoji/big`. An
// overlay is a directory whose `assets/` and `public/` mirror `src/assets/` and `public/`: a file in it stands in for
// the app's own file of the same path, so that swapping a sound, an animation or an icon changes no code.
export default function buildAssetPacksPlugin(): Plugin {
  const { emoji, overlays } = ASSET_PACKS;
  const overlayDirs = overlays.map((directory) => path.resolve(ROOT_DIR, directory));
  const codesByKey = new Map(emoji.CODES.map((code) => [removeVariationSelectors(code), code]));

  return {
    name: 'asset-packs',
    enforce: 'pre',

    async resolveId(source, importer, options) {
      if (!overlayDirs.length || !importer) return undefined;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (!resolved) return undefined;

      const [file, query] = resolved.id.split('?');
      if (!file.startsWith(APP_ASSETS_DIR + path.sep)) return undefined;
      const replacement = findInOverlays(overlayDirs, PACK_APP_DIR, path.relative(APP_ASSETS_DIR, file));
      return replacement && (query ? `${replacement}?${query}` : replacement);
    },

    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const { pathname } = new URL(request.url || '/', 'http://localhost');
        const [, size, name] = pathname.match(RE_EMOJI_REQUEST) || [];
        const code = name && codesByKey.get(removeVariationSelectors(name));
        const image = code && emoji.readImage(size as EmojiSize, code);
        if (image) {
          response.setHeader('Content-Type', EMOJI_TYPES[size as EmojiSize].mime);
          response.end(image);
          return;
        }

        const file = findInOverlays(overlayDirs, PACK_PUBLIC_DIR, pathname.slice(1));
        if (!file) {
          next();
          return;
        }
        response.setHeader('Content-Type', MIME_TYPES[path.extname(file)] || 'application/octet-stream');
        response.end(readFileSync(file));
      });
    },

    // The bundle is on disk by now, the contents of `public/` included
    async writeBundle({ dir }) {
      const images = emoji.CODES.flatMap((code) => (Object.keys(EMOJI_TYPES) as EmojiSize[]).flatMap((size) => {
        const image = emoji.readImage(size, code);
        if (!image) throw new Error(`The emoji pack has no ${size} image of ${code}`);
        return getRequestedNames(code).map((name) => ({
          file: path.join(dir!, 'emoji', size, `${name}.${EMOJI_TYPES[size].extension}`), image,
        }));
      }));
      await Promise.all((Object.keys(EMOJI_TYPES) as EmojiSize[]).map((size) => (
        fs.mkdir(path.join(dir!, 'emoji', size), { recursive: true })
      )));
      for (let i = 0; i < images.length; i += WRITE_BATCH) {
        await Promise.all(images.slice(i, i + WRITE_BATCH).map(({ file, image }) => fs.writeFile(file, image)));
      }

      for (const overlayDir of overlayDirs) {
        const publicDir = path.join(overlayDir, PACK_PUBLIC_DIR);
        if (existsSync(publicDir)) await fs.cp(publicDir, dir!, { recursive: true });
      }
    },

    buildStart() {
      overlayDirs.forEach((overlayDir) => checkOverlay(overlayDir));
    },
  };
}

// The last overlay that has the file wins
function findInOverlays(overlayDirs: string[], section: string, relativePath: string) {
  const files = overlayDirs.map((directory) => path.join(directory, section, relativePath));
  return files.findLast((file, index) => (
    file.startsWith(path.join(overlayDirs[index], section) + path.sep) && existsSync(file) && statSync(file).isFile()
  ));
}

// A file that replaces nothing is a misspelt path
function checkOverlay(overlayDir: string) {
  [[PACK_APP_DIR, APP_ASSETS_DIR], [PACK_PUBLIC_DIR, PUBLIC_DIR]].forEach(([section, targetDir]) => {
    const directory = path.join(overlayDir, section);
    if (!existsSync(directory)) return;
    const extra = readdirSync(directory, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
      .map((entry) => path.relative(directory, path.join(entry.parentPath, entry.name)))
      .filter((file) => !existsSync(path.join(targetDir, file)));
    if (extra.length) throw new Error(`Asset pack \`${overlayDir}\` replaces unknown files: ${extra.join(', ')}`);
  });
}

// Text names an emoji without its variation selectors unless it is a joined sequence; the picker names it in full
function getRequestedNames(code: string) {
  const shortName = code.split('-').includes(ZERO_WIDTH_JOINER) ? code : removeVariationSelectors(code);
  return [...new Set([code, shortName])];
}

function removeVariationSelectors(code: string) {
  return code.split('-').filter((point) => point !== VARIATION_SELECTOR).join('-');
}
