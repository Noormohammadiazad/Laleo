// SPDX-License-Identifier: GPL-3.0-only

import { cacheAssets as cache } from '../src/serviceWorker/service.worker';

// Importing this module installs the engine's service worker. It keeps the engine's own files; a host names its own with
// this function, while the worker's script runs. Only files whose names change with their contents belong here.
export function cacheAssets(urls: string[]): void {
  cache(urls);
}
