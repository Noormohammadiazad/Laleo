// SPDX-License-Identifier: GPL-3.0-only

import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

// Runs the end-to-end tests in the browser of Playwright's container image and compares their screenshots with the
// goldens. Fonts and rasterization belong to the image, so every machine draws the same pixels. Arguments go to
// Playwright: `--update-snapshots` records the goldens.

const PORT = 3100;
const START_TIMEOUT_MS = 60_000;
const START_POLL_MS = 500;
const CORE_PATH = path.dirname(createRequire(import.meta.url).resolve('playwright-core/package.json'));
const { version } = createRequire(import.meta.url)('playwright-core/package.json') as { version: string };
const IMAGE = `mcr.microsoft.com/playwright:v${version}-noble`;

const containerId = startContainer();
process.on('exit', () => spawnSync('docker', ['stop', '--time', '1', containerId], { stdio: 'ignore' }));
process.on('SIGINT', () => process.exit(1));

await waitForServer();
process.exitCode = await runTests();

function startContainer() {
  const { status, stdout, stderr, error } = spawnSync('docker', [
    'run', '--detach', '--rm', '--init', '--ipc=host',
    '--publish', `127.0.0.1:${PORT}:${PORT}`,
    // The server of the same version that runs the tests, without a download
    '--volume', `${CORE_PATH}:/playwright-core:ro`,
    IMAGE,
    // Without `--unsafe` it ignores the arguments that give the browser a camera and a microphone
    'node', '/playwright-core/cli.js', 'run-server', '--unsafe', '--port', String(PORT), '--host', '0.0.0.0',
  ], { encoding: 'utf8' });

  if (error || status) {
    throw new Error(`Goldens need Docker, and it did not start ${IMAGE}: ${error?.message || stderr.trim()}`);
  }

  return stdout.trim();
}

async function waitForServer() {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const isReady = await fetch(`http://127.0.0.1:${PORT}/`).then(() => true, () => false);
    if (isReady) return;
    await new Promise((resolve) => {
      setTimeout(resolve, START_POLL_MS);
    });
  }

  throw new Error(`The browser server in ${IMAGE} did not answer`);
}

function runTests() {
  const args = process.argv.slice(2);
  // `test:e2e` names all layouts, and Playwright adds up every `--project` it gets
  const hasProject = args.some((arg) => arg.startsWith('--project'));
  const command = hasProject ? ['exec', '--', 'playwright', 'test'] : ['run', 'test:e2e', '--'];

  return new Promise<number>((resolve) => {
    const child = spawn('npm', [...command, ...args], {
      stdio: 'inherit',
      env: { ...process.env, LALEO_GOLDENS_ENDPOINT: `ws://127.0.0.1:${PORT}/` },
    });
    child.on('exit', (code) => resolve(code ?? 1));
  });
}
