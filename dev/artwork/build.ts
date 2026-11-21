// SPDX-License-Identifier: GPL-3.0-only

import { gzipSync } from 'fflate';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

import type { Animation } from './lottie.ts';

import { ANIMATIONS, SLEEPING_OWL } from './animations.ts';
import { buildDigitsFont } from './digits.ts';
import { buildGemModel } from './gem.ts';
import { toLottie, toSvg } from './lottie.ts';
import {
  AI_PROVIDER, APP_ICON_GEM, buildDeviceFrame, buildInactivePicture, buildPictures,
} from './pictures.ts';
import { buildFlecks, buildStarModel } from './star.ts';
import { buildStarPreviews } from './starPreviews.ts';
import { buildWallpaper } from './wallpaper.ts';

const ASSETS_DIR = path.join('packages', 'engine', 'src', 'assets');
const PUBLIC_DIR = path.join('packages', 'engine', 'public');
const GZIP_LEVEL = 9;
const AVIF_OPTIONS = { quality: 70, effort: 9, chromaSubsampling: '4:4:4' };
const PREVIEW_SIZE = 320;
const UNSUPPORTED_SIZE = 208;
const REACTION_STAR_SIZE = 60;
const STAR_FILE = 'icons/star/GoldStar.svg';
const STAR_DIR = path.join('models', 'star3d');
// Still pictures shown until an animation has loaded: file, animation and frame
const PREVIEWS: [string, string, number][] = [
  ['tgs-previews/DuckNothingFound.svg', 'DuckNothingFound', 0],
  ['tgs-previews/Search.svg', 'Search', 0],
  ['tgs-previews/Play.svg', 'general/PlayPause', 0],
  ['tgs-previews/Pause.svg', 'general/PlayPause', 41],
  ['tgs-previews/message/Writing.svg', 'message/Writing', 0],
  ['tgs-previews/settings/Passkeys.svg', 'settings/Passkeys', 0],
  ['tgs-previews/wallet/BlueDiamond.svg', 'wallet/BlueDiamond', 0],
  ['tgs-previews/wallet/Gram.svg', 'wallet/Gram', 0],
  ['broken-gift.svg', 'BrokenGift', 0],
  ['monkey.svg', 'monkeys/TwoFactorSetupMonkeyIdle', 0],
];

// Draws the default animations and their previews from the code in this directory
async function main() {
  const pictures = buildPictures();
  const flecks = buildFlecks();
  const drawFrame = (name: string) => toSvg(ANIMATIONS[name], 0);
  await Promise.all([
    ...Object.entries(pictures).map(([file, content]) => writeAsset(file, content)),
    writeAsset('pattern.svg', buildWallpaper()),
    writeAsset('fonts/Numbers-Rounded.woff2', buildDigitsFont()),
    writeAsset('aiProvider.avif', await sharp(Buffer.from(AI_PROVIDER)).avif(AVIF_OPTIONS).toBuffer()),
    writeAsset('app-inactive.avif', await sharp(Buffer.from(
      buildInactivePicture(toSvg(SLEEPING_OWL, 0)),
    )).avif(AVIF_OPTIONS).toBuffer()),
    writeAsset('icons/gram/gram.avif', await sharp(Buffer.from(APP_ICON_GEM)).avif(AVIF_OPTIONS).toBuffer()),
    writeAsset('icons/star/star.webp', await sharp(Buffer.from(pictures[STAR_FILE]), { density: 144 })
      .resize(REACTION_STAR_SIZE, REACTION_STAR_SIZE, { fit: 'contain', background: '#0000' }).webp().toBuffer()),
    ...['HandStop', 'Lock'].map(async (name) => writeAsset(
      `tgs-previews/settings/${name}.avif`,
      await sharp(Buffer.from(drawFrame(`settings/${name}`))).resize(PREVIEW_SIZE).avif(AVIF_OPTIONS).toBuffer(),
    )),
    fs.writeFile(
      path.join(PUBLIC_DIR, 'unsupported.png'),
      await sharp(Buffer.from(drawFrame('DuckNothingFound'))).resize(UNSUPPORTED_SIZE).png().toBuffer(),
    ),
    ...Object.entries(ANIMATIONS).map(([name, animation]) => (
      writeAsset(path.join('tgs', `${name}.tgs`), pack(animation))
    )),
    writeAsset(path.join('models', 'diamond', 'model.bin'), buildGemModel()),
    writeAsset(path.join(STAR_DIR, 'star.bin'), buildStarModel()),
    writeAsset(path.join(STAR_DIR, 'flecks.png'), await sharp(flecks.pixels, {
      raw: { width: flecks.size, height: flecks.size, channels: 3 },
    }).png({ palette: true }).toBuffer()),
    ...(['Top', 'Bottom'] as const).map(async (part) => writeAsset(
      `premium/DeviceFrame${part}.webp`,
      await sharp(Buffer.from(buildDeviceFrame(part === 'Bottom'))).webp({ lossless: true }).toBuffer(),
    )),
    ...PREVIEWS.map(([file, name, frame]) => writeAsset(file, toSvg(ANIMATIONS[name], frame))),
  ]);
  // Drawn from the files above
  await Promise.all((await buildStarPreviews()).map(({ name, content }) => (
    writeAsset(path.join(STAR_DIR, `${name}.webp`), content)
  )));
  process.stdout.write(`${Object.keys(ANIMATIONS).length} animations, ${Object.keys(pictures).length} pictures\n`);
}

function pack(animation: Animation) {
  const json = JSON.stringify({ tgs: 1, ...toLottie(animation) });
  return Buffer.from(gzipSync(Buffer.from(json), { level: GZIP_LEVEL, mtime: 0 }));
}

async function writeAsset(file: string, content: Buffer | string) {
  const target = path.join(ASSETS_DIR, file);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, content);
}

await main();
