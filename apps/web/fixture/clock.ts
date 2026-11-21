// SPDX-License-Identifier: GPL-3.0-only

// Every fixture timestamp derives from this instant (Friday, 2026-11-20 12:00 UTC), never from the device clock, so
// the world looks the same on every run
export const FIXTURE_NOW = Date.UTC(2026, 10, 20, 12, 0, 0) / 1000;
export const FIXTURE_NOW_MS = FIXTURE_NOW * 1000;

// Makes `Date` start at the fixture instant and then advance in real time. The page and the runtime worker each
// install it, so server dates, "last seen" labels and live events share one timeline. Timers, `performance.now()`
// and animation frames are untouched. The function is self-contained: the build also inlines its source into the
// page's fixture script.
export function installFixtureClock(fixtureNowMs: number) {
  const NativeDate = Date;
  const offset = fixtureNowMs - NativeDate.now();

  class FixtureDate extends NativeDate {
    constructor(...args: [] | [string | number | Date] | [number, number, ...number[]]) {
      if (!args.length) {
        super(NativeDate.now() + offset);
      } else if (args.length === 1) {
        super(args[0]);
      } else {
        super(...(args as [number, number, number, number, number, number, number]));
      }
    }

    static now() {
      return NativeDate.now() + offset;
    }
  }

  globalThis.Date = FixtureDate as DateConstructor;
}
