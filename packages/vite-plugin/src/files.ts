// SPDX-License-Identifier: GPL-3.0-only

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

// What `laleo` says about its own files, in `asset-manifest.json`
export type EngineManifest = {
  version: string;
  // The files the engine starts with, for `<link>` tags in the page
  styles: string[];
  preloads: string[];
  // Where a file of the engine's sources, such as `tgs/Congratulations.tgs`, is in the package
  assets: Record<string, string>;
};

const PACK_APP_DIR = 'assets';
const PACK_PUBLIC_DIR = 'public';
const EMOJI_DIR = 'emoji';
// The page of the static build, instead of which the host has its own
const STANDALONE_FILES = new Set(['index.html', 'standalone.js', 'site.webmanifest', 'site_apple.webmanifest']);

export type EngineFiles = ReturnType<typeof readEngineFiles>;

// The files the site serves for the engine, by path: those of `laleo`, the emoji, and what the asset packs replace
export function readEngineFiles(root: string, assetPacks: readonly string[]) {
  const resolveFrom = createRequire(path.join(root, 'package.json'));
  const engineDir = path.join(path.dirname(resolveFrom.resolve('laleo/package.json')), 'dist');
  const emojiDir = path.join(
    path.dirname(createRequire(import.meta.url).resolve('@laleo/emoji-noto/package.json')), EMOJI_DIR,
  );
  const manifest = JSON.parse(readFileSync(path.join(engineDir, 'asset-manifest.json'), 'utf8')) as EngineManifest;

  const files = new Map<string, string>();
  listFiles(engineDir).forEach((file) => {
    if (!file.endsWith('.d.ts') && !STANDALONE_FILES.has(file)) files.set(file, path.join(engineDir, file));
  });
  listFiles(emojiDir).forEach((file) => files.set(`${EMOJI_DIR}/${file}`, path.join(emojiDir, file)));
  assetPacks.map((pack) => path.resolve(root, pack)).forEach((pack) => applyAssetPack(files, manifest, pack));

  return { engineDir, manifest, files };
}

// A pack's `public/` replaces files by name, and its `assets/` those the engine's sources have under `src/assets/`
function applyAssetPack(files: Map<string, string>, manifest: EngineManifest, pack: string) {
  if (!existsSync(pack)) throw new Error(`There is no asset pack at \`${pack}\``);

  const targets = [
    ...listFiles(path.join(pack, PACK_PUBLIC_DIR)).map((file) => ({ section: PACK_PUBLIC_DIR, file, target: file })),
    ...listFiles(path.join(pack, PACK_APP_DIR)).map((file) => ({
      section: PACK_APP_DIR, file, target: manifest.assets[file],
    })),
  ];
  const unknown = targets.filter(({ target }) => !target || !files.has(target));
  if (unknown.length) {
    throw new Error(`Asset pack \`${pack}\` replaces unknown files: `
      + unknown.map(({ section, file }) => `${section}/${file}`).join(', '));
  }

  targets.forEach(({ section, file, target }) => files.set(target, path.join(pack, section, file)));
}

function listFiles(directory: string) {
  if (!existsSync(directory) || !statSync(directory).isDirectory()) return [];
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => path.relative(directory, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));
}
