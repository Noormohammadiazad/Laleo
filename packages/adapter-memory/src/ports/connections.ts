// SPDX-License-Identifier: GPL-3.0-only

import type {
  AppRequestContent, ProtocolMessage, WalletAppRequest, WalletConnection, WalletConnectionProposal,
  WalletConnectionsPort,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';

import { emit, getNow, requireChat } from '../state';
import { getChatMessages, PEERS } from '../world';
import {
  buildApp, buildProposal, CONNECTION_LINK_REGEX, CONNECTION_SCHEME, EXPIRED_CONNECTION_CODE, PODFAN_ALLOWANCE,
  SIGN_REQUEST, SWAP_REQUEST,
} from '../world/connections';
import { WALLET_ASSETS } from '../world/money';
import {
  emitBalance, nextId, recordTransaction, respond, takeFromBalance,
} from './money';

const REQUEST_TTL = 600;
const LEDGER_CONNECTION_ID = 'connection-ledger';

type RequestRecord = {
  request: WalletAppRequest;
  // What `unlockRequest` reveals
  lockedContent?: AppRequestContent;
};

export type ConnectionsState = {
  connections: WalletConnection[];
  proposals: Map<string, WalletConnectionProposal>;
  requests: Map<string, RequestRecord>;
};

// Plays the connection protocol and the apps on its other side
export function createConnectionsPort(state: MemoryState): WalletConnectionsPort {
  return {
    list: () => respond(() => getConnections(state).connections),

    requests: () => respond(() => getOpenRequests(state).map(({ request }) => request)),

    open(uri) {
      return respond(() => {
        const code = CONNECTION_LINK_REGEX.exec(uri.trim())?.[1].toLowerCase();
        if (code === EXPIRED_CONNECTION_CODE) {
          throw new ProtocolError({ code: 'EXPIRED', message: 'The connection link has expired' });
        }

        const proposal = code && buildProposal(code, `proposal-${nextId(state)}`);
        if (!proposal) throw new ProtocolError({ code: 'INVALID', field: 'uri', message: 'Not a connection link' });

        getConnections(state).proposals.set(proposal.id, proposal);
        return proposal;
      });
    },

    respond({ proposalId, isApproved }) {
      return respond(() => {
        const { proposals } = getConnections(state);
        const proposal = proposals.get(proposalId);
        if (!proposal) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown proposal ${proposalId}` });

        proposals.delete(proposalId);
        return isApproved ? addConnection(state, proposal) : undefined;
      });
    },

    issue({ name }) {
      return respond(() => {
        const connection = addConnection(state, { app: { name } });
        return { connection, uri: `${CONNECTION_SCHEME}:issued?secret=fixture-${connection.id}` };
      });
    },

    unlockRequest({ requestId }) {
      return respond(() => {
        const record = requireRequest(state, requestId);
        record.request = { ...record.request, content: record.request.content ?? record.lockedContent };
        return record.request;
      });
    },

    respondToRequest({ requestId, isApproved }) {
      return respond(() => {
        const { request: { content, app } } = requireRequest(state, requestId);
        if (isApproved && content?.type === 'payment') payRequest(state, content, app.name);
        closeRequest(state, requestId, isApproved ? 'approved' : 'declined');
      });
    },

    disconnect({ connectionId }) {
      return respond(() => {
        const store = getConnections(state);
        if (!store.connections.some(({ id }) => id === connectionId)) {
          throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown connection ${connectionId}` });
        }

        store.connections = store.connections.filter(({ id }) => id !== connectionId);
        [...store.requests.values()].forEach(({ request }) => {
          if (request.connectionId === connectionId) store.requests.delete(request.id);
        });
      });
    },
  };
}

// The app asks for a payment, and the bot that stands for it in the chat list shows the request as a card
export function requestAppPayment(state: MemoryState): ProtocolMessage['walletRequest'] {
  const request = addRequest(state, SWAP_REQUEST);
  emit(state, { type: 'wallet.request', request });
  return { id: request.id, appName: request.app.name, expiresAt: request.expiresAt! };
}

// A request encrypted to the wallet's keys, which waits in the list of connected apps
export function requestAppSignature(state: MemoryState) {
  addRequest(state, undefined, SIGN_REQUEST);
  emit(state, { type: 'wallet.connections' });
}

// Another device of the user answers everything that is still open
export function closeAppRequests(state: MemoryState) {
  getOpenRequests(state).forEach(({ request }) => closeRequest(state, request.id, 'declined'));
  emit(state, { type: 'wallet.connections' });
}

function getConnections(state: MemoryState): ConnectionsState {
  state.connections ||= {
    connections: [
      { id: LEDGER_CONNECTION_ID, app: buildApp('ledger') },
      { id: 'connection-podfan', app: buildApp('podfan'), allowance: PODFAN_ALLOWANCE },
    ],
    proposals: new Map(),
    requests: new Map(),
  };
  return state.connections;
}

function getOpenRequests(state: MemoryState) {
  return [...getConnections(state).requests.values()].filter(({ request }) => request.expiresAt! > getNow());
}

function requireRequest(state: MemoryState, requestId: string) {
  const record = getConnections(state).requests.get(requestId);
  if (!record) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown request ${requestId}` });
  if (record.request.expiresAt! <= getNow()) {
    throw new ProtocolError({ code: 'EXPIRED', message: 'The request has expired' });
  }

  return record;
}

function addConnection(
  state: MemoryState, { app, allowance }: Pick<WalletConnection, 'app' | 'allowance'>,
): WalletConnection {
  const store = getConnections(state);
  const connection = { id: `connection-${nextId(state)}`, app, allowance };
  store.connections = [connection, ...store.connections];
  return connection;
}

function addRequest(
  state: MemoryState, content: AppRequestContent | undefined, lockedContent?: AppRequestContent,
): WalletAppRequest {
  const request: WalletAppRequest = {
    id: `request-${nextId(state)}`,
    connectionId: LEDGER_CONNECTION_ID,
    app: buildApp('ledger'),
    expiresAt: getNow() + REQUEST_TTL,
    content,
  };
  getConnections(state).requests.set(request.id, { request, lockedContent });
  return request;
}

function closeRequest(state: MemoryState, requestId: string, status: 'approved' | 'declined') {
  getConnections(state).requests.delete(requestId);

  const messages = getChatMessages(requireChat(state, PEERS.helperBot));
  const index = messages.findIndex(({ walletRequest }) => walletRequest?.id === requestId);
  if (index === -1) return;

  messages[index] = { ...messages[index], walletRequest: { ...messages[index].walletRequest!, status } };
  emit(state, { type: 'message.edit', message: messages[index] });
}

// The fixture's apps only ask for dollars
function payRequest(state: MemoryState, content: AppRequestContent & { type: 'payment' }, appName?: string) {
  const amount = content.payments.reduce((sum, payment) => sum + payment.amount.value, 0n);
  const fee = content.fee?.value ?? 0n;
  takeFromBalance(state, 'dollar', amount + fee);
  recordTransaction(state, {
    id: `tx-${nextId(state)}`,
    asset: WALLET_ASSETS.dollar,
    rail: 'address',
    amount,
    fee,
    date: getNow(),
    status: 'completed',
    counterparty: { target: content.payments[0].target, name: appName },
  }, 'dollar');
  emitBalance(state, 'dollar');
}
