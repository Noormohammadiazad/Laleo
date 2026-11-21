// SPDX-License-Identifier: GPL-3.0-only

import { ProtocolError } from '@laleo/protocol';

import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { buildApiPhoneCall } from '../normalize/surfaces';
import { requirePeerRef } from '../runtime';

export const SURFACE_METHODS = {
  async requestCall(runtime, { user, isVideo }) {
    const peer = requirePeerRef(runtime, user.id);
    const call = await requireCalls(runtime).start({ peer: { kind: 'user', id: peer.id }, isVideo });
    return buildApiPhoneCall(runtime.context, call);
  },

  async acceptCall(runtime, { call }) {
    await requireCalls(runtime).accept(call.id);
    return true as const;
  },

  async sendSignalingData(runtime, { data, call }) {
    await requireCalls(runtime).signal(call.id, data);
    return true;
  },

  async receivedCall(runtime, { call }) {
    await runtime.adapter.calls?.markReceived(call.id);
    return true;
  },

  async discardCall(runtime, { call, reason, duration }) {
    await runtime.adapter.calls?.end(call.id, reason, duration);
  },
} satisfies RuntimeMethods;

function requireCalls({ adapter }: Runtime) {
  if (!adapter.calls) throw new ProtocolError({ code: 'UNSUPPORTED', message: 'The backend has no calls' });
  return adapter.calls;
}
