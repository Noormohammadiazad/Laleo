// SPDX-License-Identifier: GPL-3.0-only

import { isProtocolError } from '@laleo/protocol';

import type { ApiError } from '../api/types';
import type { RuntimeMethods } from './methods/types';
import type { Runtime } from './runtime';

type AnyMethod = (runtime: Runtime, ...args: any[]) => any;

export function getErrorMessage(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}

// The error a failed method call reports to the UI; protocol errors keep their code as the message
export function buildApiError(err: unknown): Pick<ApiError, 'message' | 'code' | 'hasErrorKey'> {
  if (isProtocolError(err)) return { message: err.code };

  return { message: getErrorMessage(err) };
}

// Tells the user that something they did was refused; `src/util/protocolErrors.ts` has the texts
export function reportError(runtime: Runtime, err: unknown) {
  // eslint-disable-next-line no-console
  console.error(err);
  runtime.emitUpdate({
    '@type': 'error', error: { message: isProtocolError(err) ? err.code : 'INTERNAL', hasErrorKey: true },
  });
}

// For methods behind the user's own actions, whose callers ignore a rejection: a failure is shown, and the method
// resolves `undefined`
export function withErrorReports<T extends RuntimeMethods>(methods: T): T {
  return Object.fromEntries(Object.entries(methods).map(([name, method]) => {
    const reportingMethod: AnyMethod = async (runtime, ...args) => {
      try {
        return await (method as AnyMethod)(runtime, ...args);
      } catch (err) {
        reportError(runtime, err);
        return undefined;
      }
    };
    return [name, reportingMethod];
  })) as T;
}
