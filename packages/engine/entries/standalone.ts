// SPDX-License-Identifier: GPL-3.0-only

import { mount } from './index';

const ADAPTER_META = 'meta[name="laleo-adapter"]';
const DEFAULT_ADAPTER_URL = './adapter.js';
const SERVICE_WORKER_URL = './service-worker.js';

// The page of the static build: no build step, only a worker script that a `<meta name="laleo-adapter">` names
const adapterUrl = document.querySelector<HTMLMetaElement>(ADAPTER_META)?.content || DEFAULT_ADAPTER_URL;

void mount({
  createRuntimeWorker: (name) => new Worker(/* @vite-ignore */ new URL(adapterUrl, document.baseURI), {
    name, type: 'module',
  }),
  serviceWorkerUrl: new URL(SERVICE_WORKER_URL, document.baseURI),
});
