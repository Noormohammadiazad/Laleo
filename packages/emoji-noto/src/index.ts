// SPDX-License-Identifier: GPL-3.0-only

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

type IconSet = {
  icons: Record<string, { body: string }>;
  aliases?: Record<string, { parent: string }>;
  width: number;
  height: number;
};

const require = createRequire(import.meta.url);
const OWN_IMAGES_DIR = path.join(import.meta.dirname, '..', 'images');
const DATASOURCE_DIR = path.dirname(require.resolve('emoji-datasource-google/package.json'));
const SMALL_IMAGES_DIR = path.join(DATASOURCE_DIR, 'img', 'google', '64');
const VARIATION_SELECTOR = 'fe0f';

let iconBodies: Map<string, string> | undefined;

// Every emoji of the pack as hyphenated lowercase code points, variation selectors included
export const CODES = require('../codes.json') as string[];

// An image of one of `CODES`: `small` is a 64 px PNG for text and pickers, `big` an SVG for emoji that stand on their
// own. The images come from two packages of Noto Color Emoji; what those lack (large flags and the newest emoji) is
// rendered from the Noto Color Emoji font and lies in `images/`.
export function readImage(size: 'small' | 'big', code: string) {
  return size === 'small' ? readSmallImage(code) : readBigImage(code);
}

function readSmallImage(code: string) {
  const file = `${code}.png`;
  return readFile(path.join(SMALL_IMAGES_DIR, file)) || readFile(path.join(OWN_IMAGES_DIR, 'small', file));
}

function readBigImage(code: string) {
  iconBodies ||= loadIconBodies();
  const body = iconBodies.get(removeVariationSelectors(code));
  if (!body) return readFile(path.join(OWN_IMAGES_DIR, 'big', `${code}.svg`));

  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${body}</svg>`);
}

function loadIconBodies() {
  const { icons, aliases } = require('@iconify-json/noto/icons.json') as IconSet;
  const names = require('@iconify-json/noto/chars.json') as Record<string, string>;
  return new Map(Object.entries(names).flatMap(([code, name]) => {
    const icon = icons[name] || icons[aliases?.[name]?.parent || ''];
    return icon ? [[normalizeCode(code), icon.body] as const] : [];
  }));
}

function normalizeCode(code: string) {
  return removeVariationSelectors(code).split('-').map((point) => point.padStart(4, '0')).join('-');
}

function removeVariationSelectors(code: string) {
  return code.split('-').filter((point) => point !== VARIATION_SELECTOR).join('-');
}

function readFile(file: string) {
  try {
    return readFileSync(file);
  } catch {
    return undefined;
  }
}
