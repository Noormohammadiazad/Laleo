// SPDX-License-Identifier: GPL-3.0-only

import type { ProtocolUpdate } from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type {
  EventFrame, Hello, RequestFrame, ServerFrame, SessionMethods,
} from './wire';

import { WIRE_PROTOCOL } from './wire';

export type ConnectionState = 'connecting' | 'syncing' | 'ready' | 'offline';

type ConnectionOptions = {
  url: URL;
  getToken: () => string | undefined;
  onStateChange: (state: ConnectionState) => void;
  onHello: (hello: Hello) => void;
  onUpdates: (updates: ProtocolUpdate[]) => void;
  // The server does not know the token, or not any more
  onSessionEnd: () => void;
};

type PendingRequest = {
  frame: RequestFrame;
  resolve: (result: unknown) => void;
  reject: (error: unknown) => void;
};

const FIRST_RETRY_MS = 500;
const MAX_RETRY_MS = 30_000;
// Spreads the reconnects of many clients after a restart of the server
const RETRY_JITTER = 0.5;
const OPEN_TIMEOUT_MS = 15_000;
const PING_INTERVAL_MS = 20_000;
const PING_TIMEOUT_MS = 10_000;
const MS_IN_SECOND = 1000;

// One socket to the server, opened again whenever it breaks. Requests wait for a connection, and those without an
// answer are sent once more on the next one: the server recognizes a repeated send by its client id, and other methods
// can safely run twice; a repeated sign-in at worst asks for a new code. After a reconnect, the server first sends the
// events that were missed.
export class Connection {
  private socket?: WebSocket;

  private isReady = false;

  private isStopped = false;

  private lastSeq?: number;

  private lastId = 0;

  private failedAttempts = 0;

  private lastFrameAt = 0;

  private retryTimer?: ReturnType<typeof setTimeout>;

  private openTimer?: ReturnType<typeof setTimeout>;

  private pingTimer?: ReturnType<typeof setInterval>;

  private readonly pending = new Map<number, PendingRequest>();

  constructor(private readonly options: ConnectionOptions) {
    // The browser knows before the next retry is due
    globalThis.addEventListener?.('online', this.reconnectNow);
  }

  open() {
    if (this.isStopped) return;
    this.options.onStateChange('connecting');

    const socket = new WebSocket(this.options.url, WIRE_PROTOCOL);
    this.socket = socket;
    this.openTimer = setTimeout(() => this.handleClose(socket), OPEN_TIMEOUT_MS);
    socket.onopen = () => {
      if (this.socket === socket) void this.greet(socket);
    };
    socket.onmessage = ({ data }) => {
      if (this.socket === socket) this.handleFrame(JSON.parse(data as string) as ServerFrame);
    };
    socket.onclose = () => this.handleClose(socket);
  }

  close() {
    this.isStopped = true;
    globalThis.removeEventListener?.('online', this.reconnectNow);
    this.dropSocket();
    clearTimeout(this.retryTimer);
    this.pending.forEach(({ reject }) => reject(buildNetworkError()));
    this.pending.clear();
  }

  // Follows the events of a session that has just started on this connection
  setSeq(seq: number | undefined) {
    this.lastSeq = seq;
  }

  request<K extends keyof SessionMethods>(method: K, ...args: Parameters<SessionMethods[K]>) {
    return this.call(method, args) as Promise<ReturnType<SessionMethods[K]>>;
  }

  call(method: string, args: unknown[], signal?: AbortSignal) {
    if (this.isStopped) return Promise.reject(buildNetworkError());

    const frame: RequestFrame = { id: ++this.lastId, method, args };
    return new Promise<unknown>((resolve, reject) => {
      this.pending.set(frame.id, { frame, resolve, reject });
      signal?.addEventListener('abort', () => {
        this.pending.delete(frame.id);
        reject(signal.reason as Error);
      }, { once: true });
      if (this.isReady) this.send(frame);
    });
  }

  private async greet(socket: WebSocket) {
    clearTimeout(this.openTimer);
    this.lastFrameAt = Date.now();
    const token = this.options.getToken();
    if (token && this.lastSeq !== undefined) this.options.onStateChange('syncing');

    try {
      const hello = await new Promise<Hello>((resolve, reject) => {
        const frame = { id: ++this.lastId, method: 'hello', args: [{ token, after: this.lastSeq }] };
        this.pending.set(frame.id, { frame, resolve: resolve as (result: unknown) => void, reject });
        this.send(frame);
      });
      if (this.socket !== socket) return;

      this.failedAttempts = 0;
      this.isReady = true;
      hello.missed?.forEach((frame) => this.handleEvents(frame));
      this.lastSeq = hello.seq;
      this.options.onHello(hello);
      this.options.onStateChange('ready');
      this.pending.forEach(({ frame }) => this.send(frame));
      this.pingTimer = setInterval(() => this.checkSocket(socket), PING_INTERVAL_MS);
    } catch (err) {
      if (this.socket !== socket) return;
      if ((err as ProtocolError).code === 'UNAUTHORIZED') {
        this.lastSeq = undefined;
        this.options.onSessionEnd();
      }
      this.handleClose(socket);
    }
  }

  private handleFrame(frame: ServerFrame) {
    this.lastFrameAt = Date.now();
    if (!('id' in frame)) {
      this.handleEvents(frame);
      return;
    }

    const request = this.pending.get(frame.id);
    if (!request) return;
    this.pending.delete(frame.id);
    if (frame.error) {
      request.reject(new ProtocolError(frame.error));
    } else {
      request.resolve(frame.result);
    }
  }

  private handleEvents({ seq, updates }: EventFrame) {
    if (seq !== undefined) this.lastSeq = seq;
    this.options.onUpdates(updates);
  }

  // A network that is gone does not always close its sockets
  private checkSocket(socket: WebSocket) {
    this.request('ping').catch(() => undefined);
    setTimeout(() => {
      if (this.socket === socket && Date.now() - this.lastFrameAt > PING_TIMEOUT_MS) this.handleClose(socket);
    }, PING_TIMEOUT_MS);
  }

  private handleClose(socket: WebSocket) {
    if (this.socket !== socket) return;
    this.dropSocket();
    if (this.isStopped) return;

    this.options.onStateChange(globalThis.navigator?.onLine === false ? 'offline' : 'connecting');
    const delay = Math.min(FIRST_RETRY_MS * 2 ** this.failedAttempts, MAX_RETRY_MS);
    this.failedAttempts++;
    this.retryTimer = setTimeout(() => this.open(), delay * (1 - RETRY_JITTER * Math.random()));
  }

  private dropSocket() {
    const { socket } = this;
    this.socket = undefined;
    this.isReady = false;
    clearTimeout(this.openTimer);
    clearInterval(this.pingTimer);
    this.pending.forEach(({ frame, reject }, id) => {
      // They belong to the socket they were sent on
      if (frame.method !== 'hello' && frame.method !== 'ping') return;
      this.pending.delete(id);
      reject(buildNetworkError());
    });
    if (!socket) return;
    // `onmessage` and `onclose` ignore a socket that is not the current one
    socket.close();
  }

  private readonly reconnectNow = () => {
    if (this.socket || this.isStopped) return;
    clearTimeout(this.retryTimer);
    this.failedAttempts = 0;
    this.open();
  };

  private send(frame: RequestFrame) {
    this.socket?.send(JSON.stringify(frame));
  }
}

export function getClockOffset({ time }: Hello) {
  return Math.round(time - Date.now() / MS_IN_SECOND);
}

function buildNetworkError() {
  return new ProtocolError({ code: 'NETWORK' });
}
