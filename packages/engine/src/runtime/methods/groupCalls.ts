// SPDX-License-Identifier: GPL-3.0-only

import type { GroupCallParticipant } from '@laleo/protocol';

import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { withErrorReports } from '../errors';
import {
  buildApiCallParticipant, buildApiGroupCall, buildRtcJoinRequest, toPercent,
} from '../normalize/groupCalls';
import { deliverPeers, requirePeerRef } from '../runtime';

export const GROUP_CALL_METHODS = {
  async getGroupCall(runtime, { call }) {
    const { adapter, context } = runtime;
    const result = await adapter.groupCalls?.get(
      call.id !== undefined ? { id: call.id } : { chat: requirePeerRef(runtime, call.chatId!) },
    );
    if (!result) return undefined;

    deliverPeers(runtime, result.users, result.chats);
    const participants = result.participants.map((participant) => buildApiCallParticipant(context, participant));
    return {
      groupCall: {
        ...buildApiGroupCall(context, result.call),
        participants: Object.fromEntries(participants.map((participant) => [participant.id, participant])),
        nextOffset: result.next,
      },
    };
  },

  // The participants come to the UI as an update
  async fetchGroupCallParticipants(runtime, { call, offset }) {
    const page = await runtime.adapter.groupCalls?.participants(call.id, offset || undefined);
    if (!page) return;

    deliverPeers(runtime, page.users, page.chats);
    emitCallParticipants(runtime, call.id, page.items, page.next);
  },

  // The caller tells the user that joining failed
  async joinGroupCall(runtime, { call, params, joinAs }) {
    const { selfRef } = runtime.context;
    const joined = await runtime.adapter.groupCalls?.join(call.id, buildRtcJoinRequest(params), {
      isMuted: true,
      as: joinAs && joinAs.id !== (selfRef && runtime.context.identity.toEngineId(selfRef))
        ? requirePeerRef(runtime, joinAs.id) : undefined,
    });
    return joined && buildApiGroupCall(runtime.context, joined);
  },

  // Requests are not queued per group, so none waits
  abortRequestGroup: () => undefined,

  ...withErrorReports({
    async createGroupCall(runtime, { peer }) {
      const call = await runtime.adapter.groupCalls?.create(requirePeerRef(runtime, peer.id));
      return call && buildApiGroupCall(runtime.context, call);
    },

    async leaveGroupCall(runtime, { call, source = 0 }) {
      await runtime.adapter.groupCalls?.leave(call.id, source);
      return true as const;
    },

    async discardGroupCall(runtime, { call }) {
      await runtime.adapter.groupCalls?.end(call.id);
      return true as const;
    },

    async editGroupCallParticipant(runtime, {
      call, participant, muted, presentationPaused, videoStopped, videoPaused, raiseHand, volume,
    }) {
      await runtime.adapter.groupCalls?.editParticipant(call.id, requirePeerRef(runtime, participant.id), {
        isMuted: muted,
        isHandRaised: raiseHand,
        volume: volume !== undefined ? toPercent(volume) : undefined,
        isVideoStopped: videoStopped,
        isVideoPaused: videoPaused,
        isScreenPaused: presentationPaused,
      });
      return true as const;
    },

    async joinGroupCallPresentation(runtime, { call, params }) {
      await runtime.adapter.groupCalls?.joinScreen(call.id, buildRtcJoinRequest(params));
      return true as const;
    },

    async leaveGroupCallPresentation(runtime, { call }) {
      await runtime.adapter.groupCalls?.leaveScreen(call.id);
      return true as const;
    },

    exportGroupCallInvite: (runtime, { call, canSelfUnmute }) => (
      runtime.adapter.groupCalls?.invite?.(call.id, { canSpeak: canSelfUnmute }) ?? Promise.resolve(undefined)
    ),
  } satisfies RuntimeMethods),
} satisfies RuntimeMethods;

// The chat shows a running call with who is in it before the user joins
export async function announceGroupCall({ adapter, context, emitUpdate }: Runtime, callId: string) {
  const result = await adapter.groupCalls?.get({ id: callId });
  if (!result || result.call.isEnded) return;

  const participants = result.participants.map((participant) => buildApiCallParticipant(context, participant));
  emitUpdate({
    '@type': 'updateGroupCall',
    call: {
      ...buildApiGroupCall(context, result.call),
      participants: Object.fromEntries(participants.map((participant) => [participant.id, participant])),
      nextOffset: result.next,
    },
  });
}

export function emitCallParticipants(
  runtime: Runtime, callId: string, participants: GroupCallParticipant[], next?: string,
) {
  runtime.emitUpdate({
    '@type': 'updateGroupCallParticipants',
    groupCallId: callId,
    participants: participants.map((participant) => buildApiCallParticipant(runtime.context, participant)),
    nextOffset: next,
  });
}
