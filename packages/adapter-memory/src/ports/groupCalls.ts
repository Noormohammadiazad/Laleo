// SPDX-License-Identifier: GPL-3.0-only

import type {
  GroupCall, GroupCallParticipant, GroupCallsPort, PeerRef, RtcConnection,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';

import { addEvent, updateChat } from '../chatState';
import { isDefined } from '../collect';
import {
  buildUserRef, emit, getNow, getWorld, requireChat,
} from '../state';
import { getPeerKey, SELF_REF } from '../world';
import { PERSON_IDS } from '../world/people';
import { TALK_REF } from '../world/showcase';

const SOURCE_BASE = 1000;
const OPUS_PAYLOAD_TYPE = 111;
const VP8_PAYLOAD_TYPE = 100;
const OPUS_CLOCK_RATE = 48_000;
const VIDEO_CLOCK_RATE = 90_000;
const CALL_AGE = 1500;

type RunningCall = { call: GroupCall; participants: GroupCallParticipant[]; startedAt: number };

export type GroupCallsState = Map<string, RunningCall>;

// Plays the call's server as far as the screens show it: the list of participants, who may speak and who has a hand
// up. There is no media server behind it, so the connection it describes has no address and never opens.
export function createGroupCallsPort(state: MemoryState): GroupCallsPort {
  let lastCallId = 0;

  function requireCall(id: string) {
    const running = getCalls(state).get(id);
    if (!running) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown call ${id}` });
    return running;
  }

  function getPeers(participants: GroupCallParticipant[]) {
    const { users } = getWorld(state);
    return { users: participants.map(({ peer }) => users.get(peer.id)).filter(isDefined) };
  }

  function saveParticipant(running: RunningCall, participant: GroupCallParticipant) {
    const key = getPeerKey(participant.peer);
    const others = running.participants.filter(({ peer }) => getPeerKey(peer) !== key);
    running.participants = participant.isLeft ? others : [...others, participant];
    running.call = {
      ...running.call, participantCount: running.participants.length, version: running.call.version + 1,
    };
    const { id, version } = running.call;
    emit(state, [
      { type: 'groupCall', call: running.call },
      {
        type: 'groupCall.participants', callId: id, participants: [participant], version, ...getPeers([participant]),
      },
    ]);
  }

  function findParticipant({ participants }: RunningCall, peer: PeerRef) {
    return participants.find((participant) => getPeerKey(participant.peer) === getPeerKey(peer));
  }

  return {
    get(query) {
      const running = [...getCalls(state).values()].find(({ call }) => (
        'id' in query ? call.id === query.id : getPeerKey(call.chat) === getPeerKey(query.chat)
      ));
      return Promise.resolve(running && {
        call: running.call, participants: running.participants, ...getPeers(running.participants),
      });
    },

    participants(id) {
      const { participants } = requireCall(id);
      return Promise.resolve({ items: participants, ...getPeers(participants) });
    },

    create(chat) {
      const record = requireChat(state, chat);
      const call: GroupCall = {
        id: `call-own-${++lastCallId}`, chat, participantCount: 0, canManage: true, version: 1,
      };
      getCalls(state).set(call.id, { call, participants: [], startedAt: getNow() });
      updateChat(state, record, { hasCall: true });
      emit(state, { type: 'groupCall', call });
      addEvent(state, record, { type: 'groupCallStarted' });
      return Promise.resolve(call);
    },

    join(id, { source }, { isMuted }) {
      const running = requireCall(id);
      saveParticipant(running, {
        peer: SELF_REF, joinedAt: getNow(), source, isMuted: isMuted || undefined,
      });
      emit(state, { type: 'groupCall.connection', callId: id, connection: buildConnection('self') });
      return Promise.resolve(running.call);
    },

    leave(id) {
      const running = requireCall(id);
      const own = findParticipant(running, SELF_REF);
      if (own) saveParticipant(running, { ...own, isLeft: true });
      return Promise.resolve();
    },

    end(id) {
      const { call, startedAt } = requireCall(id);
      getCalls(state).delete(id);
      const record = requireChat(state, call.chat);
      updateChat(state, record, { hasCall: undefined });
      emit(state, { type: 'groupCall', call: { ...call, isEnded: true } });
      addEvent(state, record, { type: 'groupCallEnded', durationSeconds: getNow() - startedAt });
      return Promise.resolve();
    },

    editParticipant(id, peer, { isMuted, isHandRaised, volume }) {
      const running = requireCall(id);
      const participant = findParticipant(running, peer);
      if (!participant) return Promise.resolve();

      const isSelf = getPeerKey(peer) === getPeerKey(SELF_REF);
      saveParticipant(running, {
        ...participant,
        isMuted: (isMuted ?? participant.isMuted) || undefined,
        isMutedByAdmin: isSelf ? participant.isMutedByAdmin : (isMuted ?? participant.isMutedByAdmin) || undefined,
        volume: volume ?? participant.volume,
        handRaisedRank: isHandRaised === undefined ? participant.handRaisedRank
          : isHandRaised ? String(getNow()) : undefined,
      });
      return Promise.resolve();
    },

    joinScreen(id) {
      requireCall(id);
      emit(state, {
        type: 'groupCall.connection', callId: id, connection: buildConnection('self-screen'), isScreen: true,
      });
      return Promise.resolve();
    },

    leaveScreen: () => Promise.resolve(),

    invite(id) {
      const { chat } = requireChat(state, requireCall(id).call.chat);
      return Promise.resolve(`${state.webPrefix}${chat.handles?.[0]?.value ?? `c/${chat.ref.id}`}?call`);
    },
  };
}

// One call runs from the start
export function getCalls(state: MemoryState): GroupCallsState {
  state.groupCalls ||= new Map([['call-talk', {
    call: {
      id: 'call-talk', chat: TALK_REF, title: 'Sketch hour', participantCount: 3, canManage: true, version: 1,
    },
    participants: [
      { peer: buildUserRef(PERSON_IDS.hana), joinedAt: state.epoch - CALL_AGE, source: SOURCE_BASE + 1 },
      {
        peer: buildUserRef(PERSON_IDS.omar),
        joinedAt: state.epoch - CALL_AGE + 60,
        source: SOURCE_BASE + 2,
        isMuted: true,
      },
      {
        peer: buildUserRef(PERSON_IDS.priya),
        joinedAt: state.epoch - CALL_AGE + 120,
        source: SOURCE_BASE + 3,
        isMuted: true,
        isMutedByAdmin: true,
        handRaisedRank: '1',
      },
    ],
    startedAt: state.epoch - CALL_AGE,
  }]]);
  return state.groupCalls;
}

export function findCallId(state: MemoryState, chat: PeerRef) {
  return [...getCalls(state).values()].find(({ call }) => getPeerKey(call.chat) === getPeerKey(chat))?.call.id;
}

function buildConnection(endpoint: string): RtcConnection {
  return {
    iceUfrag: 'demo',
    icePwd: 'demodemodemodemodemodemo',
    fingerprints: [{
      algorithm: 'sha-256', setup: 'passive', value: Array.from({ length: 32 }, () => 'AB').join(':'),
    }],
    candidates: [],
    audio: {
      codecs: [{
        payloadType: OPUS_PAYLOAD_TYPE, name: 'opus', clockRate: OPUS_CLOCK_RATE, channels: 2,
      }],
      headerExtensions: [],
    },
    video: {
      endpoint,
      codecs: [{ payloadType: VP8_PAYLOAD_TYPE, name: 'VP8', clockRate: VIDEO_CLOCK_RATE }],
      headerExtensions: [],
      serverSources: [],
    },
  };
}
