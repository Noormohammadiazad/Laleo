// SPDX-License-Identifier: GPL-3.0-only

import type { WalletConnectionsPort } from '@laleo/protocol';

import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import {
  buildApiWalletAppRequest, buildApiWalletConnection, buildApiWalletConnectionProposal,
} from '../normalize/connections';
import { callWallet, requirePart } from './wallet';

export const CONNECTION_METHODS = {
  async fetchWalletConnections(runtime) {
    const port = runtime.adapter.wallet?.connections;
    if (!port) return undefined;

    const [connections, requests] = await Promise.all([port.list(), port.requests()]);
    return {
      connections: connections.map((connection) => buildApiWalletConnection(runtime.context, connection)),
      requests: requests.map((request) => buildApiWalletAppRequest(runtime.context, request)),
    };
  },

  openWalletConnectionLink(runtime, { uri }) {
    return callConnections(runtime, async (port) => (
      buildApiWalletConnectionProposal(runtime.context, await port.open(uri))
    ));
  },

  respondWalletConnection(runtime, query) {
    return callConnections(runtime, async (port) => {
      const connection = await port.respond(query);
      return { connection: connection && buildApiWalletConnection(runtime.context, connection) };
    });
  },

  issueWalletConnection(runtime, query) {
    return callConnections(runtime, async (port) => {
      const { connection, uri } = await requirePart(port.issue)(query);
      return { connection: buildApiWalletConnection(runtime.context, connection), uri };
    });
  },

  unlockWalletAppRequest(runtime, query) {
    return callConnections(runtime, async (port) => (
      buildApiWalletAppRequest(runtime.context, await requirePart(port.unlockRequest)(query))
    ));
  },

  respondWalletAppRequest(runtime, query) {
    return callConnections(runtime, async (port) => {
      await port.respondToRequest(query);
      return { requestId: query.requestId };
    });
  },

  disconnectWalletConnection(runtime, query) {
    return callConnections(runtime, async (port) => {
      await port.disconnect(query);
      return { connectionId: query.connectionId };
    });
  },
} satisfies RuntimeMethods;

function callConnections<T>(runtime: Runtime, run: (port: WalletConnectionsPort) => Promise<T>) {
  return callWallet(runtime, (wallet) => run(requirePart(wallet.connections)));
}
