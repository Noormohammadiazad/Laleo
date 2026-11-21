// SPDX-License-Identifier: GPL-3.0-only

import {
  MOBILE_SCREEN_MAX_WIDTH, SESSION_ACCOUNT_PREFIX, STORAGE_PREFIX,
} from '../../../packages/engine/src/config';
import { getAccountSlot } from '../../../packages/engine/src/util/accountSlot';

const VISITED_KEY = `${STORAGE_PREFIX}-demo-visited`;
// The memory adapter takes any token
const SESSION = JSON.stringify({ token: 'demo' });
// The engine's id of the memory adapter's `TOUR_REF`
const TOUR_HASH = '#-1000000000110';

// The first visit starts inside the app, with the tour open where it fits next to the chat list. After that the app
// keeps its own state, so that whoever logs out stays on the sign-in screens.
export function enterOnFirstVisit() {
  if (localStorage.getItem(VISITED_KEY)) return;
  localStorage.setItem(VISITED_KEY, '1');
  if (localStorage.getItem(getSessionKey())) return;

  signIn();
  // A link to a chat wins over the tour
  if (!window.location.hash && window.innerWidth > MOBILE_SCREEN_MAX_WIDTH) {
    window.history.replaceState(undefined, '', TOUR_HASH);
  }
}

export function enter() {
  signIn();
  window.location.reload();
}

function signIn() {
  localStorage.setItem(getSessionKey(), SESSION);
}

function getSessionKey() {
  return `${SESSION_ACCOUNT_PREFIX}${getAccountSlot(window.location.href) || 1}`;
}
