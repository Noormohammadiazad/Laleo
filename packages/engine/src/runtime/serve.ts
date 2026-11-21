// SPDX-License-Identifier: GPL-3.0-only

/* eslint-disable no-console */

import type {
  MethodArgs, MethodName, OriginMessageEvent, WorkerPayload,
} from '../api/engine/rpc';
import type { ApiOnProgress, ApiUpdate } from '../api/types';
import type { DebugLevel } from '../util/debugConsole';
import type { CreateAdapter, Runtime } from './runtime';

import { DEBUG } from '../config';
import { DEBUG_LEVELS } from '../util/debugConsole';
import { throttleWithTickEnd } from '../util/schedulers';
import { buildApiError } from './errors';
import { RUNTIME_METHODS } from './methods';
import { startRuntime } from './runtime';

declare const self: DedicatedWorkerGlobalScope;

type AnyMethod = (runtime: Runtime, ...args: unknown[]) => unknown;

const ORIGINAL_FUNCTIONS = DEBUG_LEVELS.reduce((acc, level) => {
  acc[level] = console[level];
  return acc;
}, {} as Record<DebugLevel, (...args: any[]) => void>);

let pendingPayloads: WorkerPayload[] = [];
let pendingTransferables: Transferable[] = [];
let pendingUpdates: ApiUpdate[] = [];
const callbackState = new Map<string, ApiOnProgress>();
const unimplementedMethods = new Set<string>();
let current: Awaited<ReturnType<typeof startRuntime>> | undefined;

// The runtime worker's message loop: it batches responses and updates per task, transfers media buffers, relays
// progress callbacks and cancellation, and answers health checks. `createAdapter` builds the backend the engine
// talks to; the worker's name carries the account slot.
export function serveRuntime(createAdapter: CreateAdapter) {
  handleErrors();

  self.onmessage = ({ data }: OriginMessageEvent) => {
    data.payloads.forEach(async (payload) => {
      switch (payload.type) {
        case 'initApi': {
          const { messageId, args: [initialArgs] } = payload;
          await current?.stop();
          current = await startRuntime({
            createAdapter, onUpdate, initialArgs, accountSlot: readAccountSlot(),
          });
          if (messageId) sendToOrigin({ type: 'methodResponse', messageId, response: true });
          break;
        }
        case 'callMethod':
          await handleMethodCall(payload);
          break;
        case 'cancelProgress': {
          const callback = callbackState.get(payload.messageId);
          if (callback) {
            callback.isCanceled = true;
            current?.runtime.progressControllers.get(callback)?.abort();
          }
          break;
        }
        case 'ping':
          sendToOrigin({ type: 'methodResponse', messageId: payload.messageId! });
          break;
        case 'toggleDebugMode':
          toggleDebugLog(Boolean(payload.isEnabled));
          break;
      }
    });
  };
}

export function getUnimplementedMethods() {
  return [...unimplementedMethods].sort();
}

async function handleMethodCall({
  messageId, name, args, withCallback,
}: { messageId?: string; name: MethodName; args: MethodArgs<MethodName>; withCallback?: boolean }) {
  try {
    if (messageId && withCallback) {
      const callback: ApiOnProgress = (...callbackArgs: any[]) => {
        const lastArg = callbackArgs[callbackArgs.length - 1];
        const transferable = lastArg instanceof ArrayBuffer ? lastArg : undefined;
        sendToOrigin({ type: 'methodCallback', messageId, callbackArgs }, transferable);
      };
      callbackState.set(messageId, callback);
      args.push(callback as never);
    }

    const response = await callMethod(name, args);
    const { arrayBuffer } = (typeof response === 'object' && response && 'arrayBuffer' in response && response) || {};
    if (messageId) {
      sendToOrigin({ type: 'methodResponse', messageId, response }, arrayBuffer as ArrayBuffer | undefined);
    }
  } catch (err) {
    if (DEBUG) console.error(err);
    if (messageId) sendToOrigin({ type: 'methodResponse', messageId, error: buildApiError(err) });
  }

  if (messageId) callbackState.delete(messageId);
}

function callMethod(name: MethodName, args: unknown[]) {
  const method = (RUNTIME_METHODS as Record<string, AnyMethod | undefined>)[name];
  if (!method || !current) {
    if (!unimplementedMethods.has(name)) {
      unimplementedMethods.add(name);
      if (DEBUG) console.warn(`[runtime] Unimplemented method: ${name}`);
    }

    // The UI treats an `undefined` response as a failed request
    return undefined;
  }

  return method(current.runtime, ...args);
}

function readAccountSlot() {
  const slot = Number(new URLSearchParams(self.name).get('account'));
  return slot || undefined;
}

function handleErrors() {
  self.onerror = (e) => {
    console.error(e);
    const message = e instanceof ErrorEvent ? e.error?.message : undefined;
    sendToOrigin({ type: 'unhandledError', error: { message: message || 'Uncaught exception in worker' } });
  };

  self.addEventListener('unhandledrejection', (e) => {
    console.error(e);
    sendToOrigin({ type: 'unhandledError', error: { message: e.reason?.message || 'Uncaught rejection in worker' } });
  });
}

function toggleDebugLog(isEnabled: boolean) {
  DEBUG_LEVELS.forEach((level) => {
    console[level] = isEnabled ? (...args: any[]) => {
      sendToOrigin({
        type: 'debugLog',
        level,
        args: JSON.parse(JSON.stringify(args, (key, value) => (typeof value === 'bigint' ? value.toString() : value))),
      });
    } : ORIGINAL_FUNCTIONS[level];
  });
}

const sendToOriginOnTickEnd = throttleWithTickEnd(postPending);

function postPending() {
  if (!pendingUpdates.length && !pendingPayloads.length) return;

  if (pendingUpdates.length) pendingPayloads.unshift({ type: 'updates', updates: pendingUpdates });

  const data = { payloads: pendingPayloads };
  const transferables = pendingTransferables;
  pendingUpdates = [];
  pendingPayloads = [];
  pendingTransferables = [];

  if (transferables.length) {
    postMessage(data, transferables);
  } else {
    postMessage(data);
  }
}

function sendToOrigin(payload: WorkerPayload, transferable?: Transferable) {
  pendingPayloads.push(payload);
  if (transferable) pendingTransferables.push(transferable);
  sendToOriginOnTickEnd();
}

function onUpdate(update: ApiUpdate) {
  // Updates go before the answers of their tick. An answer that already waits has the ids from before the renumbering,
  // so it has to reach the UI first.
  if (update['@type'] === 'updateMessageIdsRemap') postPending();

  pendingUpdates.push(update);
  sendToOriginOnTickEnd();
}
