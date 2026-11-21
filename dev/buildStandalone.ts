// SPDX-License-Identifier: GPL-3.0-only

/* eslint-disable no-console */

import path from 'node:path';
import { parseArgs } from 'node:util';
import { build } from 'vite';

import { buildEngine } from './engineBuild.ts';
import { ROOT_DIR } from './packageFiles.ts';

const OUT_DIR = path.join(ROOT_DIR, 'dist-standalone');
const DEFAULT_ADAPTER = path.join(ROOT_DIR, 'apps', 'standalone', 'adapter.ts');
const ADAPTER_FILE = 'adapter.js';
const BRAND_FILE_URL = './brand.js';

// Builds a folder that any static file server can host: the engine, its page and a worker with an adapter in it.
// `--adapter` names a module that calls `serveRuntime` of `laleo/runtime`; replacing `adapter.js` in the finished
// folder does the same without a build.
async function main() {
  const { values: { adapter } } = parseArgs({ options: { adapter: { type: 'string' } } });

  await buildEngine(OUT_DIR);
  await build({
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    // The files of the adapter are addressed from the folder itself
    base: './',
    // The brand stays a file of its own, which the page and the adapter's worker share
    plugins: [{
      name: 'link-brand',
      enforce: 'pre',
      resolveId: (id) => (id === BRAND_FILE_URL ? { id: BRAND_FILE_URL, external: true } : undefined),
    }],
    resolve: { alias: { 'laleo/runtime': path.join(OUT_DIR, 'runtime.js') } },
    build: {
      outDir: OUT_DIR,
      emptyOutDir: false,
      assetsInlineLimit: 0,
      rolldownOptions: {
        input: { adapter: adapter ? path.resolve(adapter) : DEFAULT_ADAPTER },
        output: { entryFileNames: ADAPTER_FILE },
      },
    },
  });
  console.log(`The app is in ${path.relative(ROOT_DIR, OUT_DIR)}/`);
}

void main();
