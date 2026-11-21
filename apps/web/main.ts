// SPDX-License-Identifier: GPL-3.0-only

import { setEngineHost } from '../../packages/engine/src/api/engine/host';
import serviceWorkerUrl from '../../packages/engine/src/serviceWorker/service.worker.ts?worker&url';
import { enterOnFirstVisit } from './demo/visit';

setEngineHost({
  createRuntimeWorker: (name) => new Worker(new URL('./worker.ts', import.meta.url), { name, type: 'module' }),
  serviceWorkerUrl,
});

// Apart from fixture builds, which tests drive, the app runs on made-up data and shows visitors around
if (LALEO_FIXTURE) {
  void import('../../packages/engine/src/index');
} else {
  enterOnFirstVisit();
  void import('../../packages/engine/src/index').then(() => import('./demo/authCard'));
}
