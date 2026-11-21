// SPDX-License-Identifier: GPL-3.0-only

import { defineConfig } from '@playwright/test';

import type { LayoutOptions } from './tests/e2e/support/app';

import { DESKTOP, PHONE } from './tests/layouts';

const PREVIEW_PORT = 4173;
// Fonts render differently per system, so only the browser of Playwright's container image draws and compares goldens.
// `dev/testGoldens.ts` starts it; any other browser checks behavior and leaves the screenshots out.
const GOLDENS_ENDPOINT = process.env.LALEO_GOLDENS_ENDPOINT;
const IS_CI = Boolean(process.env.CI);

export default defineConfig<LayoutOptions>({
  testDir: 'tests/e2e',
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}-{projectName}{ext}',
  ignoreSnapshots: !GOLDENS_ENDPOINT,
  outputDir: 'test-results/e2e',
  fullyParallel: true,
  workers: IS_CI ? 2 : 4,
  retries: 0,
  forbidOnly: IS_CI,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'test-results/e2e-report' }]],
  expect: {
    timeout: 10_000,
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
      maxDiffPixels: 100,
    },
  },
  use: {
    baseURL: `http://localhost:${PREVIEW_PORT}`,
    connectOptions: GOLDENS_ENDPOINT ? { wsEndpoint: GOLDENS_ENDPOINT, exposeNetwork: '<loopback>' } : undefined,
    timezoneId: 'UTC',
    locale: 'en-US',
    serviceWorkers: 'allow',
    permissions: ['camera', 'microphone'],
    trace: 'retain-on-failure',
    launchOptions: {
      args: [
        // Synthetic camera and microphone streams for the call surfaces
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
      ],
    },
  },
  projects: [
    {
      name: 'desktop-light',
      testIgnore: /perf\.spec\.ts/,
      use: { ...DESKTOP, colorScheme: 'light' },
    },
    {
      name: 'desktop-dark',
      testIgnore: /perf\.spec\.ts/,
      use: { ...DESKTOP, colorScheme: 'dark' },
    },
    {
      name: 'mobile-light',
      testIgnore: /perf\.spec\.ts/,
      use: { ...PHONE, colorScheme: 'light' },
    },
    {
      name: 'mobile-dark',
      testIgnore: /perf\.spec\.ts/,
      use: { ...PHONE, colorScheme: 'dark' },
    },
    {
      name: 'perf',
      testMatch: /perf\.spec\.ts/,
      // A trace takes a snapshot of the whole page around every action, on the thread that the budgets measure
      use: { ...DESKTOP, colorScheme: 'light', trace: 'off' },
    },
  ],
  webServer: {
    command: 'npm run build:fixture && npm run preview:fixture',
    url: `http://localhost:${PREVIEW_PORT}`,
    reuseExistingServer: !IS_CI,
    timeout: 180_000,
  },
});
