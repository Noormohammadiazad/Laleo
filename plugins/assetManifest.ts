// SPDX-License-Identifier: GPL-3.0-only

import type { OutputBundle } from 'rolldown';
import type { Plugin } from 'vite';

export const ASSET_MANIFEST_MODULE_ID = 'virtual:asset-manifest';
export const ASSET_MANIFEST_FILE = 'asset-manifest.js';

const RESOLVED_MODULE_ID = `\0${ASSET_MANIFEST_MODULE_ID}`;
// The build's own naming patterns end with an eight-character hash
const RE_IMMUTABLE_FILE = /-[\w-]{8}\.(?:js|css|woff2|svg|png|jpe?g|webp|avif|tgs|bin|json|wasm)$/;
const RE_WIDGET_WORKER = /(?:^|\/)widgetSandbox\.worker-[\w-]{8}\.js$/;

// Lists the files whose names change with their contents, which the service worker keeps. The worker imports the list
// as a file of its own (see `separateModules.ts`), so a deployment that changes any file also updates the worker.
export default function buildAssetManifestPlugin(): Plugin {
  return {
    name: 'asset-manifest',
    // Nothing is kept in development, where files change under the same names
    resolveId: (id) => (id === ASSET_MANIFEST_MODULE_ID ? RESOLVED_MODULE_ID : undefined),
    load: (id) => (id === RESOLVED_MODULE_ID ? renderManifest('new URL("/", self.location.href).href', [], [])
      : undefined),
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const files = listImmutableFiles(bundle);
        this.emitFile({
          type: 'asset',
          fileName: ASSET_MANIFEST_FILE,
          source: renderManifest(
            'new URL("./", import.meta.url).href', files, files.filter((file) => RE_WIDGET_WORKER.test(file)),
          ),
        });
      },
    },
  };
}

function listImmutableFiles(bundle: OutputBundle) {
  return Object.keys(bundle).filter((file) => RE_IMMUTABLE_FILE.test(file)).sort();
}

function renderManifest(publicUrl: string, immutablePaths: string[], widgetWorkerPaths: string[]) {
  return [
    `export const PUBLIC_URL = ${publicUrl};`,
    `export const IMMUTABLE_PATHS = ${JSON.stringify(immutablePaths)};`,
    `export const WIDGET_WORKER_PATHS = ${JSON.stringify(widgetWorkerPaths)};`,
  ].join('\n');
}
