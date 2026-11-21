// SPDX-License-Identifier: GPL-3.0-only

const ROOT_ID = 'root';
const PORTALS_ID = 'portals';
const COMPATIBILITY_SCRIPT = 'compatTest.js';
// The order of the cascade layers, which has to come before every style sheet that uses them. `@laleo/vite` puts the
// same rule into the page.
const LAYER_ORDER = '@layer reset, variables, ui, components;'
  + '@layer ui { @layer tablist, spinner, button, input, layout; }';

// Files of the package lie next to this module
export function getAssetUrl(path: string) {
  return new URL(/* @vite-ignore */ `./${path}`, import.meta.url).href;
}

// Adds what the engine expects of its page and the host's own markup leaves out
export async function preparePage() {
  if (!document.getElementById(ROOT_ID)) document.body.id = ROOT_ID;

  if (!document.getElementById(PORTALS_ID)) {
    const portals = document.createElement('div');
    portals.id = PORTALS_ID;
    document.body.append(portals);

    const layers = document.createElement('style');
    layers.textContent = LAYER_ORDER;
    document.head.prepend(layers);
  }

  // Replaces the page with a note for browsers that are too old, and lets the engine start in the others
  if (!('isCompatTestPassed' in window)) await loadScript(getAssetUrl(COMPATIBILITY_SCRIPT));
}

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Cannot load ${src}`));
    document.head.append(script);
  });
}
