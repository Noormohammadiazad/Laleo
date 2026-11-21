// SPDX-License-Identifier: GPL-3.0-only

// @vitest-environment node

import type { LaleoAdapter, PeerRef, ProtocolUpdate } from '@laleo/protocol';
import { runConformance } from '@laleo/protocol/testkit';
import {
  afterAll, beforeAll, describe, expect, it,
} from 'vitest';

import type { LaleoServer } from './server';

import { createWebSocketAdapter } from './index';
import { startLaleoServer } from './server';

const LOBBY: PeerRef = { kind: 'group', id: 'lobby' };
const HISTORY_LENGTH = 30;
const FILE_SIZE = 1_300_000;
const TIMEOUT_MS = 30_000;
const WAIT_MS = 5000;

const codes = new Map<string, string>();
let server: LaleoServer;

beforeAll(async () => {
  server = await startLaleoServer({
    groups: [{ id: LOBBY.id, title: 'Lobby' }],
    codeRequestLimit: 1000,
    deliverCode: (phone, code) => {
      codes.set(phone, code);
    },
  });
});

afterAll(() => server.close());

// An app on a device of its own
async function startApp(session?: string) {
  const adapter = createWebSocketAdapter({ url: server.url });
  const updates: ProtocolUpdate[] = [];
  await adapter.start({
    emit: (update) => {
      updates.push(...(Array.isArray(update) ? update : [update]));
    },
    storage: { get: () => Promise.resolve(undefined), set: () => Promise.resolve(), delete: () => Promise.resolve() },
    bridge: { call: () => Promise.reject(new Error('No main thread')) },
    clock: { setServerOffset: () => undefined },
    log: console,
    signal: new AbortController().signal,
    session,
  });

  function waitFor<T extends ProtocolUpdate['type']>(
    type: T, isMatch: (update: Extract<ProtocolUpdate, { type: T }>) => boolean = () => true,
  ) {
    return expect.poll(() => updates.findLast((update) => (
      update.type === type && isMatch(update as Extract<ProtocolUpdate, { type: T }>)
    )), { timeout: WAIT_MS, interval: 10 }).toBeDefined();
  }

  return { adapter, updates, waitFor };
}

async function signIn({ auth }: LaleoAdapter, updates: ProtocolUpdate[], phone: string, firstName: string) {
  await auth.start('phone');
  await auth.submitPhone(phone);
  await auth.submitCode(codes.get(phone)!);
  const { step } = updates.findLast((update) => update.type === 'auth')!;
  if (step?.kind === 'registration') await auth.submitRegistration({ firstName });
}

async function startSignedIn(phone: string, firstName: string) {
  const app = await startApp();
  await signIn(app.adapter, app.updates, phone, firstName);
  await app.waitFor('auth', ({ state }) => state === 'ready');
  const { token } = app.updates.findLast((update) => update.type === 'session')!;
  const { user } = await app.adapter.account.self();
  return { ...app, token: token!, user };
}

function createFile() {
  return new Blob([Uint8Array.from({ length: FILE_SIZE }, (_, index) => index % 251)], { type: 'application/zip' });
}

describe('websocket adapter', () => {
  it('passes the conformance suite against a live server', async () => {
    const { adapter } = await startSignedIn('15550100', 'Ana');
    const ref = await adapter.media.upload!(createFile(), { fileName: 'plans.zip' });
    await adapter.messages.send({
      chat: LOBBY,
      clientId: 'file',
      draft: {
        media: {
          type: 'document', ref, fileName: 'plans.zip', size: FILE_SIZE, mimeType: 'application/zip',
        },
      },
    });
    for (let i = 0; i < HISTORY_LENGTH; i++) {
      await adapter.messages.send({ chat: LOBBY, clientId: `seed-${i}`, draft: { text: { text: `Message ${i}` } } });
    }

    const results = await runConformance({
      createAdapter: () => createWebSocketAdapter({ url: server.url }),
      signIn: async (harness) => {
        await signIn(harness.adapter, harness.updates, '15550101', 'Ben');
      },
      historyChat: LOBBY,
    });
    expect(results.filter(({ error }) => error)).toEqual([]);
    await adapter.stop('shutdown');
  }, TIMEOUT_MS);

  it('carries a conversation between two people', async () => {
    const cleo = await startSignedIn('15550102', 'Cleo');
    const dan = await startSignedIn('15550103', 'Dan');

    const sent = await cleo.adapter.messages.send({
      chat: dan.user.ref, clientId: 'hello', draft: { text: { text: 'See https://laleo.test/ @dan' } },
    });
    await dan.waitFor('chat.added', ({ entry }) => entry.chat.id === cleo.user.ref.id);
    await dan.waitFor('message.new', ({ message, clientId }) => (
      message.ref.chat.id === cleo.user.ref.id && !message.isOutgoing && clientId === undefined
    ));
    expect(sent.text!.entities!.map(({ type }) => type)).toEqual(['url', 'mention']);

    await dan.adapter.messages.markRead(cleo.user.ref);
    await cleo.waitFor('read', ({ box, upTo }) => box === 'outbox' && upTo === sent.ref.id);
    await dan.adapter.typing!.send(cleo.user.ref, 'typing');
    await cleo.waitFor('typing', ({ user }) => user.id === dan.user.ref.id);

    const ownMessage = { chat: cleo.user.ref, id: sent.ref.id };
    await expect(dan.adapter.messages.edit!(ownMessage, { text: { text: 'Mine' } }))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    await cleo.adapter.stop('shutdown');
    await dan.waitFor('presence', ({ user, presence }) => user.id === cleo.user.ref.id && presence.state === 'offline');
    await dan.adapter.stop('shutdown');
  });

  it('catches up after the connection breaks, and sends a waiting message once', async () => {
    const eve = await startSignedIn('15550104', 'Eve');
    const finn = await startSignedIn('15550105', 'Finn');

    server.dropConnections();
    await eve.waitFor('connection', ({ state }) => state !== 'ready');
    const message = await eve.adapter.messages.send({
      chat: finn.user.ref, clientId: 'offline', draft: { text: { text: 'Sent while away' } },
    });

    await finn.waitFor('message.new', ({ message: { text } }) => text?.text === 'Sent while away');
    const received = finn.updates.filter((update) => update.type === 'message.new'
      && update.message.text?.text === 'Sent while away');
    expect(received).toHaveLength(1);
    const { items } = await finn.adapter.messages.history({ chat: eve.user.ref, direction: 'older', limit: 10 });
    expect(items.map(({ ref }) => ref.id)).toEqual([message.ref.id]);

    await eve.adapter.stop('shutdown');
    await finn.adapter.stop('shutdown');
  });

  it('restores a session from its token, and ends it from another device', async () => {
    const phone = await startSignedIn('15550106', 'Gia');
    const laptop = await startApp(phone.token);
    await laptop.waitFor('auth', ({ state }) => state === 'ready');
    expect((await laptop.adapter.account.self()).user.firstName).toBe('Gia');
    await laptop.adapter.stop('shutdown');

    const tablet = await startApp();
    await signIn(tablet.adapter, tablet.updates, '15550106', 'Gia');
    await tablet.waitFor('auth', ({ state }) => state === 'ready');
    expect((await tablet.adapter.account.sessions!()).sessions).toHaveLength(2);
    await tablet.adapter.account.endOtherSessions!();
    await phone.waitFor('auth', ({ state }) => state === 'unauthorized');
    await expect(phone.adapter.media.fetch('any', {})).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await phone.adapter.stop('shutdown');
    await tablet.adapter.stop('shutdown');
  });

  it('serves files by range, and only to those who can see them', async () => {
    const hal = await startSignedIn('15550107', 'Hal');
    const ida = await startSignedIn('15550108', 'Ida');
    const file = createFile();
    const progress: number[] = [];
    const ref = await hal.adapter.media.upload!(file, { onProgress: (loaded) => progress.push(loaded) });
    expect(progress.length).toBeGreaterThan(1);
    expect(progress.at(-1)).toBe(FILE_SIZE);

    await expect(ida.adapter.media.fetch(ref, {})).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await hal.adapter.messages.send({
      chat: ida.user.ref,
      clientId: 'file',
      draft: {
        media: {
          type: 'video', ref, width: 640, height: 360, duration: 3, size: 1, mimeType: 'text/html',
        },
      },
    });

    const part = await ida.adapter.media.fetch(ref, { range: { start: 1_000_000, end: 1_000_099 } });
    expect(part.totalSize).toBe(FILE_SIZE);
    expect(await part.data.bytes()).toEqual(await file.slice(1_000_000, 1_000_100).bytes());
    const rest = await ida.adapter.media.fetch(ref, { range: { start: FILE_SIZE - 5 } });
    expect(rest.data.size).toBe(5);
    // Its size and type are those of the upload, whatever the sender says
    const { items: [{ media }] } = await ida.adapter.messages.history({
      chat: hal.user.ref, direction: 'older', limit: 1,
    });
    expect(media).toMatchObject({ size: FILE_SIZE, mimeType: 'application/zip', isStreamable: true });

    await hal.adapter.stop('shutdown');
    await ida.adapter.stop('shutdown');
  });

  it('refuses wrong codes, unknown methods and broken input', async () => {
    const { adapter, updates, waitFor } = await startApp();
    await adapter.auth.start('phone');
    await adapter.auth.submitPhone('12');
    await waitFor('auth', ({ error, step }) => step?.kind === 'phone' && error?.field === 'phone');
    await adapter.auth.submitPhone('15550109');
    await adapter.auth.submitCode('wrong');
    await waitFor('auth', ({ error, step }) => step?.kind === 'code' && error?.code === 'INVALID');
    await expect(adapter.account.self()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(updates.some((update) => update.type === 'session')).toBe(false);

    await signIn(adapter, updates, '15550109', 'Jo');
    await waitFor('auth', ({ state }) => state === 'ready');
    await expect(adapter.messages.history({ chat: LOBBY, direction: 'older', limit: -1 }))
      .rejects.toMatchObject({ code: 'INVALID' });
    await expect(adapter.messages.send({ chat: LOBBY, clientId: 'long', draft: { text: { text: 'a'.repeat(5000) } } }))
      .rejects.toMatchObject({ code: 'INVALID' });
    await adapter.stop('shutdown');
  });
});
