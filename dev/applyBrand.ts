// SPDX-License-Identifier: GPL-3.0-only

import { execFileSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

import { BRAND } from '../packages/engine/brand/brand.config.ts';
import { buildIconSources, buildStampedFiles, ENGINE_DIR } from './brandFiles.ts';

const PROTOCOL_PACKAGE = path.join('packages', 'protocol', 'package.json');
const DESKTOP_ICONS_DIR = path.join('apps', 'desktop', 'icons');
const FAVICON_SIZES = [16, 32, 48];
const APPLE_ICON_SIZE = 180;
const MANIFEST_SIZES = [192, 512];
const MASKABLE_SIZE = 512;
const TRAY_ICON_SIZE = 44;
const SVG_DENSITY = 72;
const SVG_SIZE = 100;
const MAX_DENSITY = 2400;
const ICO_HEADER_SIZE = 6;
const ICO_ENTRY_SIZE = 16;
const ICO_MAX_SIZE = 256;
const ICNS_HEADER_SIZE = 8;
const DESKTOP_SIZES: Record<string, number> = {
  '32x32.png': 32, '64x64.png': 64, '128x128.png': 128, '128x128@2x.png': 256, 'icon.png': 512,
};
const ICNS_TYPES: [string, number][] = [
  ['ic11', 32], ['ic12', 64], ['ic07', 128], ['ic13', 256], ['ic08', 256], ['ic14', 512], ['ic09', 512], ['ic10', 1024],
];

// Writes everything that `brand/brand.config.ts` and `brand/logo.svg` decide but that has to lie in a file of its own:
// package names, theme colors, the desktop template, icons and the strings bundled for the first screen
async function main() {
  await renamePackageScope();
  const stamped = await buildStampedFiles();
  await Promise.all(stamped.map(({ file, content }) => fs.writeFile(file, content)));
  await writeIcons();
  execFileSync('npm', ['run', 'lang:initial', '--silent'], { stdio: 'inherit' });
  process.stdout.write(`Applied the brand "${BRAND.name}"\n`);
}

async function renamePackageScope() {
  const { name } = JSON.parse(await fs.readFile(PROTOCOL_PACKAGE, 'utf8')) as { name: string };
  const [currentScope] = name.split('/');
  if (currentScope === BRAND.packageScope) return;

  const files = execFileSync('git', ['grep', '-lI', '--untracked', '-F', `${currentScope}/`], { encoding: 'utf8' });
  await Promise.all(files.trim().split('\n').map(async (file) => {
    const content = await fs.readFile(file, 'utf8');
    await fs.writeFile(file, content.replaceAll(`${currentScope}/`, `${BRAND.packageScope}/`));
  }));
  process.stdout.write('Renamed the package scope: run `npm install` to link the packages again\n');
}

async function writeIcons() {
  const icons = await buildIconSources();
  const writePublic = async (name: string, svg: string, size: number, isOpaque?: boolean) => (
    fs.writeFile(path.join(ENGINE_DIR, 'public', name), await render(svg, size, isOpaque))
  );

  await Promise.all([
    fs.writeFile(path.join(ENGINE_DIR, 'public', 'favicon.ico'), await buildIco(icons.circle, FAVICON_SIZES)),
    writePublic('apple-touch-icon.png', icons.square, APPLE_ICON_SIZE, true),
    writePublic('apple-touch-icon-dev.png', icons.draft, APPLE_ICON_SIZE, true),
    writePublic(`icon-maskable-${MASKABLE_SIZE}x${MASKABLE_SIZE}.png`, icons.square, MASKABLE_SIZE, true),
    writePublic(`icon-maskable-dev-${MASKABLE_SIZE}x${MASKABLE_SIZE}.png`, icons.draft, MASKABLE_SIZE, true),
    ...MANIFEST_SIZES.flatMap((size) => [
      writePublic(`icon-${size}x${size}.png`, icons.circle, size),
      writePublic(`icon-dev-${size}x${size}.png`, icons.draftCircle, size),
      writePublic(`icon-square-${size}x${size}.png`, icons.tile, size),
      writePublic(`icon-square-dev-${size}x${size}.png`, icons.draftTile, size),
    ]),
    writeDesktopIcons(DESKTOP_ICONS_DIR, icons.circle),
    writeDesktopIcons(path.join(DESKTOP_ICONS_DIR, 'macos'), icons.tile),
    fs.writeFile(path.join(DESKTOP_ICONS_DIR, 'tray-macos.png'), await render(icons.tray, TRAY_ICON_SIZE)),
  ]);
}

async function writeDesktopIcons(directory: string, svg: string) {
  await Promise.all([
    ...Object.entries(DESKTOP_SIZES).map(async ([name, size]) => (
      fs.writeFile(path.join(directory, name), await render(svg, size))
    )),
    fs.writeFile(path.join(directory, 'icon.ico'), await buildIco(svg, [16, 32, 48, 256])),
    fs.writeFile(path.join(directory, 'icon.icns'), await buildIcns(svg)),
  ]);
}

function render(svg: string, size: number, isOpaque?: boolean) {
  const density = Math.min(MAX_DENSITY, Math.ceil(SVG_DENSITY * (size / SVG_SIZE)));
  const image = sharp(Buffer.from(svg), { density }).resize(size, size);
  return (isOpaque ? image.removeAlpha() : image).png({ compressionLevel: 9 }).toBuffer();
}

// A directory of PNG files, which every browser and Windows since Vista reads
async function buildIco(svg: string, sizes: number[]) {
  const images = await Promise.all(sizes.map((size) => render(svg, size)));
  const header = Buffer.alloc(ICO_HEADER_SIZE + ICO_ENTRY_SIZE * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);

  let offset = header.length;
  images.forEach((image, index) => {
    const entry = ICO_HEADER_SIZE + ICO_ENTRY_SIZE * index;
    const size = sizes[index] === ICO_MAX_SIZE ? 0 : sizes[index];
    header.writeUInt8(size, entry);
    header.writeUInt8(size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(image.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += image.length;
  });
  return Buffer.concat([header, ...images]);
}

async function buildIcns(svg: string) {
  const entries = await Promise.all(ICNS_TYPES.map(async ([type, size]) => {
    const image = await render(svg, size);
    return Buffer.concat([buildIcnsHeader(type, image.length), image]);
  }));
  const body = Buffer.concat(entries);
  return Buffer.concat([buildIcnsHeader('icns', body.length), body]);
}

function buildIcnsHeader(type: string, length: number) {
  const header = Buffer.alloc(ICNS_HEADER_SIZE);
  header.write(type, 'ascii');
  header.writeUInt32BE(length + ICNS_HEADER_SIZE, 4);
  return header;
}

await main();
