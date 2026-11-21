// SPDX-License-Identifier: GPL-3.0-only

import type { Browser, Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { ChildProcess } from 'node:child_process';
import { spawn } from 'node:child_process';
import path from 'node:path';

import { clickMenuItem } from '../e2e/support/menu';

// Without the stand-in that is there until the editor has loaded
const COMPOSER = '#editable-message-text:not([aria-disabled="true"])';
const VANILLA_DIR = path.join(process.env.LALEO_HOSTS_DIR!, 'vanilla');
const VANILLA_URL = 'http://localhost:4181/';
const EMBED_URL = 'http://localhost:4182/';
const SERVER_PORT = new URL(process.env.LALEO_SERVER_URL!).port;
const VIDEO_PATH = path.join(import.meta.dirname, '../../packages/adapter-memory/src/assets/clip.mp4');
const PARTIAL_CONTENT = 206;
const PICTURE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64',
);

let server: ChildProcess;
let serverOutput = '';

// The command that `@laleo/adapter-websocket` installs
async function startServer() {
  serverOutput = '';
  server = spawn(path.join(VANILLA_DIR, 'node_modules', '.bin', 'laleo-server'), ['--port', SERVER_PORT]);
  server.stdout!.on('data', (chunk: Buffer) => {
    serverOutput += chunk.toString();
  });
  await expect.poll(() => serverOutput).toContain('The server is at');
}

test.beforeAll(startServer);

test.afterAll(() => {
  server.kill();
});

async function openApp(browser: Browser, phone: string, firstName: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));

  await page.goto(VANILLA_URL);
  await page.locator('#sign-in-phone-number').fill(`+${phone}`);
  await page.locator('#auth-phone-number-form button[type="submit"]').click();
  await page.locator('#auth-code-form').waitFor();
  const readCode = () => serverOutput.match(new RegExp(`\\+${phone}: (\\d+)`))?.[1];
  await expect.poll(readCode).toBeTruthy();
  await page.locator('#sign-in-code').fill(readCode()!);
  await page.locator('#registration-first-name').fill(firstName);
  await page.locator('#auth-registration-form button[type="submit"]').click();
  await expect(page.locator('#Main')).toBeVisible();
  return { page, problems, context };
}

async function openLobby(page: Page) {
  await page.locator('.chat-list .ListItem', { hasText: 'Lobby' }).click();
  await expect(page.locator(COMPOSER)).toBeVisible();
}

test('a host built from the packed packages runs the messenger over the network', async ({ browser }) => {
  const [ana, ben] = [await openApp(browser, '15550121', 'Ana'), await openApp(browser, '15550122', 'Ben')];
  await expect(ana.page).toHaveTitle(/Harbor/);

  await test.step('messages reach the other person', async () => {
    await Promise.all([openLobby(ana.page), openLobby(ben.page)]);
    await ana.page.locator(COMPOSER).fill('Tea at four?');
    await ana.page.locator(COMPOSER).press('Enter');
    await expect(ben.page.locator('.Message', { hasText: 'Tea at four?' })).toBeVisible();
  });

  await test.step('a photo is uploaded and shown', async () => {
    await ben.page.locator('#attach-menu-button').click();
    const [chooser] = await Promise.all([
      ben.page.waitForEvent('filechooser'),
      clickMenuItem(ben.page.getByRole('menuitem', { name: 'Photo or Video' })),
    ]);
    await chooser.setFiles({ name: 'dot.png', mimeType: 'image/png', buffer: PICTURE });
    await ben.page.getByRole('dialog').getByRole('button', { name: 'Send', exact: true }).click();
    await expect(ana.page.locator('.Message img.full-media')).toBeVisible();
    // A photo without a caption has nothing else to show
    await expect(ana.page.locator('.Message .content-unsupported')).toHaveCount(0);
  });

  await test.step('a video plays from byte ranges', async () => {
    const ranges: string[] = [];
    ana.context.on('response', (response) => {
      const { 'content-type': type, 'content-range': range } = response.headers();
      if (response.status() === PARTIAL_CONTENT && type.startsWith('video/')) ranges.push(range);
    });
    await ben.page.locator('#attach-menu-button').click();
    const [chooser] = await Promise.all([
      ben.page.waitForEvent('filechooser'),
      clickMenuItem(ben.page.getByRole('menuitem', { name: 'Photo or Video' })),
    ]);
    await chooser.setFiles(VIDEO_PATH);
    await ben.page.getByRole('dialog').getByRole('button', { name: 'Send', exact: true }).click();
    // A click on a video that still loads would cancel the download
    const clip = ana.page.locator('.Message .media-inner video');
    await expect.poll(() => clip.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0);
    await clip.click();
    const video = ana.page.locator('#MediaViewer video');
    await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0);
    expect(ranges.length).toBeGreaterThan(0);
    await ana.page.keyboard.press('Escape');
    await expect(ana.page.locator('#MediaViewer video')).toHaveCount(0);
  });

  await test.step('the brand of the host is in force', async () => {
    const color = await ana.page.evaluate(() => (
      getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim().toLowerCase()
    ));
    expect(color).toBe('#0f766e');
  });

  await test.step('the service worker keeps the engine and the host', async () => {
    await expect.poll(() => ana.page.evaluate(async () => {
      const names = await caches.keys();
      const requests = await Promise.all(names.map(async (name) => (await caches.open(name)).keys()));
      const paths = requests.flat().map(({ url }) => new URL(url).pathname);
      return [Boolean(navigator.serviceWorker.controller), paths.some((item) => item.startsWith('/laleo/assets/'))];
    })).toEqual([true, true]);
  });

  await test.step('a session survives a reload and a lost connection', async () => {
    await ana.context.setOffline(true);
    await ben.page.locator(COMPOSER).fill('Four it is');
    await ben.page.locator(COMPOSER).press('Enter');
    await expect(ben.page.locator('.Message', { hasText: 'Four it is' })).toBeVisible();
    await ana.context.setOffline(false);
    await expect(ana.page.locator('.Message', { hasText: 'Four it is' })).toBeVisible({ timeout: 40_000 });

    await ana.page.reload();
    await expect(ana.page.locator('.Message', { hasText: 'Four it is' })).toBeVisible();
  });

  const isExpected = (text: string) => /ERR_INTERNET_DISCONNECTED|WebSocket connection/.test(text);
  expect([...ana.problems, ...ben.problems].filter((text) => !isExpected(text))).toEqual([]);
});

test('a site in any framework shows the messenger in a frame', async ({ page }) => {
  await page.goto(EMBED_URL);
  await expect(page).toHaveTitle('Fern & Co.');
  await page.getByRole('button', { name: 'Chat with us' }).click();
  const frame = page.frameLocator('#chat');
  await expect(frame.locator('#auth-qr-form').or(frame.locator('#auth-phone-number-form'))).toBeVisible();
});
