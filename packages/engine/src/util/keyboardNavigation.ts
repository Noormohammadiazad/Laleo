// SPDX-License-Identifier: GPL-3.0-only

import { requestMutation } from '../lib/fasterdom/fasterdom';

const CLASS_NAME = 'is-tab-navigation';
const BUTTON_BY_ROLE_SELECTOR = '[role="button"]:not(button, a[href])';

let isTabNavigation = false;

// While bubbling, so that a handler of Tab still learns how the user moved before this press
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') return;

  isTabNavigation = true;
  updateClassName(true);
});

window.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' && e.key !== 'Shift') isTabNavigation = false;
}, true);

// Browsers press native buttons with Enter and Space, but not elements that are buttons by their role
window.addEventListener('keydown', (e) => {
  const { target } = e;
  if (e.defaultPrevented || e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
  if (!(target instanceof HTMLElement) || !target.matches(BUTTON_BY_ROLE_SELECTOR)) return;

  e.preventDefault();
  target.click();
});

window.addEventListener('pointerdown', () => {
  isTabNavigation = false;
  updateClassName(false);
}, true);

// Whether the user is moving from one control to the next with Tab
export function getIsTabNavigation() {
  return isTabNavigation;
}

// The class shows the focus until the pointer is used again, see `src/styles/focus.scss`
function updateClassName(shouldShowFocus: boolean) {
  const { classList } = document.documentElement;
  if (classList.contains(CLASS_NAME) === shouldShowFocus) return;

  requestMutation(() => {
    classList.toggle(CLASS_NAME, shouldShowFocus);
  });
}
