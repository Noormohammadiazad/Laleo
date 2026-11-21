// SPDX-License-Identifier: GPL-3.0-only

import type { LaleoAdapter } from '@laleo/protocol';

import { serveRuntime as serve } from '../src/runtime/serve';

// Runs the engine's runtime in the host's worker, on top of the adapter that `createAdapter` builds. Call it while the
// worker's script runs, before anything asynchronous: the page's first message may already be waiting.
export function serveRuntime(createAdapter: () => LaleoAdapter): void {
  serve(createAdapter);
}
