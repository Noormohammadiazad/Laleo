// SPDX-License-Identifier: GPL-3.0-only

import { chromium } from '@playwright/test';
import path from 'node:path';
import sharp from 'sharp';
import { createServer } from 'vite';

const ENGINE_DIR = path.join('packages', 'engine');
const PREVIEW_SIZE = 408;
const WEBP_OPTIONS = { quality: 90, effort: 6 };
const PREVIEWS = [
  { name: 'gold', color: 'gold', isDark: false },
  { name: 'purpleLight', color: 'purple', isDark: false },
  { name: 'purpleDark', color: 'purple', isDark: true },
];

// Draws the star at rest with the app's own renderer, so that the still picture and the moving star line up
export async function buildStarPreviews() {
  const server = await createServer({
    root: ENGINE_DIR, configFile: false, logLevel: 'error', server: { host: 'localhost', port: 0 },
  });
  await server.listen();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route('**/blank', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await page.goto(`${server.resolvedUrls!.local[0]}blank`);
    const pictures = await page.evaluate(drawPreviews, { size: PREVIEW_SIZE, previews: PREVIEWS });
    return await Promise.all(pictures.map(async ({ name, url }) => ({
      name, content: await sharp(Buffer.from(url.split(',')[1], 'base64')).webp(WEBP_OPTIONS).toBuffer(),
    })));
  } finally {
    await browser.close();
    await server.close();
  }
}

async function drawPreviews({ size, previews }: { size: number; previews: typeof PREVIEWS }) {
  // No named functions in here: `tsx` wraps them in a helper that the page does not have
  const [{ createStarRenderer }, { loadStarAssets }] = await Promise.all(
    ['renderer.ts', 'assets.ts'].map((file) => import(`/src/lib/star3d/${file}`)),
  );
  const assets = await loadStarAssets();

  return previews.map(({ name, color, isDark }) => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: true })!;
    const { getIsReady, draw } = createStarRenderer(gl, assets, color);
    gl.finish();
    if (!getIsReady()) throw new Error('The shaders of the star do not link');
    draw({ turn: 0, tilt: 0, lift: 0 }, 0, -1, isDark);
    return { name, url: canvas.toDataURL('image/png') };
  });
}
