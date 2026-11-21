// SPDX-License-Identifier: GPL-3.0-only

import type { ProtocolMessage, UserRef } from '@laleo/protocol';

import type { MemoryState } from './state';

import { closeAppRequests, requestAppPayment, requestAppSignature } from './ports/connections';
import { receivePayment, settleCheckouts, settleWallet } from './ports/money';
import { endStakingRound } from './ports/staking';
import { updateCall } from './ports/surfaces';
import { settleTopUp } from './ports/walletExtras';
import { parseFormattedText } from './world/text';
import {
  emit, getNow, requireChat,
} from './state';
import {
  getChatMessages, getNextMessageId, PEERS,
} from './world';

const INCOMING_CALL_ID_PREFIX = '9002';
const INCOMING_MESSAGE_TEXT = 'رسیدم دفتر 🏢 — the demo build is on `staging`, ساعت ۱۰ می‌بینمت.';
const LATE_MESSAGE_COUNT = 24;
const INCOMING_PAYMENT = 500_000_000_000n;
const INCOMING_PAYMENT_MEMO = 'For the tickets 🎟';
const INCOMING_INVOICE_TEXT = 'Lunch is on you: lightning:lnfix14200nlunch';

// Scripted events that tests trigger at a known moment, so live updates are deterministic too
const EVENTS: Record<string, (state: MemoryState) => void> = {
  // The Persian contact starts typing in her chat
  typing(state) {
    emit(state, {
      type: 'typing', chat: PEERS.leila, user: PEERS.leila, action: 'typing',
    });
  },
  // She then sends a mixed Persian and English message
  incomingMessage(state) {
    emit(state, {
      type: 'typing', chat: PEERS.leila, user: PEERS.leila, action: 'cancel',
    });
    receiveMessage(state, { text: parseFormattedText(INCOMING_MESSAGE_TEXT) });
  },
  // She pays the current user in the chat and asks for lunch money with an invoice
  incomingPayment(state) {
    const transaction = receivePayment(state, PEERS.leila, INCOMING_PAYMENT, INCOMING_PAYMENT_MEMO);
    receiveMessage(state, {
      payment: {
        amount: { asset: transaction.asset, value: transaction.amount },
        transactionId: transaction.id,
        target: transaction.counterparty!.target,
        memo: INCOMING_PAYMENT_MEMO,
      },
    });
    receiveMessage(state, { text: parseFormattedText(INCOMING_INVOICE_TEXT) });
  },
  // Messages she sent while offline arrive late, one after another. Only a backend that orders by time shows them
  // between older ones, and so many in one place use up the room there.
  lateMessages(state) {
    if (state.ordering !== 'timestamp') return;

    const messages = getChatMessages(requireChat(state, PEERS.leila));
    const index = messages.length - 1;
    const firstDate = messages[index - 1].date + 1;
    for (let i = 0; i < LATE_MESSAGE_COUNT; i++) {
      receiveMessage(state, { date: firstDate + i, text: { text: `Late message ${i + 1}.` } }, index + i);
    }
  },
  // She calls; the call rings until it is answered or declined
  incomingCall(state) {
    updateCall(state, {
      id: `${INCOMING_CALL_ID_PREFIX}${state.calls.size}`,
      peer: PEERS.leila,
      isOutgoing: false,
      state: 'incoming',
      startedAt: getNow(),
    });
  },
  // She pays the newest open invoice of the current user, and pending address transfers confirm
  walletSettle: settleWallet,
  // The provider delivers what the user bought on its page
  walletTopUp: settleTopUp,
  // The pool pays the rewards and the delayed withdrawals
  stakingRound: endStakingRound,
  // A connected app asks for a payment; its bot also posts the request to the chat
  walletAppRequest(state) {
    receiveMessage(state, { walletRequest: requestAppPayment(state) }, undefined, PEERS.helperBot);
  },
  // A connected app asks for a signature with a request that has to be unlocked first
  walletAppSignature: requestAppSignature,
  // The user answers the open requests on another device
  walletAppAnswer: closeAppRequests,
  // A payment made outside the app settles the newest pending checkout
  checkoutSettle: settleCheckouts,
};

function receiveMessage(
  state: MemoryState, content: Partial<ProtocolMessage>, index = Infinity, sender: UserRef = PEERS.leila,
) {
  const record = requireChat(state, sender);
  const message: ProtocolMessage = {
    ref: { chat: sender, id: getNextMessageId(record) },
    date: getNow(),
    sender,
    ...content,
  };
  getChatMessages(record).splice(index, 0, message);
  record.read = { ...record.read!, unreadCount: record.read!.unreadCount + 1 };
  emit(state, { type: 'message.new', message });
}

export const SCRIPT_EVENT_NAMES = Object.keys(EVENTS);

export function runScriptEvent(state: MemoryState, name: string) {
  const event = EVENTS[name];
  if (!event) return false;

  event(state);
  return true;
}
