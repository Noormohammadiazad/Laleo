// SPDX-License-Identifier: GPL-3.0-only

import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

const NAMED_ROLES = new Set([
  'button', 'link', 'textbox', 'searchbox', 'checkbox', 'radio', 'switch', 'slider', 'spinbutton', 'combobox',
  'listbox', 'option', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'dialog', 'alertdialog', 'image',
]);

// Every test ends with this check, so a new control without a name fails the test that shows it. It waits, because a
// name can load after its control.
export async function expectNamedControls(page: Page) {
  await expect.poll(() => findUnnamedControls(page), { message: 'controls without an accessible name' }).toEqual([]);
}

// In Chromium's own accessibility tree, which is what a screen reader reads
async function findUnnamedControls(page: Page) {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send('Accessibility.enable');
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    const unnamed = nodes.filter(({ ignored, role, name, backendDOMNodeId }) => (
      !ignored && backendDOMNodeId && NAMED_ROLES.has(role?.value) && !String(name?.value || '').trim()
    ));

    const descriptions = await Promise.all(unnamed.map(async ({ role, backendDOMNodeId }) => {
      const { object } = await session.send('DOM.resolveNode', { backendNodeId: backendDOMNodeId });
      const { result } = await session.send('Runtime.callFunctionOn', {
        objectId: object.objectId, functionDeclaration: describeElement.toString(), returnByValue: true,
      });
      return result.value && `${role!.value}: ${result.value}`;
    }));
    return [...new Set(descriptions.filter((description) => description !== undefined))];
  } finally {
    await session.detach();
  }
}

function describeElement(this: Element) {
  if (!this.checkVisibility()) return undefined;
  // A picture made of elements, such as a QR code, is announced as one
  if (this.parentElement?.closest('[role="img"]')) return undefined;

  const getName = (element: Element) => (
    [element.tagName.toLowerCase(), ...Array.from(element.classList).slice(0, 3)].join('.')
  );
  const names = [getName(this)];
  for (let { parentElement } = this; parentElement && names.length < 4; { parentElement } = parentElement) {
    names.unshift(getName(parentElement));
  }
  return names.join(' > ');
}
