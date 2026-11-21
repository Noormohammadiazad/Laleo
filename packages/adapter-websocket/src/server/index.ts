// SPDX-License-Identifier: GPL-3.0-only

import type { ProtocolErrorInfo } from '@laleo/protocol';
import { isProtocolError, ProtocolError } from '@laleo/protocol';
import type { IncomingMessage, Server } from 'node:http';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';

import type {
  EventFrame, RemotePorts, RequestFrame, ServerFrame, SessionMethods, SignedIn,
} from '../wire';
import type { ServerSocket } from './framing';
import type { LoggedEvent, StoredSession } from './store';

import { CODE_LENGTH } from '../limits';
import {
  CLOSE_SESSION_ENDED, MEDIA_PATH, REMOTE_METHODS, SOCKET_PATH, WIRE_PROTOCOL,
} from '../wire';
import { handleFileRequest } from './files';
import { acceptSocket } from './framing';
import { readObject, readProfile, readString } from './input';
import {
  createPorts, joinGroup, ONLINE_LIFETIME, setPresence,
} from './ports';
import { getNow, normalizePhone, Store } from './store';

export type LaleoServerOptions = {
  // A free port by default
  port?: number;
  // `127.0.0.1` by default, so that only this machine reaches the server
  host?: string;
  // Delivers a sign-in code to the owner of a phone number, through an SMS provider for one
  deliverCode: (phone: string, code: string) => void | Promise<void>;
  // Groups that everybody joins when they register
  groups?: { id: string; title: string; about?: string }[];
  // Sign-in codes for one number in ten minutes
  codeRequestLimit?: number;
};

export type LaleoServer = {
  // What the adapter's `url` option takes
  url: string;
  // Breaks every connection without ending any session, as a restart or a bad network does
  dropConnections: () => void;
  close: () => Promise<void>;
};

type AnyMethod = (...args: unknown[]) => unknown;
type MaybePromise<T> = T | Promise<T>;

type Client = {
  socket: ServerSocket;
  request: IncomingMessage;
  session?: StoredSession;
  ports?: RemotePorts;
};

const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_CODE_REQUEST_LIMIT = 5;
const MS_IN_SECOND = 1000;

// A messenger's backend in one process: people sign in with a phone number, write to each other and in groups, and
// send files. It keeps everything in memory, which makes it an example and a test server rather than a product.
export async function startLaleoServer({
  port = 0, host = DEFAULT_HOST, deliverCode, groups = [], codeRequestLimit = DEFAULT_CODE_REQUEST_LIMIT,
}: LaleoServerOptions): Promise<LaleoServer> {
  const clients = new Set<Client>();
  const streams = new Set<Duplex>();
  const store = new Store(codeRequestLimit, (userId, event) => {
    clients.forEach((client) => {
      if (client.session?.userId === userId) send(client, buildEventFrame(event, client.session.id));
    });
  });
  groups.forEach(({ id, title, about }) => store.createGroup(id, title, about));

  const sessionMethods: {
    [K in keyof SessionMethods]: (client: Client, query: unknown) => MaybePromise<ReturnType<SessionMethods[K]>>;
  } = {
    hello(client, query) {
      const { token, after } = readObject(query);
      const time = Date.now() / MS_IN_SECOND;
      if (token === undefined) return { time };

      const session = store.findSession(readString(token));
      if (!session) throw new ProtocolError({ code: 'UNAUTHORIZED', field: 'token' });
      openSession(client, session);
      const { seq, events } = store.users.get(session.userId)!;
      if (typeof after !== 'number') return { time, seq };
      if (after < seq - events.length || after > seq) return { time, seq, isGapTooLong: true };
      return {
        time,
        seq,
        missed: events.filter((event) => event.seq > after).map((event) => buildEventFrame(event, session.id)),
      };
    },

    ping({ session }) {
      const user = session && store.users.get(session.userId);
      if (user?.isOnline && user.seenAt < getNow() + ONLINE_LIFETIME / 2) setPresence(store, user, true);
      return { time: Date.now() / MS_IN_SECOND };
    },

    async requestCode(_client, query) {
      const phone = normalizePhone(readString(readObject(query).phone, 'phone'));
      await deliverCode(phone, store.createLoginCode(phone));
      return { length: CODE_LENGTH };
    },

    signIn(client, query) {
      const phone = checkCode(query);
      const user = store.findUserByPhone(phone);
      return user ? signIn(client, user.id) : { isRegistrationNeeded: true };
    },

    register(client, query) {
      const phone = checkCode(query);
      const existing = store.findUserByPhone(phone);
      if (existing) return signIn(client, existing.id);

      const user = store.createUser(phone, readProfile(readObject(query).profile));
      groups.forEach(({ id }) => joinGroup(store, store.conversations.get(id)!, user));
      return signIn(client, user.id);
    },

    signOut(client) {
      if (client.session) store.sessions.delete(client.session.id);
      setTimeout(() => client.socket.close(CLOSE_SESSION_ENDED));
    },
  };

  const server = createServer((request, response) => {
    const { pathname } = new URL(request.url || '/', 'http://localhost');
    const [, directory, fileId, ...rest] = pathname.split('/');
    if (directory !== MEDIA_PATH || rest.length) {
      response.writeHead(404).end();
      return;
    }
    handleFileRequest(store, request, response, fileId).catch(() => response.destroy());
  });

  server.on('upgrade', (request: IncomingMessage, stream: Duplex, head: Buffer) => {
    stream.on('error', () => stream.destroy());
    if (new URL(request.url || '/', 'http://localhost').pathname !== `/${SOCKET_PATH}`) {
      stream.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      return;
    }

    const socket = acceptSocket(request, stream, head, WIRE_PROTOCOL);
    if (!socket) return;
    const client: Client = { socket, request };
    socket.onMessage = (text) => {
      void handleMessage(client, text);
    };
    socket.onClose = () => handleDisconnect(client);
    clients.add(client);
    streams.add(stream);
    stream.on('close', () => streams.delete(stream));
  });

  await listen(server, port, host);
  const { port: ownPort } = server.address() as AddressInfo;

  return {
    url: `http://${host.includes(':') ? `[${host}]` : host}:${ownPort}/`,
    dropConnections: () => streams.forEach((stream) => stream.destroy()),
    close: () => new Promise((resolve) => {
      server.close(() => resolve());
      streams.forEach((stream) => stream.destroy());
      server.closeAllConnections();
    }),
  };

  async function handleMessage(client: Client, text: string) {
    let frame: RequestFrame;
    try {
      frame = JSON.parse(text) as RequestFrame;
      if (!isRequestFrame(frame)) throw new Error('Not a request');
    } catch {
      client.socket.close();
      return;
    }

    try {
      // An answer that is ready goes out before any later event, whose number follows the one in it
      const result = callMethod(client, frame);
      send(client, { id: frame.id, result: result instanceof Promise ? await result : result });
    } catch (err) {
      // eslint-disable-next-line no-console
      if (!isProtocolError(err)) console.error(err);
      send(client, { id: frame.id, error: buildErrorInfo(err) });
    }
  }

  function callMethod(client: Client, { method, args }: RequestFrame): unknown {
    if (Object.hasOwn(sessionMethods, method)) {
      const run = sessionMethods[method as keyof SessionMethods] as (client: Client, query: unknown) => unknown;
      return run(client, args[0]);
    }

    const [portName, name] = method.split('.');
    const names: readonly string[] | undefined = Object.hasOwn(REMOTE_METHODS, portName)
      ? REMOTE_METHODS[portName as keyof RemotePorts] : undefined;
    if (!names?.includes(name)) throw new ProtocolError({ code: 'UNSUPPORTED', message: `Unknown method ${method}` });
    if (!client.ports) throw new ProtocolError({ code: 'UNAUTHORIZED' });
    const methods = client.ports[portName as keyof RemotePorts] as unknown as Record<string, AnyMethod>;
    return methods[name](...args);
  }

  function checkCode(query: unknown) {
    const { phone: rawPhone, code } = readObject(query);
    const phone = normalizePhone(readString(rawPhone, 'phone'));
    store.checkLoginCode(phone, readString(code, 'code'));
    return phone;
  }

  function signIn(client: Client, userId: string): SignedIn {
    const user = store.users.get(userId)!;
    const { headers, socket } = client.request;
    const { token, session } = store.createSession(user, {
      userAgent: headers['user-agent'] ?? '', ip: socket.remoteAddress,
    });
    openSession(client, session);
    return { token, seq: user.seq };
  }

  function openSession(client: Client, session: StoredSession) {
    session.activeAt = getNow();
    client.session = session;
    client.ports = createPorts({
      store, user: store.users.get(session.userId)!, sessionId: session.id, endSessions,
    });
  }

  function endSessions(ids: string[]) {
    ids.forEach((id) => {
      store.sessions.delete(id);
      clients.forEach(({ session, socket }) => {
        if (session?.id === id) socket.close(CLOSE_SESSION_ENDED);
      });
    });
  }

  function handleDisconnect(client: Client) {
    clients.delete(client);
    const userId = client.session?.userId;
    if (!userId || [...clients].some(({ session }) => session?.userId === userId)) return;
    setPresence(store, store.users.get(userId)!, false);
  }
}

// Only the app that a send came from learns its client id
function buildEventFrame(event: EventFrame | LoggedEvent, sessionId: string): EventFrame {
  const { seq, updates, origin } = event as LoggedEvent;
  if (origin?.sessionId !== sessionId) return { seq, updates };
  return {
    seq,
    updates: updates.map((update) => (
      update.type === 'message.new' ? { ...update, clientId: origin.clientId } : update
    )),
  };
}

function isRequestFrame({ id, method, args }: RequestFrame) {
  return Number.isInteger(id) && typeof method === 'string' && Array.isArray(args);
}

function buildErrorInfo(err: unknown): ProtocolErrorInfo {
  if (!isProtocolError(err)) return { code: 'INTERNAL' };
  return {
    code: err.code, message: err.message, field: err.field, retryAfter: err.retryAfter,
  };
}

function send({ socket }: Client, frame: ServerFrame) {
  socket.send(JSON.stringify(frame));
}

function listen(server: Server, port: number, host: string) {
  return new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });
}
