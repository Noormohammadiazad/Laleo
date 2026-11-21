// SPDX-License-Identifier: GPL-3.0-only

import type { AdapterContext, LaleoAdapter } from '../adapter';
import type { Amount, AssetDescriptor } from '../assets';
import type { Page, ProtocolMessage } from '../entities';
import type { MessageOrdering } from '../manifest';
import type { PeerRef } from '../refs';
import type { ProtocolUpdate } from '../updates';

export type ConformanceHarness = {
  adapter: LaleoAdapter;
  updates: ProtocolUpdate[];
  context: AdapterContext;
  abortController: AbortController;
};

export type ConformanceOptions = {
  createAdapter: () => LaleoAdapter;
  // Takes a started adapter that is not signed in to the `ready` state, for adapters with sign-in screens
  signIn?: (harness: ConformanceHarness) => Promise<void>;
  // A chat with enough history for paging checks; defaults to the first chat with a last message
  historyChat?: PeerRef;
};

export type Check = {
  name: string;
  run: (harness: ConformanceHarness, options: ConformanceOptions) => Promise<void>;
};

export const PAGE_SIZE = 7;
const MAX_ORDINAL = 2 ** 31;
// Wei, the smallest unit in common use, has 18 decimals; anything far past it is a mistake
const MAX_DECIMALS = 36;

export async function findChatWithHistory(adapter: LaleoAdapter) {
  const page = await adapter.chats.list({ limit: PAGE_SIZE });
  const entry = [...(page.pinned || []), ...page.items].find(({ lastMessage }) => lastMessage);
  assert(Boolean(entry), 'No chat has a last message');
  return entry!.chat;
}

export function assertNewestFirst(page: Page<ProtocolMessage>, ordering: MessageOrdering) {
  page.items.forEach((message, index) => {
    const previous = page.items[index - 1];
    if (!previous) return;

    // The pages of a `timeline` backend are the order, whatever the dates say
    assert(ordering === 'timeline' || previous.date >= message.date, 'History is not ordered newest first');
    if (ordering === 'timestamp' && previous.date === message.date) {
      assert(previous.ref.id > message.ref.id, 'Messages of the same second are not ordered by id');
    }
    if (ordering === 'sequence') {
      const id = Number(message.ref.id);
      assert(Number.isInteger(id) && id > 0 && id < MAX_ORDINAL, `Sequence id ${message.ref.id} is out of range`);
      assert(Number(previous.ref.id) > id, 'Sequence ids do not grow with time');
    }
  });
}

export function assertSendersPresent(page: Page<ProtocolMessage>) {
  const keys = new Set([...(page.users || []), ...(page.chats || [])].map(({ ref }) => getPeerKey(ref)));
  page.items.forEach(({ sender }) => {
    if (sender) assert(keys.has(getPeerKey(sender)), `Sender ${getPeerKey(sender)} is missing from the page`);
  });
}

export function assertPeersPresent(
  { peers, users, chats }: { peers: PeerRef[] } & Pick<Page<never>, 'users' | 'chats'>,
) {
  const keys = new Set([...(users || []), ...(chats || [])].map(({ ref }) => getPeerKey(ref)));
  peers.forEach((peer) => assert(keys.has(getPeerKey(peer)), `Peer ${getPeerKey(peer)} is missing from the answer`));
}

export function getPeerKey(ref: PeerRef) {
  return `${ref.kind}:${ref.id}`;
}

export function pause(ms = 0) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export function assertAsset(asset: AssetDescriptor) {
  assert(Boolean(asset.id && asset.symbol), 'An asset lacks its id or symbol');
  assert(Number.isInteger(asset.decimals) && asset.decimals >= 0 && asset.decimals <= MAX_DECIMALS,
    `Asset ${asset.id} has invalid decimals ${asset.decimals}`);
}

export function assertAmount(amount: Amount) {
  assertAsset(amount.asset);
  assert(typeof amount.value === 'bigint', `An amount of ${amount.asset.id} is not a bigint`);
}

export function assert(condition: boolean | undefined, message: string): asserts condition {
  if (!condition) throw new Error(message);
}
