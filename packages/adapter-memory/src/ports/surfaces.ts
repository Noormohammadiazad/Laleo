// SPDX-License-Identifier: GPL-3.0-only

import type { CallsPort, ProtocolCall } from '@laleo/protocol';

import type { MemoryState } from '../state';

import { emit, getNow } from '../state';

const OUTGOING_CALL_ID_PREFIX = '9001';

// Plays the other party, which never answers and has no media: calls ring until one side hangs up, an accepted
// incoming call becomes active without relays, and signaling goes nowhere
export function createCallsPort(state: MemoryState): CallsPort {
  return {
    start({ peer, isVideo }) {
      const call: ProtocolCall = {
        id: `${OUTGOING_CALL_ID_PREFIX}${state.calls.size}`,
        peer,
        isOutgoing: true,
        state: 'ringing',
        isVideo: isVideo ? true : undefined,
        startedAt: getNow(),
      };
      updateCall(state, call);
      return Promise.resolve(call);
    },

    accept(callId) {
      const call = state.calls.get(callId);
      if (call) updateCall(state, { ...call, state: 'active', iceServers: [] });
      return Promise.resolve();
    },

    markReceived: () => Promise.resolve(),

    signal: () => Promise.resolve(),

    end(callId, reason) {
      const call = state.calls.get(callId);
      if (call) updateCall(state, { ...call, state: 'ended', endReason: reason });
      return Promise.resolve();
    },
  };
}

export function updateCall(state: MemoryState, call: ProtocolCall) {
  state.calls.set(call.id, call);
  emit(state, { type: 'call', call });
}
