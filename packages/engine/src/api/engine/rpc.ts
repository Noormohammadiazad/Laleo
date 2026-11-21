// SPDX-License-Identifier: GPL-3.0-only

import type { DebugLevel } from '../../util/debugConsole';
import type {
  ApiError, ApiInitialArgs, ApiUpdate,
} from '../types';
import type { EngineMethods } from './methods';

// Messages between the main thread's connector and the runtime worker

export type MethodName = keyof EngineMethods;
export type MethodArgs<N extends MethodName> = Parameters<EngineMethods[N]>;
export type MethodResponse<N extends MethodName> = ReturnType<EngineMethods[N]>;

// State the master tab mirrors so that the next master's worker can resume from it
export type RuntimeSnapshot = Record<string, Record<string, unknown>>;

export type ThenArg<T> = T extends Promise<infer U> ? U : T;

export type WorkerPayload =
  {
    type: 'updates';
    updates: ApiUpdate[];
  }
  |
  {
    type: 'methodResponse';
    messageId: string;
    response?: ThenArg<MethodResponse<MethodName>>;
    error?: Pick<ApiError, 'message' | 'code' | 'hasErrorKey'>;
  }
  |
  {
    type: 'methodCallback';
    messageId: string;
    callbackArgs: any[];
  }
  |
  {
    type: 'unhandledError';
    error?: { message: string };
  }
  |
  {
    type: 'debugLog';
    level: DebugLevel;
    args: any[];
  };

export type WorkerMessageData = {
  payloads: WorkerPayload[];
};

export type WorkerMessageEvent = {
  data: WorkerMessageData;
};

export type OriginPayload =
  {
    type: 'initApi';
    messageId?: string;
    args: [ApiInitialArgs, RuntimeSnapshot];
  }
  |
  {
    type: 'callMethod';
    messageId?: string;
    name: MethodName;
    args: MethodArgs<MethodName>;
    withCallback?: boolean;
  }
  |
  {
    type: 'ping';
    messageId?: string;
  }
  |
  {
    type: 'toggleDebugMode';
    messageId?: string;
    isEnabled?: boolean;
  }
  |
  {
    type: 'cancelProgress';
    messageId: string;
  };

export type OriginMessageData = {
  payloads: OriginPayload[];
};

export type OriginMessageEvent = {
  data: OriginMessageData;
};
