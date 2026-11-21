// SPDX-License-Identifier: GPL-3.0-only

import { defineConfig } from '@playwright/test';

import type { LayoutOptions } from '../e2e/support/app';

import { DESKTOP, PHONE } from '../layouts';
import { SITE_PATH, SITE_PORT } from './address';

const SITE_URL = `http://localhost:${SITE_PORT}${SITE_PATH}`;
const IS_CI = Boolean(process.env.CI);

// Run by `npm run test:site` on the production build in `dist`, the one that is deployed
export default defineConfig<LayoutOptions>({
  testDir: '.',
  outputDir: '../../test-results/site',
  forbidOnly: IS_CI,
  fullyParallel: true,
  workers: 2,
  reporter: [['list']],
  expect: { timeout: 10_000 },
  use: {
    baseURL: SITE_URL, locale: 'en-US', timezoneId: 'UTC', actionTimeout: 10_000, trace: 'retain-on-failure',
  },
  projects: [{ name: 'desktop', use: DESKTOP }, { name: 'phone', use: PHONE }],
  webServer: {
    command: 'npx tsx tests/site/server.ts',
    cwd: '../..',
    url: SITE_URL,
    reuseExistingServer: false,
  },
});
