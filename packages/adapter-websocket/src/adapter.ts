// SPDX-License-Identifier: GPL-3.0-only

import type {
  AdapterContext, AuthPort, AuthStep, LaleoAdapter, ProtocolErrorInfo, ProtocolUpdate,
} from '@laleo/protocol';
import { isProtocolError, ProtocolError } from '@laleo/protocol';

import type { RemotePortName, RemotePorts, SignedIn } from './wire';

import { Connection, getClockOffset } from './connection';
import { buildManifest, CODE_LENGTH } from './manifest';
import { createMediaPort } from './media';
import { REMOTE_METHODS, SOCKET_PATH } from './wire';

export type WebSocketAdapterOptions = {
  // Where the server is, such as `https://chat.example.org/`; the socket and the media live under it
  url: string | URL;
  // Starts the links to people and groups that the app shares; by default, the server's address
  linkPrefix?: string;
};

const SIGN_OUT_TIMEOUT_MS = 3000;

// The client side of the reference backend. Every port the server implements is a call over the socket; only sign-in,
// whose steps the adapter leads, and media, which has its own requests, are more than that.
export function createWebSocketAdapter({ url, linkPrefix }: WebSocketAdapterOptions): LaleoAdapter {
  const baseUrl = new URL(String(url).replace(/^ws/, 'http').replace(/\/?$/, '/'));
  let context: AdapterContext | undefined;
  let connection: Connection | undefined;
  let token: string | undefined;
  let isSignedIn = false;

  function emit(update: ProtocolUpdate | ProtocolUpdate[]) {
    context?.emit(update);
  }

  function requireConnection() {
    if (!connection) throw new ProtocolError({ code: 'NETWORK', message: 'The adapter is not started' });
    return connection;
  }

  function endSession(state: 'unauthorized' | 'loggedOut') {
    token = undefined;
    isSignedIn = false;
    connection?.setSeq(undefined);
    emit([{ type: 'session' }, { type: 'auth', state }]);
  }

  function createRemotePort<K extends RemotePortName>(port: K) {
    return Object.fromEntries(REMOTE_METHODS[port].map((name) => [name, (...args: unknown[]) => {
      const { signal, ...query } = (args[0] ?? {}) as { signal?: AbortSignal };
      return requireConnection().call(`${port}.${name}`, signal ? [query, ...args.slice(1)] : args, signal);
    }])) as unknown as RemotePorts[K];
  }

  const auth = createAuthPort({
    emit,
    getConnection: requireConnection,
    onSignIn({ token: newToken, seq }) {
      token = newToken;
      isSignedIn = true;
      requireConnection().setSeq(seq);
      emit([{ type: 'session', token }, { type: 'auth', state: 'ready' }]);
    },
    onSignOut: () => endSession('loggedOut'),
  });

  return {
    manifest: buildManifest(linkPrefix ?? baseUrl.href),

    start(newContext) {
      connection?.close();
      context = newContext;
      token = newContext.session;
      isSignedIn = false;

      const socketUrl = new URL(SOCKET_PATH, baseUrl);
      socketUrl.protocol = baseUrl.protocol === 'https:' ? 'wss:' : 'ws:';
      connection = new Connection({
        url: socketUrl,
        getToken: () => token,
        onStateChange: (state) => emit({ type: 'connection', state }),
        onUpdates: emit,
        onHello(hello) {
          context?.clock.setServerOffset(getClockOffset(hello));
          if (hello.isGapTooLong) emit({ type: 'resync' });
          if (!token || isSignedIn) return;
          isSignedIn = true;
          emit({ type: 'auth', state: 'ready' });
        },
        onSessionEnd: () => endSession('unauthorized'),
      });
      if (!token) emit({ type: 'auth', state: 'unauthorized' });
      connection.open();
      return Promise.resolve();
    },

    stop() {
      connection?.close();
      connection = undefined;
      context = undefined;
      return Promise.resolve();
    },

    auth,
    account: createRemotePort('account'),
    peers: createRemotePort('peers'),
    chats: createRemotePort('chats'),
    messages: createRemotePort('messages'),
    search: createRemotePort('search'),
    typing: createRemotePort('typing'),
    reactions: createRemotePort('reactions'),
    contacts: createRemotePort('contacts'),
    media: createMediaPort(baseUrl, () => token),
  };
}

function createAuthPort({
  emit, getConnection, onSignIn, onSignOut,
}: {
  emit: (update: ProtocolUpdate) => void;
  getConnection: () => Connection;
  onSignIn: (session: SignedIn) => void;
  onSignOut: () => void;
}): AuthPort {
  let phone = '';
  let code = '';

  function goTo(step: AuthStep, error?: ProtocolErrorInfo) {
    emit({
      type: 'auth', state: 'authorizing', step, error,
    });
  }

  // A refused input brings its step back with the reason
  async function submit(step: AuthStep, action: () => Promise<void>) {
    try {
      await action();
    } catch (err) {
      if (!isProtocolError(err)) throw err;
      goTo(step, {
        code: err.code, message: err.message, field: err.field, retryAfter: err.retryAfter,
      });
    }
  }

  return {
    start() {
      goTo({ kind: 'phone' });
      return Promise.resolve();
    },

    submitPhone: (value) => submit({ kind: 'phone' }, async () => {
      phone = value;
      const { length } = await getConnection().request('requestCode', { phone });
      goTo({ kind: 'code', channel: 'sms', length });
    }),

    submitCode: (value) => submit({ kind: 'code', channel: 'sms', length: CODE_LENGTH }, async () => {
      code = value;
      const result = await getConnection().request('signIn', { phone, code });
      if ('token' in result) {
        onSignIn(result);
      } else {
        goTo({ kind: 'registration' });
      }
    }),

    submitRegistration: (profile) => submit({ kind: 'registration' }, async () => {
      onSignIn(await getConnection().request('register', { phone, code, profile }));
    }),

    submitPassword: () => Promise.reject(new ProtocolError({ code: 'UNSUPPORTED' })),

    // The app signs out at once; without a connection, the session stays in the list until it is ended there
    async logOut() {
      await Promise.race([
        getConnection().request('signOut').catch(() => undefined),
        new Promise((resolve) => {
          setTimeout(resolve, SIGN_OUT_TIMEOUT_MS);
        }),
      ]);
      onSignOut();
    },
  };
}
