// SPDX-License-Identifier: GPL-3.0-only

import type { ProtocolErrorCode } from '@laleo/protocol';

import type { RegularLangKey } from '../types/language';

// What the user reads when the backend refuses a request. The runtime reports the code as the error's message.
export const PROTOCOL_ERROR_KEYS: Record<ProtocolErrorCode, RegularLangKey> = {
  NETWORK: 'ErrorNoConnection',
  UNAUTHORIZED: 'ErrorSignInNeeded',
  FORBIDDEN: 'ErrorNotAllowed',
  NOT_FOUND: 'ErrorNotFound',
  RATE_LIMITED: 'FloodWait',
  INVALID: 'ErrorNotAccepted',
  UNSUPPORTED: 'ErrorNotSupported',
  INSUFFICIENT_FUNDS: 'ErrorInsufficientFunds',
  EXPIRED: 'ErrorExpired',
  INTERNAL: 'ErrorUnexpected',
};
