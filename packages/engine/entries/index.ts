// SPDX-License-Identifier: GPL-3.0-only

import { setEngineHost } from '../src/api/engine/host';
import { getAssetUrl, preparePage } from './page';

// Names the language of a text, or returns `undefined` when it is less sure than `threshold` (0 to 1)
export type DetectLanguage = (text: string, threshold: number) => Promise<string | undefined>;

export type MountOptions = {
  // Starts the host's own worker, which calls `serveRuntime` from `laleo/runtime` with an adapter. The name carries the
  // account and has to reach `new Worker(…, { name, type: 'module' })` unchanged.
  createRuntimeWorker: (name: string) => Worker;
  // The service worker, at or above the page's path; see `laleo/service-worker`. Without it there are no downloads and
  // streamed media, no offline start and no push notifications.
  serviceWorkerUrl?: string | URL;
  // Detects the language of messages where the browser cannot, so that the app offers to translate them, such as
  // `createLanguageDetector` of `@laleo/language-detector-fasttext`
  createLanguageDetector?: () => DetectLanguage;
};

let isMounted = false;

// Starts the engine, which takes over the whole document: a second engine, or an engine inside someone else's page,
// needs an `<iframe>`. Resolves once the engine has loaded.
export async function mount(options: MountOptions): Promise<void> {
  if (isMounted) throw new Error('A document holds one engine; use an `<iframe>` for another');
  isMounted = true;

  setEngineHost({ ...options, publicUrl: getAssetUrl('') });
  await preparePage();
  await import('../src/index');
}
