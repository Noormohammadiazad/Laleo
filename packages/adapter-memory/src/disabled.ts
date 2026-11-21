// SPDX-License-Identifier: GPL-3.0-only

import type {
  AdapterManifest, Capabilities, LaleoAdapter, ProtocolMessage, WalletPort,
} from '@laleo/protocol';
import { CAPABILITY_MEMBERS, CAPABILITY_PORTS, getByPath } from '@laleo/protocol';

import type { World } from './world';

import { getPeerKey } from './world';

// Leaving capabilities out turns the adapter into a backend that never had them: their ports and members are gone,
// and so is the data only they explain

const MESSAGE_FIELDS: Record<string, (keyof ProtocolMessage)[]> = {
  polls: ['poll'],
  todos: ['todo'],
  comments: ['comments'],
  bots: ['buttons', 'keyboard'],
  widgets: ['widget'],
  articles: ['article'],
  reactions: ['reactions'],
  'messaging.linkPreviews': ['linkPreview'],
  summaries: ['summaryLanguage'],
};
// A message made of nothing but these is not a message
const CONTENT_FIELDS: (keyof ProtocolMessage)[] = [
  'text', 'media', 'poll', 'todo', 'article', 'widget', 'event', 'payment', 'walletRequest',
];

export function omitCapabilities(manifest: AdapterManifest, disabled: ReadonlySet<string>): AdapterManifest {
  const capabilities = copyTree(manifest.capabilities);
  disabled.forEach((path) => deleteByPath(capabilities, path));
  return { ...manifest, capabilities };
}

export function omitPorts<T extends LaleoAdapter>(adapter: T): T {
  const { capabilities } = adapter.manifest;
  const trimmed = copyTree(adapter);
  CAPABILITY_PORTS.forEach((port) => {
    if (!capabilities[port]) delete trimmed[port];
  });
  Object.entries(CAPABILITY_MEMBERS).forEach(([key, paths]) => {
    if (!getByPath(capabilities, key)) paths.forEach((path) => deleteByPath(trimmed, path));
  });
  if (trimmed.wallet) trimmed.wallet = omitWalletParts(trimmed.wallet, capabilities);
  return trimmed;
}

export function omitData({ chats, self }: World, disabled: ReadonlySet<string>) {
  if (disabled.has('selfChat')) chats.delete(getPeerKey(self.ref));

  const fields = Object.entries(MESSAGE_FIELDS).flatMap(([key, names]) => (disabled.has(key) ? names : []));
  chats.forEach((record) => {
    if (disabled.has('comments')) record.linkedChat = undefined;
    if (disabled.has('topics')) {
      record.topics = undefined;
      record.chat = { ...record.chat, topics: undefined };
    }
    if (disabled.has('messaging.drafts')) record.drafts = undefined;
    if (disabled.has('groupCalls')) record.chat = { ...record.chat, hasCall: undefined };
    if (disabled.has('statistics')) record.details = { ...record.details, canViewStatistics: undefined };
    if (!fields.length && !disabled.has('topics')) return;

    const { buildMessages } = record;
    record.buildMessages = () => buildMessages()
      .map((message) => ({
        ...message,
        ...Object.fromEntries(fields.map((field) => [field, undefined])),
        thread: disabled.has('topics') && record.chat.ref.kind !== 'user' ? undefined : message.thread,
      }))
      .filter((message) => CONTENT_FIELDS.some((field) => message[field]));
  });
}

function omitWalletParts(wallet: WalletPort, { wallet: parts = {} }: Capabilities): WalletPort {
  const { keys } = wallet;
  const hasKeys = parts.hasRecoveryPhrase || parts.backup || parts.keyRotation || parts.multiWallet;

  return {
    ...wallet,
    readMemo: parts.privateMemos && wallet.readMemo,
    topUp: parts.topUp && wallet.topUp,
    collectibles: parts.collectibles && wallet.collectibles,
    card: parts.profileCard || parts.profileBalance ? wallet.card : undefined,
    connections: parts.connections && wallet.connections,
    staking: parts.staking && wallet.staking,
    keys: hasKeys ? {
      ...keys,
      recoveryPhrase: parts.hasRecoveryPhrase && keys?.recoveryPhrase,
      setBackup: parts.backup && keys?.setBackup,
      rotation: parts.keyRotation && keys?.rotation,
      saved: parts.multiWallet && keys?.saved,
      replace: parts.multiWallet && keys?.replace,
    } : undefined,
  };
}

function deleteByPath(source: object, path: string) {
  const names = path.split('.');
  const name = names.pop()!;
  const owner = names.length ? getByPath(source, names.join('.')) : source;
  if (owner && typeof owner === 'object') delete (owner as Record<string, unknown>)[name];
}

function copyTree<T extends object>(source: T): T {
  return Object.fromEntries(Object.entries(source).map(([key, value]) => [
    key, value && typeof value === 'object' && !Array.isArray(value) ? copyTree(value as object) : value,
  ])) as T;
}
