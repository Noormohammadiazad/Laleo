// SPDX-License-Identifier: GPL-3.0-only

import type { ProtocolUpdate, WalletPort } from '@laleo/protocol';
import { runConformance } from '@laleo/protocol/testkit';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { createMemoryAdapter, MEMORY_AUTH_CODE, MEMORY_PHONE_NUMBERS } from './index';

const ASSETS_DIR = join(import.meta.dirname, 'assets');
const EPOCH = 1_800_000_000;
const TIMEOUT_MS = 30_000;

// Node has no `fetch` for module-relative files, so assets are read from disk by name
async function loadAsset(url: URL) {
  const buffer = await readFile(join(ASSETS_DIR, basename(url.pathname)));
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
}

describe('memory adapter', () => {
  const orderings = ['sequence', 'timestamp', 'timeline'] as const;

  // Side by side, since most of the time goes to the delays of the adapter
  it.concurrent.each(orderings)('passes the conformance suite with the %s ordering', async (ordering) => {
    const results = await runConformance({
      createAdapter: () => createMemoryAdapter({ epoch: EPOCH, loadAsset, ordering }),
      signIn: async ({ adapter }) => {
        await adapter.auth.start('phone');
        await adapter.auth.submitPhone(MEMORY_PHONE_NUMBERS.direct);
        await adapter.auth.submitCode(MEMORY_AUTH_CODE);
      },
    });

    expect(results.filter(({ error }) => error)).toEqual([]);
  }, TIMEOUT_MS);
});

describe('memory wallet and checkout', () => {
  async function startAdapter() {
    const adapter = createMemoryAdapter({ epoch: EPOCH, loadAsset });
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
      session: 'fixture-session',
    });
    return { adapter, updates, wallet: adapter.wallet!, payments: adapter.payments! };
  }

  async function getAvailable(wallet: WalletPort, assetId: string) {
    return (await wallet.balances()).find(({ asset }) => asset.id === assetId)!.available;
  }

  it('settles an invoice the user pays, and one the user is paid', async () => {
    const { adapter, updates, wallet } = await startAdapter();
    const request = (await wallet.parse('lightning:lnfix12500nabc'))!;
    expect(request).toMatchObject({ rail: 'invoice', amount: 2500n });

    const before = await getAvailable(wallet, request.asset.id);
    const sent = await wallet.send(request, { amount: 0n });
    expect(sent).toMatchObject({ status: 'completed', amount: 2500n, fee: 25n });
    expect(await getAvailable(wallet, request.asset.id)).toBe(before - 2525n);

    const target = await wallet.receive({ asset: request.asset.id, rail: 'invoice', amount: 700n });
    adapter.runEvent('walletSettle');
    const incoming = updates.findLast((update) => update.type === 'wallet.transaction');
    expect(incoming).toMatchObject({ transaction: { isIncoming: true, amount: 700n, receiveId: target.id } });
  });

  it('issues a token that can be claimed only once', async () => {
    const { wallet } = await startAdapter();
    const [ecash] = (await wallet.balances()).filter(({ rails }) => rails.includes('token'));
    const issued = await wallet.issueToken!({ asset: ecash.asset.id, amount: 1000n });
    expect(await getAvailable(wallet, ecash.asset.id)).toBe(ecash.available - 1000n);

    const request = (await wallet.parse(issued.token))!;
    await wallet.send(request, { amount: request.amount! });
    expect(await getAvailable(wallet, ecash.asset.id)).toBe(ecash.available);
    await expect(wallet.send(request, { amount: request.amount! })).rejects.toMatchObject({ code: 'INVALID' });
  });

  it('keeps an address transfer pending until it confirms, and refuses one past the balance', async () => {
    const { adapter, wallet } = await startAdapter();
    const request = (await wallet.parse(`0x${'1'.repeat(40)}`))!;
    const quote = await wallet.quote(request, 1_000_000n);
    expect(quote.total).toBe(1_000_000n + quote.fee!);

    const sent = await wallet.send(request, { amount: 1_000_000n });
    expect(sent.status).toBe('pending');
    adapter.runEvent('walletSettle');
    const { items } = await wallet.history({ asset: request.asset.id, limit: 1 });
    expect(items[0]).toMatchObject({ id: sent.id, status: 'completed' });

    await expect(wallet.send(request, { amount: 10n ** 12n })).rejects.toMatchObject({ code: 'INSUFFICIENT_FUNDS' });
  });

  it('reads names and payment URIs, and leaves out disabled parts of the wallet', async () => {
    const { wallet } = await startAdapter();
    const byName = await wallet.parse('alex@laleo.test');
    expect(byName).toMatchObject({ rail: 'address', payee: { name: 'alex@laleo.test', peer: { kind: 'user' } } });
    expect(await wallet.owners!([byName!.target])).toEqual({ [byName!.target]: byName!.payee!.peer });
    expect(await wallet.parse(`testcoin:${byName!.target}?amount=1.5&memo=Tea`))
      .toMatchObject({ target: byName!.target, amount: 1_500_000_000_000n, memo: 'Tea' });

    const plain = createMemoryAdapter({
      disabledCapabilities: ['wallet.collectibles', 'wallet.backup', 'wallet.keyRotation', 'wallet.multiWallet',
        'wallet.connections'],
    });
    expect(plain.manifest.capabilities.wallet).not.toHaveProperty('collectibles');
    expect(plain.wallet!.connections).toBeUndefined();
    expect(plain.wallet!.collectibles).toBeUndefined();
    expect(plain.wallet!.keys).toMatchObject({ recoveryPhrase: expect.any(Function), rotation: undefined });
  });

  it('moves a collectible to the gifts and back, and saves the card without items that left', async () => {
    const { wallet } = await startAdapter();
    const { collectibles, card } = wallet;
    const [item] = (await collectibles!.list({ limit: 10 })).items;
    const placement = {
      x: 50, y: 50, width: 20, height: 30, rotation: 0,
    };
    const saved = await card!.save!({ stickers: [{ collectibleId: item.id, placement }], backgroundId: item.id });
    expect(saved).toMatchObject({ backgroundId: item.id, stickers: [{ placement }] });

    await collectibles!.toGifts!.move({ collectibleId: item.id });
    expect((await collectibles!.list({ limit: 10 })).items).not.toContainEqual(item);
    expect(await card!.get({ kind: 'user', id: '100' })).toMatchObject({ stickers: [], backgroundId: undefined });
    await collectibles!.fromGifts!.move({ giftId: item.id });
    expect((await collectibles!.list({ limit: 1 })).items).toEqual([item]);
  });

  it('connects apps by link, and makes a link of its own', async () => {
    const { connections } = (await startAdapter()).wallet;
    const proposal = await connections!.open('testconnect:podfan');
    expect(proposal).toMatchObject({ app: { name: 'Podfan' }, allowance: { period: 'month' } });
    expect(await connections!.respond({ proposalId: proposal.id, isApproved: false })).toBeUndefined();
    await expect(connections!.respond({ proposalId: proposal.id, isApproved: true }))
      .rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(connections!.open('testconnect:expired')).rejects.toMatchObject({ code: 'EXPIRED' });
    await expect(connections!.open('testconnect:nobody')).rejects.toMatchObject({ code: 'INVALID' });

    const { connection, uri } = await connections!.issue!({ name: 'Zap Clock' });
    expect(uri).toMatch(/^testconnect:/);
    expect(await connections!.list()).toContainEqual(connection);
    await connections!.disconnect({ connectionId: connection.id });
    expect(await connections!.list()).not.toContainEqual(connection);
  });

  it('answers the requests of a connected app once, and pays the approved one', async () => {
    const { adapter, wallet, updates } = await startAdapter();
    const { connections } = wallet;
    const { id: dollarId } = (await wallet.balances()).find(({ asset }) => asset.symbol === 'tUSD')!.asset;
    const before = await getAvailable(wallet, dollarId);

    adapter.runEvent('walletAppRequest');
    const [payment] = await connections!.requests();
    expect(updates).toContainEqual({ type: 'wallet.request', request: payment });
    await connections!.respondToRequest({ requestId: payment.id, isApproved: true });
    expect(await getAvailable(wallet, dollarId)).toBe(before - 2_530_000n);
    await expect(connections!.respondToRequest({ requestId: payment.id, isApproved: true }))
      .rejects.toMatchObject({ code: 'NOT_FOUND' });

    adapter.runEvent('walletAppSignature');
    const [locked] = await connections!.requests();
    expect(locked.content).toBeUndefined();
    expect((await connections!.unlockRequest!({ requestId: locked.id })).content).toMatchObject({ type: 'signature' });
    adapter.runEvent('walletAppAnswer');
    expect(await connections!.requests()).toEqual([]);
  });

  it('rotates keys in two steps, and keeps a replaced wallet on the device', async () => {
    const { wallet, updates } = await startAdapter();
    const { keys } = wallet;
    const former = (await wallet.state!()).id!;
    const words = await keys!.rotation!.prepare({});
    expect(await keys!.recoveryPhrase!({})).not.toEqual(words);
    await keys!.rotation!.confirm({});
    expect(await keys!.recoveryPhrase!({})).toEqual(words);

    const replaced = await keys!.replace!({ shouldKeepCurrent: true });
    expect(replaced.id).not.toBe(former);
    expect(updates.findLast((update) => update.type === 'wallet.state')).toMatchObject({ state: { id: replaced.id } });
    expect((await keys!.saved!.list()).map(({ id }) => id)).toContain(former);
    expect((await keys!.replace!({ walletId: former })).id).toBe(former);
  });

  it('settles a checkout through its invoice, its card option or the credits balance', async () => {
    const { adapter, updates, wallet, payments } = await startAdapter();
    const checkout = await payments.checkout({ type: 'tier', planId: 'monthly' });
    const invoice = checkout.options.find((option) => option.kind === 'request')!;
    await wallet.send(invoice.request, { amount: 0n });
    expect(updates.findLast((update) => update.type === 'checkout')).toMatchObject({ status: 'paid' });

    const topUp = await payments.checkout({ type: 'credits', optionId: 'credits-100' });
    await expect(payments.tokenizeCard!({
      number: '4242424242424241', expiryMonth: 12, expiryYear: 2099, cvc: '123',
    })).rejects.toMatchObject({ code: 'INVALID', field: 'number' });
    const { token } = await payments.tokenizeCard!({
      number: '4242 4242 4242 4242', expiryMonth: 12, expiryYear: 2099, cvc: '123',
    });
    expect(await payments.pay({ checkoutId: topUp.id, optionId: 'card', cardToken: token })).toBe('paid');
    expect(await adapter.credits!.balance()).toBe(1350n);

    const gift = await payments.checkout({ type: 'gift', giftId: 'gift-rose', recipient: { kind: 'user', id: '1' } });
    expect(await payments.pay({ checkoutId: gift.id, optionId: 'credits' })).toBe('paid');
    expect(await adapter.credits!.balance()).toBe(1300n);
  });
});
