// SPDX-License-Identifier: GPL-3.0-only

// Shared setup for unit tests: DOM matchers on `expect` and an in-memory IndexedDB for jsdom
import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';

// jsdom has no `matchMedia`, and environment modules read media queries when they are imported
function matchMedia(query: string) {
  const mediaQueryList = Object.assign(new EventTarget(), {
    matches: false,
    media: query,
    onchange: undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
  });

  // The stub implements the members the app reads; `onchange` is `undefined` instead of the DOM's `null`
  return mediaQueryList as unknown as MediaQueryList;
}

// Tests of servers run in the `node` environment, which has no window
if (typeof window !== 'undefined') window.matchMedia = matchMedia;
