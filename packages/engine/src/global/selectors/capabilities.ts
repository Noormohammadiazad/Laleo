// SPDX-License-Identifier: GPL-3.0-only

import type { ApiAuthMethod, ApiCapabilityKey, ApiPremiumSection } from '../../api/types';
import type { GlobalState } from '../types';

import { isUserId } from '../../util/entities/ids';
import { selectIsCurrentUserPremium } from './users';

const capabilitySelectors = new Map<ApiCapabilityKey, (global: GlobalState) => boolean>();

export function selectCapability<T extends GlobalState>(global: T, key: ApiCapabilityKey) {
  return Boolean(global.capabilities?.[key]);
}

export function selectCapabilities<T extends GlobalState>(global: T) {
  return global.capabilities;
}

// A selector of one capability with a stable identity, for `useSelector`
export function getCapabilitySelector(key: ApiCapabilityKey) {
  let selector = capabilitySelectors.get(key);
  if (!selector) {
    selector = (global: GlobalState) => selectCapability(global, key);
    capabilitySelectors.set(key, selector);
  }

  return selector;
}

// Whether the user can leave a group or a channel, or delete a chat with a user
export function selectCanLeaveChat<T extends GlobalState>(global: T, chatId: string) {
  return selectCapability(global, isUserId(chatId) ? 'messaging.deletion' : 'management');
}

export function selectCanDeleteForEveryone<T extends GlobalState>(global: T) {
  return Boolean(global.capabilities?.deletionScopes?.includes('everyone'));
}

// A feature is locked behind a paid plan only when the backend lists it among the features of its plans
export function selectHasTierFeature<T extends GlobalState>(global: T, feature: ApiPremiumSection) {
  return selectIsCurrentUserPremium(global) || !global.appConfig.premiumPromoOrder.includes(feature);
}

export function selectIsAuthMethodAvailable<T extends GlobalState>(global: T, method: ApiAuthMethod) {
  return Boolean(global.capabilities?.authMethods.includes(method));
}
