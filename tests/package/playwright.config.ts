// SPDX-License-Identifier: GPL-3.0-only

import { defineConfig } from '@playwright/test';
import path from 'node:path';

// Run by `npm run test:package`, which installs the packed packages into the hosts that are served here
const HOSTS_DIR = process.env.LALEO_HOSTS_DIR!;
const HOST_PORTS = { vanilla: 4181, embed: 4182 };
const IS_CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: '.',
  outputDir: '../../test-results/package',
  forbidOnly: IS_CI,
  reporter: [['list']],
  expect: { timeout: 10_000 },
  use: { locale: 'en-US', timezoneId: 'UTC', actionTimeout: 10_000, trace: 'retain-on-failure' },
  webServer: Object.entries(HOST_PORTS).map(([host, port]) => ({
    command: `npm run preview -- --port ${port} --strictPort`,
    cwd: path.join(HOSTS_DIR, host),
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  })),
});
