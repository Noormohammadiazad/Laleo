// SPDX-License-Identifier: GPL-3.0-only

import { promises as fs } from 'node:fs';
import path from 'node:path';

import { BRAND } from '../packages/engine/brand/brand.config.ts';

export type StampedFile = { file: string; content: string };

export const ENGINE_DIR = path.join('packages', 'engine');
const EMBLEM_BOX = 100;
const RE_EMBLEM_PATH = / d="([^"]+)"/;
const DESKTOP_DIR = path.join('apps', 'desktop');
const LIGHTEN = 0.16;
const DARKEN = 0.12;
const FULL_CHANNEL = 255;
const TILE = '<rect x="4" y="4" width="92" height="92" rx="22.5"/>';
const GRID_STEP = 5;
const UNREAD_COLOR = '#FF3B30';

const [PRIMARY_LIGHT, PRIMARY_DARK] = BRAND.colors.primary;
const [ACTIVE_LIGHT, ACTIVE_DARK] = BRAND.colors.activeChat;

// Every text file that repeats something of `brand/brand.config.ts` or `brand/logo.svg`, as it should read
export async function buildStampedFiles(): Promise<StampedFile[]> {
  const icons = await buildIconSources();

  const stamped = await Promise.all([
    stampJson(path.join(ENGINE_DIR, 'package.json'), (json) => ({ ...json, name: BRAND.slug })),
    stampJson(path.join(DESKTOP_DIR, 'tauri.conf.json'), (json) => ({
      ...json,
      plugins: { ...json.plugins, 'deep-link': { desktop: { schemes: [BRAND.linkScheme] } } },
      bundle: { ...json.bundle, copyright: BRAND.desktop.copyright },
      identifier: BRAND.desktop.identifier,
      productName: BRAND.name,
    })),
    stamp(path.join(DESKTOP_DIR, 'Cargo.toml'), (content) => content
      .replace(/^name = ".*-desktop"$/m, `name = "${BRAND.slug}-desktop"`)
      .replace(/^description = ".*"$/m, `description = "${BRAND.name}"`)
      .replace(/^repository = ".*"$/m, `repository = "${BRAND.repositoryUrl}"`)),
    stamp(path.join(DESKTOP_DIR, 'Cargo.lock'), (content) => content
      .replace(/^name = ".*-desktop"$/m, `name = "${BRAND.slug}-desktop"`)),
    stamp(path.join(ENGINE_DIR, 'src', 'styles', 'themes.json'), (content) => [
      ['--color-primary', PRIMARY_LIGHT, PRIMARY_DARK],
      ['--color-primary-tint', `${PRIMARY_LIGHT}1a`.toLowerCase(), `${PRIMARY_DARK}1a`.toLowerCase()],
      ['--color-links', PRIMARY_LIGHT, PRIMARY_DARK],
      ['--color-chat-active', ACTIVE_LIGHT, ACTIVE_DARK],
    ].reduce((result, [name, light, dark]) => (
      result.replace(new RegExp(`("${name}": )\\[[^\\]]*\\]`), `$1["${light}", "${dark}"]`)
    ), content)),
    stamp(path.join(ENGINE_DIR, 'src', 'styles', '_variables.scss'), (content) => [
      ['color-primary', PRIMARY_LIGHT], ['color-links', PRIMARY_LIGHT], ['color-chat-active', ACTIVE_LIGHT],
    ].reduce((result, [name, color]) => (
      result.replace(new RegExp(`(\\$${name}: )#[\\da-f]+;`, 'i'), `$1${color.toLowerCase()};`)
    ), content)),
  ]);

  return [
    ...stamped,
    { file: path.join(ENGINE_DIR, 'src', 'assets', 'app-logo.svg'), content: icons.circle },
    { file: path.join(ENGINE_DIR, 'src', 'assets', 'app-logo-filled.svg'), content: icons.square },
    { file: path.join(ENGINE_DIR, 'public', 'favicon.svg'), content: icons.circle },
    { file: path.join(ENGINE_DIR, 'public', 'favicon-unread.svg'), content: icons.unread },
    { file: path.join(ENGINE_DIR, 'public', 'icon-maskable-dev.svg'), content: icons.draft },
  ];
}

export async function buildIconSources() {
  const emblem = await readEmblem();

  return {
    circle: buildIcon(`<circle cx="50" cy="50" r="50" fill="url(#a)"/>${placeEmblem(emblem, 0.62)}`),
    // Full bleed, for places that cut their own shape
    square: buildIcon(`<path fill="url(#a)" d="M0 0H100V100H0Z"/>${placeEmblem(emblem, 0.56)}`),
    tile: buildIcon(`<g fill="url(#a)">${TILE}</g>${placeEmblem(emblem, 0.6)}`),
    unread: buildIcon(`<circle cx="50" cy="50" r="50" fill="url(#a)"/>${placeEmblem(emblem, 0.62)}`
      + `<circle cx="80" cy="20" r="19" fill="${UNREAD_COLOR}"/>`),
    draft: buildDraftIcon(emblem),
    draftCircle: buildDraftIcon(emblem, '<circle cx="50" cy="50" r="50"/>'),
    draftTile: buildDraftIcon(emblem, TILE),
    // macOS takes the shape and colors it by itself
    tray: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="6 6 88 88"><path d="${emblem}"/></svg>\n`,
  };
}

export async function readEmblem() {
  const match = RE_EMBLEM_PATH.exec(await fs.readFile(path.join(ENGINE_DIR, 'brand', 'logo.svg'), 'utf8'));
  if (!match) throw new Error('`brand/logo.svg` holds one path with the emblem in a box of 100 by 100');
  return match[1];
}

// The icon of development builds: the emblem as a drawing on squared paper
function buildDraftIcon(emblem: string, clip?: string) {
  const lineCount = EMBLEM_BOX / GRID_STEP - 1;
  const grid = Array.from({ length: lineCount }, (_, index) => (index + 1) * GRID_STEP)
    .map((at) => `M${at} 0V${EMBLEM_BOX}M0 ${at}H${EMBLEM_BOX}`).join('');
  const content = '<path fill="url(#a)" d="M0 0H100V100H0Z"/>'
    + `<path stroke="#fff" stroke-opacity=".22" stroke-width=".35" d="${grid}"/>`
    + '<g transform="translate(50 50) scale(.56) translate(-50 -50)" stroke="#fff">'
    + `<path d="${emblem}" fill="#fff" fill-opacity=".18" stroke-width="2.4"/>`
    + '<path d="M5 13H95M5 88H95M13 5V95M87 5V95" stroke-opacity=".6" stroke-dasharray="3 2.4"/></g>';
  return buildIcon(clip ? `<clipPath id="b">${clip}</clipPath><g clip-path="url(#b)">${content}</g>` : content);
}

function buildIcon(content: string) {
  const top = mix(PRIMARY_LIGHT, FULL_CHANNEL, LIGHTEN);
  const bottom = mix(PRIMARY_LIGHT, 0, DARKEN);
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="a" x2="0" y2="1">'
    + `<stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>${content}</svg>\n`;
}

function placeEmblem(emblem: string, scale: number) {
  return `<path fill="#fff" transform="translate(50 50) scale(${scale}) translate(-50 -50)" d="${emblem}"/>`;
}

function mix(color: string, towards: number, share: number) {
  const channels = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
  return `#${channels.map((channel) => (
    Math.round(channel + (towards - channel) * share).toString(16).padStart(2, '0'))).join('')}`;
}

async function stamp(file: string, update: (content: string) => string): Promise<StampedFile> {
  return { file, content: update(await fs.readFile(file, 'utf8')) };
}

function stampJson(file: string, update: (json: any) => object) {
  return stamp(file, (content) => `${JSON.stringify(update(JSON.parse(content)), undefined, 2)}\n`);
}
