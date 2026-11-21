// SPDX-License-Identifier: GPL-3.0-only

import type { Browser } from '@playwright/test';
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

import { BRAND } from '../packages/engine/brand/brand.config';
import { AppDriver, prepareContext } from '../tests/e2e/support/app';
import { clickMenuItem } from '../tests/e2e/support/menu';
import { DESKTOP, PHONE } from '../tests/layouts';
import { SITE_PATH, SITE_PORT } from '../tests/site/address';

type Scene = {
  name: string;
  layout: typeof DESKTOP | typeof PHONE;
  colorScheme: 'light' | 'dark';
  arrange: (app: AppDriver) => Promise<void>;
  isForHeroOnly?: true;
};

const OUT_DIR = path.join('docs', 'showcase');
const SITE_URL = `http://localhost:${SITE_PORT}${SITE_PATH}`;
const PIXEL_RATIO = 2;
const WEBP_QUALITY = 82;
// In CSS pixels
const PHONE_CORNER = 28;
const WINDOW_CORNER = 12;
const HERO_SIZE = { width: 1280, height: 720 };
const READY_TIMEOUT = 20_000;
const SERVER_POLL_MS = 100;
// It falls in December and would date the pictures
const SNOW_SELECTOR = '#MiddleColumn canvas[aria-hidden][data-stricterdom-ignore]';

const SCENES: Scene[] = [{
  name: 'desktop-group',
  layout: DESKTOP,
  colorScheme: 'light',
  arrange: (app) => app.openChat('Design Guild'),
  isForHeroOnly: true,
}, {
  name: 'desktop-persian',
  layout: DESKTOP,
  colorScheme: 'dark',
  arrange: async (app) => {
    await app.setLanguage('fa');
    await app.closeSettings();
    await app.openChat('لیلا احمدی');
  },
}, {
  name: 'phone-chats',
  layout: PHONE,
  colorScheme: 'light',
  arrange: () => Promise.resolve(),
}, {
  name: 'phone-arabic',
  layout: PHONE,
  colorScheme: 'dark',
  arrange: (app) => app.openChat('عمر حداد'),
}, {
  name: 'phone-wallet',
  layout: PHONE,
  colorScheme: 'light',
  arrange: async (app) => {
    await app.openMainMenu();
    await clickMenuItem(app.page.getByRole('menuitem', { name: app.getText('WalletMenuItem') }));
    await app.page.locator('dialog[open]').getByRole('button', { name: app.getText('WalletSend'), exact: true })
      .first().waitFor();
  },
}, {
  name: 'phone-story',
  layout: PHONE,
  colorScheme: 'dark',
  arrange: async (app) => {
    await app.page.getByRole('button', { name: 'Open Story List' }).click();
    // The ribbon expands first
    await app.settle();
    await app.page.getByRole('button', { name: /^لیلا احمدی/ }).first().click();
    await app.page.locator('#StoryViewer').waitFor();
  },
}];

// Draws the pictures of the README from the demo in `dist`, so that they show what a visitor sees
async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const server = spawn(process.execPath, ['--import', 'tsx', path.join('tests', 'site', 'server.ts')], {
    stdio: 'inherit',
  });
  try {
    await waitForServer();
    const browser = await chromium.launch();
    const pictures: Record<string, Buffer> = {};
    for (const scene of SCENES) {
      const picture = await drawScene(browser, scene);
      pictures[scene.name] = picture;
      if (!scene.isForHeroOnly) savePicture(scene.name, picture);
    }
    savePicture('hero', await drawHero(browser, pictures['desktop-group'], pictures['phone-arabic']));
    await browser.close();
  } finally {
    server.kill();
  }
}

async function drawScene(browser: Browser, {
  layout, colorScheme, arrange,
}: Scene) {
  const isPhone = layout === PHONE;
  const context = await browser.newContext({
    ...layout, colorScheme, baseURL: SITE_URL, deviceScaleFactor: PIXEL_RATIO, locale: 'en-US',
  });
  await prepareContext(context, true, isPhone ? PHONE.navigatorPlatform : undefined);
  const app = new AppDriver(await context.newPage(), isPhone);
  await app.page.goto('./');
  await app.chatListItems().first().waitFor({ timeout: READY_TIMEOUT });
  await app.settle();
  await arrange(app);
  await app.settle({ shouldIgnoreSpinners: true });
  await app.page.addStyleTag({ content: `${SNOW_SELECTOR} { display: none; }` });
  // The pointer leaves no highlight behind
  await app.page.mouse.move(0, 0);

  const image = await app.page.screenshot({ caret: 'hide' });
  await context.close();
  return sharp(image)
    .composite(buildFrame(layout.viewport, isPhone ? PHONE_CORNER : WINDOW_CORNER))
    .webp({ quality: WEBP_QUALITY })
    .toBuffer();
}

// Rounds the corners off and draws a hairline around them, which keeps a white screen apart from a white page
function buildFrame({ width, height }: { width: number; height: number }, corner: number) {
  const buildSvg = (attributes: string) => Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width * PIXEL_RATIO}" height="${height * PIXEL_RATIO}" `
    + `viewBox="0 0 ${width} ${height}"><rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" `
    + `rx="${corner}" ${attributes}/></svg>`,
  );
  return [
    { input: buildSvg('fill="none" stroke="#808080" stroke-opacity="0.4"') },
    { input: buildSvg('fill="#fff" stroke="#fff"'), blend: 'dest-in' as const },
  ];
}

// A desktop and a phone on the colors of the brand
async function drawHero(browser: Browser, desktop: Buffer, phone: Buffer) {
  const context = await browser.newContext({ viewport: HERO_SIZE, deviceScaleFactor: PIXEL_RATIO });
  const page = await context.newPage();
  const [light, dark] = BRAND.colors.primary;
  await page.setContent(`
    <style>
      body { margin: 0; }
      main {
        position: relative; overflow: hidden; width: ${HERO_SIZE.width}px; height: ${HERO_SIZE.height}px;
        border-radius: 24px; background:
          radial-gradient(60% 90% at 12% 0%, #ffffff66, transparent),
          radial-gradient(70% 90% at 100% 100%, ${dark}, transparent),
          linear-gradient(120deg, ${light}, ${dark});
      }
      img { position: absolute; filter: drop-shadow(0 24px 40px #0b1b3a73); }
      .desktop { width: 940px; left: 60px; top: 66px; }
      .phone { width: 272px; right: 60px; top: 92px; }
    </style>
    <main>
      <img class="desktop" src="${buildDataUrl(desktop)}">
      <img class="phone" src="${buildDataUrl(phone)}">
    </main>
  `);
  await page.waitForFunction(() => Array.from(document.images).every(({ complete }) => complete));

  const image = await page.screenshot({ omitBackground: true });
  await context.close();
  return sharp(image).webp({ quality: WEBP_QUALITY }).toBuffer();
}

function buildDataUrl(picture: Buffer) {
  return `data:image/webp;base64,${picture.toString('base64')}`;
}

function savePicture(name: string, picture: Buffer) {
  writeFileSync(path.join(OUT_DIR, `${name}.webp`), picture);
}

async function waitForServer() {
  const deadline = Date.now() + READY_TIMEOUT;
  while (Date.now() < deadline) {
    const isReady = await fetch(SITE_URL).then(({ ok }) => ok, () => false);
    if (isReady) return;
    await new Promise((resolve) => {
      setTimeout(resolve, SERVER_POLL_MS);
    });
  }
  throw new Error(`No answer from ${SITE_URL}`);
}

void main();
