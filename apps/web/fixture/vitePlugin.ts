// SPDX-License-Identifier: GPL-3.0-only

import type { Plugin } from 'vite';

import { FIXTURE_NOW_MS } from './clock.ts';
import { FIXTURE_DISABLE_PARAM, FIXTURE_ORDERING_PARAM } from './controlChannel.ts';

const PLUGIN_NAME = 'laleo:fixture';
const PAGE_SCRIPT_FILE_NAME = 'fixture-clock.js';

// The page's half of fixture builds; the runtime worker installs the same clock (`installFixtureClock`):
// - `Date` starts at the fixture instant and then advances in real time, so server dates and "last seen" labels
//   match the worker's timeline. Timers, `performance.now()` and animation frames are untouched.
// - The `?laleo-disable=a,b` and `?laleo-ordering=timestamp` query parameters reach the runtime worker through its
//   name, so a test can start the memory adapter without some capabilities or with another message ordering.
// It is a separate file because the page's CSP forbids inline scripts.
const PAGE_SCRIPT = `(() => {
  const NativeDate = Date;
  const offset = ${FIXTURE_NOW_MS} - NativeDate.now();
  class FixtureDate extends NativeDate {
    constructor(...args) {
      super(...(args.length ? args : [NativeDate.now() + offset]));
    }

    static now() {
      return NativeDate.now() + offset;
    }
  }
  window.Date = FixtureDate;

  const pageParams = new URLSearchParams(location.search);
  const names = ${JSON.stringify([FIXTURE_DISABLE_PARAM, FIXTURE_ORDERING_PARAM])}
    .filter((name) => pageParams.get(name));
  if (!names.length) return;

  const NativeWorker = Worker;
  window.Worker = class extends NativeWorker {
    constructor(url, options) {
      const params = new URLSearchParams(options && options.name);
      names.forEach((name) => params.set(name, pageParams.get(name)));
      super(url, { ...options, name: params.toString() });
    }
  };
})();
`;

// Fixture builds differ from production builds only by the `LALEO_FIXTURE` constant (see `vite.config.ts`) and
// this page script
export default function buildFixtureApiPlugin(): Plugin {
  return {
    name: PLUGIN_NAME,
    transformIndexHtml() {
      return [{ tag: 'script', attrs: { src: `./${PAGE_SCRIPT_FILE_NAME}` }, injectTo: 'head-prepend' }];
    },
    configureServer(server) {
      server.middlewares.use(`/${PAGE_SCRIPT_FILE_NAME}`, (_req, res) => {
        res.setHeader('Content-Type', 'text/javascript');
        res.end(PAGE_SCRIPT);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: PAGE_SCRIPT_FILE_NAME, source: PAGE_SCRIPT });
    },
  };
}
