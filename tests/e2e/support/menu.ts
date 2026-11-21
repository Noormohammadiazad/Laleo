// SPDX-License-Identifier: GPL-3.0-only

import type { Locator } from '@playwright/test';
import { expect } from '@playwright/test';

const MENU_OF_ITEM = 'xpath=ancestor::*[contains(concat(" ", @class, " "), " bubble ")][1]';

// Items move while their menu opens. A press and a release that land on two of them select neither, so a click waits
// for the menu to stand still.
export async function clickMenuItem(item: Locator) {
  await waitForMenu(item);
  await item.click();
}

export async function waitForMenu(item: Locator) {
  // The animation starts with this class, some frames after the item exists. Before that there is nothing to wait for.
  await expect(item.locator(MENU_OF_ITEM)).toContainClass('open');
  await item.evaluate(async (element) => {
    const animations = element.closest('.bubble')!.getAnimations();
    await Promise.all(animations.map(({ finished }) => finished.catch(() => undefined)));
  });
}
