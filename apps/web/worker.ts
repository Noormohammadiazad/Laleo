// SPDX-License-Identifier: GPL-3.0-only

import type { MemoryAdapter, MemoryAdapterOptions } from '@laleo/adapter-memory';
import { createMemoryAdapter, MEMORY_ADAPTER_MANIFEST, SCRIPT_EVENT_NAMES } from '@laleo/adapter-memory';
import { getByPath } from '@laleo/protocol';

import { BRAND } from '../../packages/engine/brand/brand.config';
import { getUnimplementedMethods, serveRuntime } from '../../packages/engine/src/runtime/serve';
import { FIXTURE_NOW, FIXTURE_NOW_MS, installFixtureClock } from './fixture/clock';
import { startControlChannel } from './fixture/control';
import { FIXTURE_DISABLE_PARAM, FIXTURE_ORDERING_PARAM } from './fixture/controlChannel';

declare const self: DedicatedWorkerGlobalScope;

type DisabledCapability = NonNullable<MemoryAdapterOptions['disabledCapabilities']>[number];

const REQUIRED_CAPABILITIES = new Set(['auth', 'messaging']);

// The app's runtime worker runs the engine against the in-memory backend, as a demo. Fixture builds (`LALEO_FIXTURE=1`) pin
// its clock and world to the fixture instant and open the control channel that tests drive it through.
let adapter: MemoryAdapter | undefined;

if (LALEO_FIXTURE) {
  installFixtureClock(FIXTURE_NOW_MS);
  startControlChannel({
    getUnimplementedMethods,
    eventNames: SCRIPT_EVENT_NAMES,
    runEvent: (name) => adapter?.runEvent(name) ?? false,
  });
}

serveRuntime(() => {
  adapter = createMemoryAdapter(LALEO_FIXTURE ? {
    epoch: FIXTURE_NOW, disabledCapabilities: readDisabledCapabilities(), ordering: readOrdering(),
  } : {
    demo: {
      appName: BRAND.name,
      appLinkPrefix: `${BRAND.linkScheme}://`,
      sourceUrl: BRAND.repositoryUrl,
    },
  });
  return adapter;
});

// Tests of disabled surfaces name the capabilities to leave out in the page URL, which the page's fixture script
// forwards in the worker's name
function readDisabledCapabilities() {
  const names = new URLSearchParams(self.name).get(FIXTURE_DISABLE_PARAM)?.split(',') || [];
  return names.filter((name) => (
    getByPath(MEMORY_ADAPTER_MANIFEST.capabilities, name) && !REQUIRED_CAPABILITIES.has(name)
  )) as DisabledCapability[];
}

function readOrdering() {
  const ordering = new URLSearchParams(self.name).get(FIXTURE_ORDERING_PARAM);
  return ordering ? ordering as MemoryAdapterOptions['ordering'] : undefined;
}
