// SPDX-License-Identifier: GPL-3.0-only

import type { AdapterContext, NamespacedStore } from '../adapter';
import type { Limit } from '../manifest';
import type { FileMedia } from '../media';
import type { PeerRef } from '../refs';
import type { ProtocolUpdate } from '../updates';
import type { WalletCapability, WalletPort } from '../wallet';
import type { Check, ConformanceHarness, ConformanceOptions } from './helpers';

import { findManifestMismatches } from '../adapter';
import { isProtocolError } from '../errors';
import { isCompatibleProtocolVersion } from '../version';
import { FAMILY_CHECKS } from './families';
import {
  assert, assertAmount, assertAsset, assertNewestFirst, assertSendersPresent, findChatWithHistory, getPeerKey,
  PAGE_SIZE, pause,
} from './helpers';

export type { ConformanceHarness, ConformanceOptions } from './helpers';

// Conformance checks every adapter must pass (gate G-CONF). They need no test framework: `runConformance` reports
// each check's outcome, and the caller asserts that none failed.

export type ConformanceResult = {
  name: string;
  error?: string;
};

const MAX_LIST_PAGES = 100;
const RANGE_END = 15;
const WALLET_STATE_STATUSES = ['provisioning', 'ready', 'unavailable'];
const WALLET_STATUSES = ['pending', 'completed', 'failed', 'expired'];

const CHECKS: Check[] = [
  { name: 'manifest declares a compatible version, its ports and its links', run: checkManifest },
  { name: 'start is followed by an auth update, and sign-in reaches ready', run: checkAuth },
  { name: 'account.self returns a user whose plain handle resolves to them', run: checkSelf },
  { name: 'chat list pages are disjoint and carry every peer they reference', run: checkChatList },
  { name: 'history windows are ordered, disjoint and complete', run: checkHistory },
  { name: 'search returns ordered, disjoint windows of matching messages', run: checkSearch },
  { name: 'unknown chats are rejected with NOT_FOUND', run: checkUnknownChat },
  { name: 'a send is echoed exactly once with its client id', run: checkSend },
  { name: 'media ranges return the requested bytes', run: checkMediaRange },
  { name: 'wallet balances, history and receive targets are well-formed and parse back', run: checkWallet },
  { name: 'wallet collectibles, phrases and cards are well-formed', run: checkWalletParts },
  { name: 'wallet connections and app requests are well-formed and end when told to', run: checkWalletConnections },
  { name: 'checkouts offer well-formed settlement options', run: checkCheckout },
  ...FAMILY_CHECKS,
  { name: 'stop aborts the context and can be repeated', run: checkStop },
];

export async function runConformance(options: ConformanceOptions): Promise<ConformanceResult[]> {
  const results: ConformanceResult[] = [];

  for (const check of CHECKS) {
    const harness = await startHarness(options);
    try {
      if (check.run !== checkAuth && check.run !== checkManifest) await signInIfNeeded(harness, options);
      await check.run(harness, options);
      results.push({ name: check.name });
    } catch (err) {
      results.push({ name: check.name, error: err instanceof Error ? err.message : String(err) });
    } finally {
      await harness.adapter.stop('shutdown');
    }
  }

  return results;
}

async function startHarness(options: ConformanceOptions): Promise<ConformanceHarness> {
  const adapter = options.createAdapter();
  const updates: ProtocolUpdate[] = [];
  const abortController = new AbortController();
  const context: AdapterContext = {
    emit: (update) => {
      updates.push(...(Array.isArray(update) ? update : [update]));
    },
    storage: createMemoryStore(),
    bridge: { call: () => Promise.reject(new Error('No main thread in conformance runs')) },
    clock: { setServerOffset: () => undefined },
    log: {
      debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined,
    },
    signal: abortController.signal,
  };

  await adapter.start(context);
  return {
    adapter, updates, context, abortController,
  };
}

async function signInIfNeeded(harness: ConformanceHarness, options: ConformanceOptions) {
  if (getAuthState(harness) === 'ready') return;
  if (!options.signIn) throw new Error('The adapter needs sign-in, but no `signIn` option was given');

  await options.signIn(harness);
  assert(getAuthState(harness) === 'ready', 'Sign-in did not reach the ready state');
}

function getAuthState(harness: ConformanceHarness) {
  const authUpdates = harness.updates.filter((update) => update.type === 'auth');
  return authUpdates[authUpdates.length - 1]?.state;
}

function checkManifest({ adapter }: ConformanceHarness) {
  const { manifest } = adapter;
  assert(isCompatibleProtocolVersion(manifest.protocolVersion), `Incompatible version ${manifest.protocolVersion}`);
  assert(['sequence', 'timestamp', 'timeline'].includes(manifest.ordering), `Unknown ordering ${manifest.ordering}`);
  assert(manifest.capabilities.auth.methods.length > 0 || manifest.capabilities.auth.isHeadless,
    'Auth declares no method');

  const mismatches = findManifestMismatches(adapter);
  assert(!mismatches.length, `The manifest and the adapter disagree: ${mismatches.join('; ')}`);
  if (adapter.wallet) assertWalletParts(manifest.capabilities.wallet!, adapter.wallet);
  assert(/^https?:\/\/[^/]+\/(.*\/)?$/.test(manifest.links.webPrefix),
    'links.webPrefix must be an absolute http(s) URL ending in "/"');
  const { handles } = manifest;
  assert(isValidPattern(handles.pattern), 'handles.pattern must be a valid regular expression');
  assert(handles.minLength >= 1 && handles.minLength <= handles.maxLength,
    'handles.minLength must be at least 1 and at most maxLength');
  [manifest.capabilities.messaging.maxLength, ...Object.values(manifest.limits ?? {})].forEach(assertLimit);
  if (manifest.capabilities.credits) assertAsset(manifest.capabilities.credits.asset);
  const specialPeerIds = Object.values(manifest.specialPeers ?? {}).map(({ id }) => id);
  assert(new Set(specialPeerIds).size === specialPeerIds.length, 'Each special peer must be a different user');

  return Promise.resolve();
}

function assertLimit(limit: Limit) {
  const { base, tiers } = typeof limit === 'number' ? { base: limit, tiers: {} } : limit;
  assert(Number.isInteger(base) && base >= 0, `Limit ${base} must be a non-negative integer`);
  Object.entries(tiers).forEach(([tierId, value]) => {
    assert(Number.isInteger(value) && value >= base, `Tier \`${tierId}\` lowers a limit from ${base} to ${value}`);
  });
}

async function checkAuth(harness: ConformanceHarness, options: ConformanceOptions) {
  assert(getAuthState(harness) !== undefined, 'No auth update after start');
  await signInIfNeeded(harness, options);
}

async function checkSelf({ adapter }: ConformanceHarness) {
  const { user } = await adapter.account.self();
  assert(user.ref.kind === 'user' && Boolean(user.ref.id), 'The current user has no user ref');

  const handle = user.handles?.find(({ kind }) => kind !== 'domain');
  if (!handle) return;

  const resolved = await adapter.peers.resolve(handle.value.toUpperCase());
  assert(resolved?.peer.kind === 'user' && resolved.peer.id === user.ref.id,
    'The current user\'s handle does not resolve to them, ignoring case');
  assert(await adapter.peers.resolve('laleo-conformance-unknown-handle') === undefined, 'An unknown handle resolved');
}

async function checkChatList({ adapter }: ConformanceHarness) {
  for (const isArchived of [false, true]) {
    const seen = new Set<string>();
    let cursor: string | undefined;
    let pageIndex = 0;
    do {
      const page = await adapter.chats.list({ isArchived, cursor, limit: PAGE_SIZE });
      assert(pageIndex === 0 || !page.pinned, 'Pinned chats were returned after the first page');
      assert(page.items.length <= PAGE_SIZE, 'A chat list page exceeds its limit');

      const chatKeys = new Set(page.chats?.map(({ ref }) => getPeerKey(ref)));
      const userKeys = new Set(page.users?.map(({ ref }) => getPeerKey(ref)));
      [...(page.pinned || []), ...page.items].forEach((entry) => {
        const key = getPeerKey(entry.chat);
        assert(!seen.has(key), `Chat ${key} appears twice in the list`);
        seen.add(key);
        assert(chatKeys.has(key), `Chat ${key} is listed without its chat object`);
        if (entry.chat.kind === 'user') assert(userKeys.has(key), `Direct chat ${key} is listed without its user`);

        const sender = entry.lastMessage?.sender;
        if (sender) {
          const senderKey = getPeerKey(sender);
          assert(userKeys.has(senderKey) || chatKeys.has(senderKey), `Sender ${senderKey} is missing from the page`);
        }
      });

      cursor = page.next;
      pageIndex++;
    } while (cursor && pageIndex < MAX_LIST_PAGES);
  }
}

async function checkHistory({ adapter }: ConformanceHarness, options: ConformanceOptions) {
  const chat = options.historyChat || await findChatWithHistory(adapter);
  const { ordering } = adapter.manifest;

  const latest = await adapter.messages.history({ chat, direction: 'older', limit: PAGE_SIZE });
  assertNewestFirst(latest, ordering);
  assertSendersPresent(latest);
  assert(latest.items.length > 0, 'The history chat has no messages');

  const oldestId = latest.items[latest.items.length - 1].ref.id;
  const older = await adapter.messages.history({
    chat, anchor: oldestId, direction: 'older', limit: PAGE_SIZE,
  });
  assertNewestFirst(older, ordering);
  const latestIds = new Set(latest.items.map(({ ref }) => ref.id));
  assert(older.items.every(({ ref }) => !latestIds.has(ref.id)), 'An older window overlaps the newer one');

  if (!older.items.length) return;

  const anchor = older.items[0].ref.id;
  const newer = await adapter.messages.history({
    chat, anchor, direction: 'newer', isAnchorIncluded: true, limit: 2,
  });
  assert(newer.items.some(({ ref }) => ref.id === anchor), 'A newer window with `isAnchorIncluded` lacks its anchor');
  assert(newer.items.some(({ ref }) => ref.id === oldestId), 'A newer window skips the next message');

  const byIds = await adapter.messages.byIds(chat, [anchor, oldestId]);
  assert(byIds.items.length === 2, 'byIds did not return both requested messages');
}

async function checkSearch({ adapter }: ConformanceHarness, options: ConformanceOptions) {
  const { search, manifest: { ordering } } = adapter;
  if (!search) return;

  const chat = options.historyChat || await findChatWithHistory(adapter);
  const history = await adapter.messages.history({ chat, direction: 'older', limit: 100 });
  const text = history.items.find((message) => message.text?.text)?.text?.text;
  if (!text) return;

  const query = { chat, text: text.toUpperCase(), direction: 'older', limit: 1 } as const;
  const latest = await search.messages(query);
  assert(latest.items.length === 1 && Boolean(latest.items[0].text?.text.includes(text)),
    'A search for the text of a message, ignoring case, did not find it');
  assertSendersPresent(latest);

  const older = await search.messages({ ...query, anchor: latest.items[0].ref.id, limit: PAGE_SIZE });
  assertNewestFirst(older, ordering);
  assert(older.items.every(({ ref }) => ref.id !== latest.items[0].ref.id), 'An older search window has its anchor');

  const oldest = await search.messages({ ...query, direction: 'newer' });
  const expectedOldest = older.items[older.items.length - 1] || latest.items[0];
  assert(older.items.length === PAGE_SIZE || oldest.items[0]?.ref.id === expectedOldest.ref.id,
    'A newer search window without an anchor does not start from the oldest match');
}

async function checkUnknownChat({ adapter }: ConformanceHarness) {
  const unknownChat: PeerRef = { kind: 'group', id: 'laleo-conformance-unknown-chat' };
  try {
    await adapter.messages.history({ chat: unknownChat, direction: 'older', limit: 1 });
  } catch (err) {
    assert(isProtocolError(err) && err.code === 'NOT_FOUND', 'An unknown chat was rejected without NOT_FOUND');
    return;
  }

  throw new Error('History of an unknown chat was not rejected');
}

async function checkSend({ adapter, updates }: ConformanceHarness, options: ConformanceOptions) {
  const chat = options.historyChat || await findChatWithHistory(adapter);
  const clientId = 'conformance-client-id';
  const message = await adapter.messages.send({ chat, clientId, draft: { text: { text: 'Conformance' } } });
  assert(message.text?.text === 'Conformance', 'The sent message lost its text');

  await pause();
  const echoes = updates.filter((update) => update.type === 'message.new' && update.clientId === clientId);
  assert(echoes.length === 1, `The send was echoed ${echoes.length} times instead of once`);
}

async function checkMediaRange({ adapter }: ConformanceHarness, options: ConformanceOptions) {
  const chat = options.historyChat || await findChatWithHistory(adapter);
  const page = await adapter.messages.history({ chat, direction: 'older', limit: 100 });
  const media = page.items.map(({ media: item }) => item)
    .find((item) => item !== undefined && 'ref' in item && item.type !== 'photo') as FileMedia | undefined;
  if (!media) return;

  const full = await adapter.media.fetch(media.ref, {});
  const part = await adapter.media.fetch(media.ref, { range: { start: 0, end: RANGE_END } });
  const expectedLength = Math.min(RANGE_END + 1, full.data.size);
  assert(part.data.size === expectedLength, `A range of ${expectedLength} bytes returned ${part.data.size}`);
  assert(part.totalSize === undefined || part.totalSize === full.data.size, 'A range reported a wrong total size');
}

async function checkWallet({ adapter }: ConformanceHarness) {
  const { wallet } = adapter;
  if (!wallet) return;

  const balances = await wallet.balances();
  assert(balances.length > 0, 'The wallet has no balances');
  for (const balance of balances) {
    assertAsset(balance.asset);
    assert(typeof balance.available === 'bigint' && balance.available >= 0n,
      `The balance of ${balance.asset.id} must be a non-negative bigint`);
    assert(balance.rails.length > 0, `${balance.asset.id} names no rail`);
    if (balance.fiatValue) assertAmount(balance.fiatValue);

    for (const rail of balance.rails) {
      if (rail === 'token') continue;

      const target = await wallet.receive({ asset: balance.asset.id, rail });
      assert(target.rail === rail && target.asset.id === balance.asset.id,
        `A ${rail} receive target of ${balance.asset.id} has another rail or asset`);
      const request = await wallet.parse(target.uri || target.target);
      assert(request?.rail === rail && request.asset.id === balance.asset.id,
        `The ${rail} receive target of ${balance.asset.id} does not parse back`);
    }
  }

  const history = await wallet.history({ limit: PAGE_SIZE });
  history.items.forEach((transaction, index) => {
    assertAsset(transaction.asset);
    assert(typeof transaction.amount === 'bigint' && transaction.amount >= 0n,
      `Transaction ${transaction.id} must have a non-negative bigint amount`);
    assert(WALLET_STATUSES.includes(transaction.status), `Transaction ${transaction.id} has an unknown status`);
    const previous = history.items[index - 1];
    assert(!previous || previous.date >= transaction.date, 'Wallet history is not ordered newest first');
  });
  assert(await wallet.parse('laleo-conformance-not-a-payment') === undefined, 'Arbitrary text parsed as a payment');
}

// Reads only: no check moves an item or changes keys
async function checkWalletParts({ adapter }: ConformanceHarness) {
  const { wallet } = adapter;
  if (!wallet) return;

  const state = await wallet.state?.();
  if (state) {
    assert(WALLET_STATE_STATUSES.includes(state.status), 'The wallet state has an unknown status');
    assert(state.status !== 'ready' || Boolean(state.id), 'A ready wallet has no id');
  }

  const phrase = state?.keys?.canExportPhrase ? await wallet.keys?.recoveryPhrase?.({}) : undefined;
  if (phrase && wallet.keys?.identifyPhrase) {
    assert(await wallet.keys.identifyPhrase(phrase) === state!.id, 'The recovery phrase restores another wallet');
  }

  if (wallet.collectibles) {
    const { items } = await wallet.collectibles.list({ limit: PAGE_SIZE });
    assert(items.length <= PAGE_SIZE, 'A collectibles page exceeds its limit');
    assert(new Set(items.map(({ id }) => id)).size === items.length, 'A collectible is listed twice');
    items.forEach(({ value }) => {
      if (value) assertAmount(value);
    });
  }

  const position = await wallet.staking?.position();
  if (position) {
    const balances = await wallet.balances();
    assert(balances.some(({ asset }) => asset.id === position.asset.id), 'The staked asset is not in the wallet');
    assert(position.available <= position.staked, 'The pool pays out more at once than is staked');
    assert(position.minStake > 0n && position.minUnstake > 0n, 'The smallest stake or withdrawal is not positive');
    assert(position.round.duration > 0, 'The staking round has no duration');
  }

  if (wallet.card) {
    const { user } = await adapter.account.self();
    const card = await wallet.card.get(user.ref);
    assert(!card || !state?.id || card.walletId === state.id, 'The own card belongs to another wallet');
    if (card?.balance) assertAmount(card.balance);
  }
}

// Works on connections of its own where the wallet can issue them; those of the user stay as they are
async function checkWalletConnections({ adapter }: ConformanceHarness) {
  const connections = adapter.wallet?.connections;
  if (!connections) return;

  const known = await connections.list();
  assert(new Set(known.map(({ id }) => id)).size === known.length, 'A connection is listed twice');
  known.forEach(({ allowance }) => {
    if (allowance) assertAmount(allowance.amount);
  });

  (await connections.requests()).forEach(({ id, content }) => {
    if (content?.type !== 'payment') return;
    assert(content.payments.length > 0, `App request ${id} pays nobody`);
    content.payments.forEach(({ amount }) => assertAmount(amount));
    if (content.fee) assertAmount(content.fee);
  });

  const linkError = await connections.open('laleo-conformance-not-a-link').then(() => undefined, (err: unknown) => err);
  assert(isProtocolError(linkError) && linkError.code === 'INVALID',
    'Arbitrary text as a connection link must reject with `INVALID`');

  if (!connections.issue) return;

  const { connection, uri } = await connections.issue({ name: 'Conformance' });
  assert(Boolean(uri), 'An issued connection has no link');
  assert((await connections.list()).some(({ id }) => id === connection.id), 'An issued connection is not listed');
  await connections.disconnect({ connectionId: connection.id });
  assert(!(await connections.list()).some(({ id }) => id === connection.id), 'A closed connection is still listed');
}

// A checkout needs something to buy; the plans of `tiers` are the one subject every backend with both can offer
async function checkCheckout({ adapter }: ConformanceHarness) {
  const { payments, tiers } = adapter;
  if (!payments || !tiers) return;

  const { plans } = await tiers.offer();
  if (!plans.length) return;

  plans.forEach(({ price }) => assertAmount(price));
  const checkout = await payments.checkout({ type: 'tier', planId: plans[0].id });
  assertAmount(checkout.price);
  assert(checkout.options.length > 0, 'A checkout offers no settlement option');
  const kinds = adapter.manifest.capabilities.payments!.optionKinds;
  const ids = new Set<string>();
  checkout.options.forEach((option) => {
    assert(!ids.has(option.id), `Settlement option ${option.id} appears twice`);
    ids.add(option.id);
    assert(kinds.includes(option.kind), `Settlement option ${option.id} is of an undeclared kind`);
    if (option.kind === 'balance') assertAmount(option.amount);
    if (option.kind === 'card') assertAmount(option.total);
    if (option.kind === 'request') assertAsset(option.request.asset);
  });
}

async function checkStop({ adapter, abortController, context }: ConformanceHarness) {
  await adapter.stop('reelection');
  abortController.abort();
  assert(context.signal.aborted, 'The context signal is not aborted');
  await adapter.stop('reelection');
}

// Each part of the `wallet` capability needs its member of the port
function assertWalletParts(
  parts: WalletCapability, { keys, collectibles, card, topUp, readMemo, connections, staking }: WalletPort,
) {
  const members: [keyof WalletCapability, unknown][] = [
    ['hasRecoveryPhrase', keys?.recoveryPhrase], ['backup', keys?.setBackup], ['keyRotation', keys?.rotation],
    ['multiWallet', keys?.saved && keys.replace], ['collectibles', collectibles], ['topUp', topUp],
    ['staking', staking], ['privateMemos', readMemo], ['connections', connections],
  ];
  members.forEach(([key, member]) => {
    assert(Boolean(parts[key]) === Boolean(member), `\`wallet.${key}\` and its port member must be declared together`);
  });
  assert(Boolean(parts.profileCard || parts.profileBalance) === Boolean(card),
    '`wallet.profileCard` or `wallet.profileBalance` and `wallet.card` must be declared together');
  assert(Boolean(parts.connections?.canIssue) === Boolean(connections?.issue),
    '`wallet.connections.canIssue` and `connections.issue` must be declared together');
  [...parts.uriSchemes ?? [], ...parts.connections?.uriSchemes ?? []].forEach((scheme) => {
    assert(/^[a-z][a-z0-9+.-]*$/.test(scheme), `\`${scheme}\` is not a lowercase URI scheme`);
  });
}

function createMemoryStore(): NamespacedStore {
  const values = new Map<string, unknown>();
  return {
    get: <T>(key: string) => Promise.resolve(values.get(key) as T | undefined),
    set: (key, value) => {
      values.set(key, value);
      return Promise.resolve();
    },
    delete: (key) => {
      values.delete(key);
      return Promise.resolve();
    },
  };
}

function isValidPattern(pattern: string) {
  try {
    return Boolean(new RegExp(pattern));
  } catch {
    return false;
  }
}
