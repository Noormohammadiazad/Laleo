// SPDX-License-Identifier: GPL-3.0-only

export type ProtocolErrorCode =
  | 'NETWORK'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'INVALID'
  | 'UNSUPPORTED'
  // A payment or transfer needs more than the balance holds
  | 'INSUFFICIENT_FUNDS'
  // An invoice, token or checkout is past its expiry
  | 'EXPIRED'
  | 'INTERNAL';

// The structured-clone-safe form of an error, used inside updates
export type ProtocolErrorInfo = {
  code: ProtocolErrorCode;
  message?: string;
  // For `INVALID`: the input that was rejected, such as `code` or `password`. For `UNAUTHORIZED`: the input that is
  // missing.
  field?: string;
  // For `RATE_LIMITED`: seconds until a retry may succeed
  retryAfter?: number;
};

// Adapters reject port calls with this error; the engine maps each code to a localized message
export class ProtocolError extends Error {
  readonly code: ProtocolErrorCode;

  readonly field?: string;

  readonly retryAfter?: number;

  constructor({
    code, message, field, retryAfter,
  }: ProtocolErrorInfo) {
    super(message || code);
    this.name = 'ProtocolError';
    this.code = code;
    this.field = field;
    this.retryAfter = retryAfter;
  }
}

// Goes by shape, since an adapter may carry a copy of this module of its own
export function isProtocolError(value: unknown): value is ProtocolError {
  return value instanceof Error && value.name === 'ProtocolError' && typeof (value as ProtocolError).code === 'string';
}
