// SPDX-License-Identifier: GPL-3.0-only

import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

// The server side of WebSocket (RFC 6455), as much as JSON text needs: no extensions and no binary messages

const ACCEPT_SUFFIX = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const SUPPORTED_VERSION = '13';
const KEY_BYTES = 16;
const MAX_MESSAGE_BYTES = 1024 * 1024;
const MAX_CONTROL_BYTES = 125;
// A client that does not read what it is sent is dropped
const MAX_BUFFERED_BYTES = 8 * 1024 * 1024;
const PING_INTERVAL_MS = 30_000;
const CLOSE_TIMEOUT_MS = 2000;

const OPCODE = {
  continuation: 0x0, text: 0x1, binary: 0x2, close: 0x8, ping: 0x9, pong: 0xa,
} as const;
const FIN_BIT = 0x80;
const RESERVED_BITS = 0x70;
const OPCODE_BITS = 0x0f;
const MASK_BIT = 0x80;
const LENGTH_BITS = 0x7f;
// Lengths past 125 follow the header in 2 or 8 bytes
const LENGTH_16 = 126;
const LENGTH_64 = 127;
const MAX_LENGTH_16 = 0xffff;
const MASK_SIZE = 4;
const CLOSE_CODE = {
  normal: 1000, protocolError: 1002, unsupported: 1003, invalidText: 1007, tooBig: 1009,
} as const;

export class ServerSocket {
  onMessage?: (text: string) => void;

  // Called once, however the socket ended
  onClose?: () => void;

  private buffer: Buffer = Buffer.alloc(0);

  private fragments: Buffer[] = [];

  private isOpen = true;

  private isAlive = true;

  private readonly pingTimer: NodeJS.Timeout;

  constructor(private readonly stream: Duplex) {
    stream.on('data', (chunk: Buffer) => this.handleData(chunk));
    stream.on('close', () => this.handleEnd());
    stream.on('error', () => stream.destroy());
    this.pingTimer = setInterval(() => this.checkClient(), PING_INTERVAL_MS);
    this.pingTimer.unref();
  }

  send(text: string) {
    this.write(OPCODE.text, Buffer.from(text));
  }

  close(code: number = CLOSE_CODE.normal) {
    if (!this.isOpen) return;
    const payload = Buffer.alloc(2);
    payload.writeUInt16BE(code);
    this.write(OPCODE.close, payload);
    this.isOpen = false;
    this.stream.end();
    setTimeout(() => this.stream.destroy(), CLOSE_TIMEOUT_MS).unref();
  }

  private handleData(chunk: Buffer) {
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk;
    while (this.isOpen && this.readFrame());
  }

  private readFrame() {
    const { buffer } = this;
    if (buffer.length < 2) return false;

    const isFinal = Boolean(buffer[0] & FIN_BIT);
    const opcode = buffer[0] & OPCODE_BITS;
    // Clients mask everything they send, so that no proxy takes it for something else
    if (buffer[0] & RESERVED_BITS || !(buffer[1] & MASK_BIT)) return this.fail(CLOSE_CODE.protocolError);

    let length = buffer[1] & LENGTH_BITS;
    let offset = 2;
    if (length === LENGTH_16) {
      offset += 2;
      if (buffer.length < offset) return false;
      length = buffer.readUInt16BE(2);
    } else if (length === LENGTH_64) {
      offset += 8;
      if (buffer.length < offset) return false;
      const longLength = buffer.readBigUInt64BE(2);
      if (longLength > BigInt(MAX_MESSAGE_BYTES)) return this.fail(CLOSE_CODE.tooBig);
      length = Number(longLength);
    }
    if (length > MAX_MESSAGE_BYTES) return this.fail(CLOSE_CODE.tooBig);

    const end = offset + MASK_SIZE + length;
    if (buffer.length < end) return false;
    const mask = buffer.subarray(offset, offset + MASK_SIZE);
    const payload = Buffer.from(buffer.subarray(offset + MASK_SIZE, end));
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % MASK_SIZE];
    this.buffer = buffer.subarray(end);
    this.isAlive = true;

    return opcode >= OPCODE.close ? this.handleControl(opcode, payload, isFinal)
      : this.handlePart(opcode, payload, isFinal);
  }

  private handleControl(opcode: number, payload: Buffer, isFinal: boolean) {
    if (!isFinal || payload.length > MAX_CONTROL_BYTES) return this.fail(CLOSE_CODE.protocolError);

    switch (opcode) {
      case OPCODE.close:
        this.close();
        return false;
      case OPCODE.ping:
        this.write(OPCODE.pong, payload);
        return true;
      case OPCODE.pong:
        return true;
      default:
        return this.fail(CLOSE_CODE.protocolError);
    }
  }

  // A message may come in several frames, all but the first of them continuations
  private handlePart(opcode: number, payload: Buffer, isFinal: boolean) {
    if (opcode === OPCODE.binary) return this.fail(CLOSE_CODE.unsupported);
    if ((opcode === OPCODE.continuation) !== (this.fragments.length > 0)) return this.fail(CLOSE_CODE.protocolError);

    this.fragments.push(payload);
    if (this.fragments.reduce((total, { length }) => total + length, 0) > MAX_MESSAGE_BYTES) {
      return this.fail(CLOSE_CODE.tooBig);
    }
    if (!isFinal) return true;

    const message = Buffer.concat(this.fragments);
    this.fragments = [];
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(message);
    } catch {
      return this.fail(CLOSE_CODE.invalidText);
    }
    this.onMessage?.(text);
    return true;
  }

  private fail(code: number) {
    this.close(code);
    return false;
  }

  private write(opcode: number, payload: Buffer) {
    if (!this.isOpen || this.stream.destroyed) return;
    if (this.stream.writableLength > MAX_BUFFERED_BYTES) {
      this.stream.destroy();
      return;
    }

    this.stream.write(Buffer.concat([buildHeader(opcode, payload.length), payload]));
  }

  private checkClient() {
    if (!this.isAlive) {
      this.stream.destroy();
      return;
    }
    this.isAlive = false;
    this.write(OPCODE.ping, Buffer.alloc(0));
  }

  private handleEnd() {
    this.isOpen = false;
    clearInterval(this.pingTimer);
    this.onClose?.();
  }
}

// Answers the opening handshake, or refuses it and returns nothing
export function acceptSocket({ headers, method }: IncomingMessage, stream: Duplex, head: Buffer, protocol: string) {
  const key = headers['sec-websocket-key'];
  const protocols = headers['sec-websocket-protocol']?.split(',').map((name) => name.trim()) || [];
  const isValid = method === 'GET' && headers.upgrade?.toLowerCase() === 'websocket'
    && headers['sec-websocket-version'] === SUPPORTED_VERSION && protocols.includes(protocol)
    && key !== undefined && Buffer.from(key, 'base64').length === KEY_BYTES;
  if (!isValid) {
    stream.end(`HTTP/1.1 400 Bad Request\r\nConnection: close\r\nSec-WebSocket-Version: ${SUPPORTED_VERSION}\r\n\r\n`);
    return undefined;
  }

  const accept = createHash('sha1').update(`${key}${ACCEPT_SUFFIX}`).digest('base64');
  stream.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade',
    `Sec-WebSocket-Accept: ${accept}`, `Sec-WebSocket-Protocol: ${protocol}`, '', ''].join('\r\n'));
  // Data that arrived together with the handshake
  if (head.length) stream.unshift(head);
  return new ServerSocket(stream);
}

function buildHeader(opcode: number, length: number) {
  const first = FIN_BIT | opcode;
  if (length < LENGTH_16) return Buffer.from([first, length]);
  if (length <= MAX_LENGTH_16) {
    const header = Buffer.from([first, LENGTH_16, 0, 0]);
    header.writeUInt16BE(length, 2);
    return header;
  }
  const header = Buffer.alloc(10);
  header[0] = first;
  header[1] = LENGTH_64;
  header.writeBigUInt64BE(BigInt(length), 2);
  return header;
}
