// SPDX-License-Identifier: GPL-3.0-only

// Names the language of a text, or returns `undefined` when it is less sure than `threshold` (0 to 1)
export type DetectLanguage = (text: string, threshold: number) => Promise<string | undefined>;

export type EngineHost = {
  // Starts the runtime worker, whose code belongs to the host because it holds the adapter. The name carries the
  // account slot and has to reach the worker unchanged.
  readonly createRuntimeWorker: (name: string) => Worker;
  // Without a service worker there are no downloads and streamed media, no offline start and no push notifications
  readonly serviceWorkerUrl?: string | URL;
  // Where the files of `public/` are served, as an absolute URL that ends with a slash; by default, next to the page
  readonly publicUrl?: string;
  // Detects the language of messages where the browser cannot, so that the app offers to translate them, such as
  // `packages/language-detector-fasttext`. Without it, the app relies on the browser's own `LanguageDetector`.
  readonly createLanguageDetector?: () => DetectLanguage;
};

let host: EngineHost | undefined;

// The page that embeds the engine calls this before the engine starts
export function setEngineHost(newHost: EngineHost) {
  host = newHost;
}

export function getEngineHost() {
  if (!host) throw new Error('The engine has started without a host');
  return host;
}

// The address of a file of `public/`, such as a sound or an emoji
export function getPublicUrl(path: string) {
  return host?.publicUrl ? new URL(path, host.publicUrl).href : `./${path}`;
}
