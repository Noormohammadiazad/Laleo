// SPDX-License-Identifier: GPL-3.0-only

import type {
  AdapterContext, AdapterManifest, LaleoAdapter, MessageOrdering, PeerRef, ProtocolChat, ProtocolUpdate, ProtocolUser,
  UserRef,
} from '@laleo/protocol';
import {
  findManifestMismatches, isCompatibleProtocolVersion, PROTOCOL_VERSION, ProtocolError,
} from '@laleo/protocol';

import type { ApiInitialArgs, ApiOnProgress, ApiUpdate, OnApiUpdate } from '../api/types';
import type { ThreadId } from '../types';
import type { NormalizeContext } from './normalize/context';
import type { RuntimeStorage } from './storage';
import { MAIN_THREAD_ID } from '../api/types';

import { setServerTimeOffset } from '../util/serverTime';
import { buildApiChat, buildApiUser, buildPeerLookup } from './normalize/peers';
import { buildApiCapabilities } from './capabilities';
import { PeerIdentityIndex } from './identity';
import { MediaRegistry } from './mediaRegistry';
import { MessageOrderIndex, SCHEDULED_STORAGE_KEY_PREFIX } from './ordering';
import { Outbox } from './outbox';
import { openRuntimeStorage } from './storage';
import { SurrogateIndex } from './surrogates';
import { ThreadIndex } from './threads';
import { applyProtocolUpdate } from './updates';

export type CreateAdapter = () => LaleoAdapter;

export type Runtime = {
  adapter: LaleoAdapter;
  manifest: AdapterManifest;
  context: NormalizeContext;
  storage: RuntimeStorage;
  outbox: Outbox;
  folderIds: SurrogateIndex;
  deliveredFolderIds: number[];
  // Set while the backend creates a folder, until its id is known
  folderCreation?: Promise<void>;
  // The UI pages lists by their last item and adapters by cursors: the cursor that follows an item, by list and item
  cursors: Map<string, string>;
  progressControllers: WeakMap<ApiOnProgress, AbortController>;
  // Peers the UI has received from this runtime, which `deliverPeers` does not send again
  deliveredPeerIds: Set<string>;
  // Set while the user has to enter the code sent to a new recovery address
  recoveryEmailRequest?: { codeLength: number; resolve: (isConfirmed: boolean) => void };
  platform?: string;
  hasPasskeySupport?: boolean;
  // Users signed in on the other account slots of this browser; only a fresh sign-in checks them
  otherAccountIds: string[];
  // The adapter's session token, handed to the UI once sign-in completes
  session?: string;
  isReady?: true;
  emitUpdate: (update: ApiUpdate) => void;
};

const MESSAGE_ORDERINGS: MessageOrdering[] = ['sequence', 'timestamp', 'timeline'];
// Folder ids 0 and 1 are the engine's "All chats" and archive, and it numbers new folders itself, so the backend's ids
// are never taken as they are
const FOLDER_ID_SPACE = {
  directLimit: 0n, hashBase: 2n ** 30n, hashSpan: 2n ** 30n - 1n, storageKey: 'folders',
};

// The worker side of the engine: it owns the adapter and translates between the UI's methods and updates and
// the adapter's ports and updates
export async function startRuntime({
  createAdapter, onUpdate, initialArgs, accountSlot,
}: {
  createAdapter: CreateAdapter;
  onUpdate: OnApiUpdate;
  initialArgs: ApiInitialArgs;
  accountSlot?: number;
}) {
  const adapter = createAdapter();
  validateManifest(adapter);

  const storage = await openRuntimeStorage(accountSlot);
  const identity = new PeerIdentityIndex(storage);
  identity.pinSpecialPeers(adapter.manifest.specialPeers ?? {});
  const outbox = new Outbox(onUpdate);
  const ordering = new MessageOrderIndex(adapter.manifest.ordering, storage, (chat, remap) => {
    const chatId = identity.toEngineId(chat);
    const idMap = Object.fromEntries(remap);
    outbox.remap(chatId, idMap);
    onUpdate({ '@type': 'updateMessageIdsRemap', chatId, idMap });
  });
  // The scheduled list is loaded as a whole each time it opens, so its ids need no remap
  const scheduledOrdering = new MessageOrderIndex(
    adapter.manifest.ordering, storage, undefined, SCHEDULED_STORAGE_KEY_PREFIX,
  );
  const runtime: Runtime = {
    adapter,
    manifest: adapter.manifest,
    context: {
      capabilities: adapter.manifest.capabilities,
      identity,
      ordering,
      scheduledOrdering,
      threads: new ThreadIndex(storage, ordering),
      media: new MediaRegistry(storage),
      supportRef: adapter.manifest.specialPeers?.support,
    },
    storage,
    outbox,
    folderIds: new SurrogateIndex(FOLDER_ID_SPACE, storage),
    deliveredFolderIds: [],
    cursors: new Map(),
    progressControllers: new WeakMap(),
    deliveredPeerIds: new Set(),
    platform: initialArgs.platform,
    hasPasskeySupport: initialArgs.hasPasskeySupport,
    otherAccountIds: initialArgs.sessionData ? [] : initialArgs.accountIds ?? [],
    emitUpdate: onUpdate,
  };

  // Adapter updates are applied one at a time, in the order they were emitted, even when applying one awaits
  let queue = Promise.resolve();
  const abortController = new AbortController();
  const context: AdapterContext = {
    emit(update) {
      const updates = Array.isArray(update) ? update : [update];
      queue = queue.then(() => applyUpdates(runtime, updates));
    },
    storage: storage.adapterStore,
    bridge: {
      call: () => Promise.reject(new ProtocolError({
        code: 'UNSUPPORTED', message: 'No main-thread bridge methods are available yet',
      })),
    },
    clock: {
      setServerOffset(seconds) {
        setServerTimeOffset(seconds);
        onUpdate({ '@type': 'updateServerTimeOffset', serverTimeOffset: seconds });
      },
    },
    log: console,
    signal: abortController.signal,
    session: readSessionToken(initialArgs),
  };

  // The sign-in screens already depend on what the backend offers
  onUpdate({ '@type': 'updateCapabilities', capabilities: buildApiCapabilities(adapter.manifest) });

  await adapter.start(context);
  await queue;

  return {
    runtime,
    async stop() {
      abortController.abort();
      await adapter.stop('shutdown');
    },
  };
}

export function requirePeerRef(runtime: Runtime, engineId: string): PeerRef {
  const ref = runtime.context.identity.toPeerRef(engineId);
  if (!ref) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown peer ${engineId}` });
  return ref;
}

// Users for a result that lists them; the UI then knows them
export function requireUserRef(runtime: Runtime, engineId: string): UserRef {
  const ref = requirePeerRef(runtime, engineId);
  if (ref.kind !== 'user') throw new ProtocolError({ code: 'INVALID', message: `Peer ${engineId} is not a user` });
  return { kind: 'user', id: ref.id };
}

// The backend's id of a thread, or `undefined` for the whole chat. A thread the runtime does not know must not turn
// into the whole chat.
export function requireThread({ context: { threads } }: Runtime, chat: PeerRef, threadId?: ThreadId) {
  if (threadId === undefined || Number(threadId) === MAIN_THREAD_ID) return undefined;

  const thread = threads.toNative(chat, threadId);
  if (thread === undefined) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown thread ${threadId}` });
  return thread;
}

export function buildDeliveredUsers(runtime: Runtime, users: ProtocolUser[] = []) {
  return users.map((user) => {
    const apiUser = buildApiUser(runtime.context, user);
    runtime.deliveredPeerIds.add(apiUser.id);
    return apiUser;
  });
}

export function markPeersDelivered(runtime: Runtime, ids: string[]) {
  ids.forEach((id) => runtime.deliveredPeerIds.add(id));
}

// Pushes the peers a result references but has no slot for, unless the UI already has them, so nothing rendered
// references an unknown peer
export function deliverPeers(runtime: Runtime, users: ProtocolUser[] = [], chats: ProtocolChat[] = []) {
  const lookup = buildPeerLookup(users);
  users.forEach((user) => {
    const id = runtime.context.identity.toEngineId(user.ref);
    if (runtime.deliveredPeerIds.has(id)) return;

    runtime.emitUpdate({ '@type': 'updateUser', id, user: buildDeliveredUsers(runtime, [user])[0] });
  });
  chats.forEach((chat) => {
    const id = runtime.context.identity.toEngineId(chat.ref);
    if (runtime.deliveredPeerIds.has(id) || chat.ref.kind === 'user') return;

    runtime.deliveredPeerIds.add(id);
    runtime.emitUpdate({ '@type': 'updateChat', id, chat: buildApiChat(runtime.context, chat, lookup) });
  });
}

export function buildSessionData(token: string) {
  return { token };
}

function readSessionToken({ sessionData }: ApiInitialArgs) {
  return sessionData?.token;
}

async function applyUpdates(runtime: Runtime, updates: ProtocolUpdate[]) {
  for (const update of updates) {
    try {
      await applyProtocolUpdate(runtime, update);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[runtime] Failed to apply an adapter update', update.type, err);
    }
  }
}

function validateManifest(adapter: LaleoAdapter) {
  const { manifest } = adapter;
  const problems: string[] = [];

  if (!isCompatibleProtocolVersion(manifest.protocolVersion)) {
    problems.push(`protocol version ${manifest.protocolVersion} is not compatible with ${PROTOCOL_VERSION}`);
  }
  if (!MESSAGE_ORDERINGS.includes(manifest.ordering)) {
    problems.push(`unknown ordering \`${manifest.ordering}\``);
  }
  problems.push(...findManifestMismatches(adapter));
  if (!/^https?:\/\/[^/]+\/(.*\/)?$/.test(manifest.links.webPrefix)) {
    problems.push('`links.webPrefix` must be an absolute http(s) URL ending in `/`');
  }
  const specialPeerIds = Object.values(manifest.specialPeers ?? {}).map(({ id }) => id);
  if (new Set(specialPeerIds).size !== specialPeerIds.length) {
    problems.push('each special peer must be a different user');
  }

  if (problems.length) {
    throw new ProtocolError({
      code: 'UNSUPPORTED', message: `Adapter \`${manifest.protocol}\`: ${problems.join('; ')}`,
    });
  }
}
