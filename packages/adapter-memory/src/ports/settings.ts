// SPDX-License-Identifier: GPL-3.0-only

import type {
  AudioMedia, BlockingPort, MediaRef, NotificationsPort, PasswordPort, PrivacyKey, PrivacyPort, PrivacyRule,
  ProfilePort, ReportingPort, Switch,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';

import { MEMORY_AUTH_CODE } from '../authValues';
import { updateChat, updateProfileDetails, updateUser } from '../chatState';
import { isDefined } from '../collect';
import { emit, getWorld, requireChat } from '../state';
import {
  getChatMessages, getPeerKey, PEERS, SELF_ID, SELF_REF,
} from '../world';
import { isHandleFree } from './management';

const CONTACTS_ONLY: PrivacyKey[] = ['phone', 'findByPhone'];
const REPORT_REASONS = [
  { id: 'spam', text: 'Spam' }, { id: 'abuse', text: 'Insults or threats' }, { id: 'other', text: 'Something else' },
];

export function createSwitch(isInitiallyOn = false): Switch {
  let isOn = isInitiallyOn;
  return {
    isOn: () => Promise.resolve(isOn),

    set(newValue) {
      isOn = newValue;
      return Promise.resolve();
    },
  };
}

export function createPasswordPort(state: MemoryState): PasswordPort {
  let pendingEmail: string | undefined;

  function check(password?: string) {
    return isRightPassword(state, password) ? Promise.resolve()
      : Promise.reject(new ProtocolError({ code: 'INVALID', message: 'Wrong password', field: 'password' }));
  }

  return {
    info: () => Promise.resolve({ hasPassword: Boolean(state.password), hint: state.password?.hint }),
    check,

    async set({ current, next, hint }) {
      if (state.password) await check(current);
      state.password = { value: next, hint };
    },

    async remove(current) {
      await check(current);
      state.password = undefined;
    },

    recoveryEmail: {
      async request(current, email) {
        await check(current);
        pendingEmail = email;
        return { codeLength: MEMORY_AUTH_CODE.length };
      },

      confirm(code) {
        if (code !== MEMORY_AUTH_CODE) {
          return Promise.reject(new ProtocolError({ code: 'INVALID', message: 'Wrong code', field: 'code' }));
        }
        state.recoveryEmail = pendingEmail;
        return Promise.resolve();
      },
    },
  };
}

export function isRightPassword(state: MemoryState, password?: string) {
  return state.password !== undefined && state.password.value === password;
}

export function createProfilePort(state: MemoryState): ProfilePort {
  const savedTracks = new Map<string, AudioMedia[]>();

  function getTracks(userId: string) {
    return savedTracks.get(userId) ?? [];
  }

  function saveTracks(tracks: AudioMedia[]) {
    savedTracks.set(SELF_ID, tracks);
    updateProfileDetails(state, SELF_ID, { track: tracks[0] });
  }

  return {
    edit({
      firstName, lastName, about, avatar, handle,
    }) {
      const world = getWorld(state);
      const { self } = world;
      if (handle && !isHandleFree(state, handle, SELF_REF)) {
        return Promise.reject(new ProtocolError({ code: 'INVALID', message: 'The handle is taken', field: 'handle' }));
      }

      if (about !== undefined) world.selfAbout = about;
      const otherHandles = self.handles?.filter(({ isEditable }) => !isEditable) ?? [];
      updateUser(state, SELF_ID, {
        firstName: firstName ?? self.firstName,
        lastName: lastName === undefined ? self.lastName : lastName || undefined,
        avatar: avatar === undefined ? self.avatar : avatar || undefined,
        handles: handle === undefined ? self.handles
          : handle ? [{ value: handle, isEditable: true }, ...otherHandles] : otherHandles,
      });
      return Promise.resolve();
    },

    isHandleAvailable: (handle) => Promise.resolve(isHandleFree(state, handle, SELF_REF)),

    setBirthday(birthday) {
      updateProfileDetails(state, SELF_ID, { birthday });
      return Promise.resolve();
    },

    channels: {
      list() {
        const chats = [...getWorld(state).chats.values()].map(({ chat }) => chat)
          .filter(({ isBroadcast, membership }) => isBroadcast && membership?.role === 'owner');
        return Promise.resolve({ peers: chats.map(({ ref }) => ref), chats });
      },

      set(channel) {
        updateProfileDetails(state, SELF_ID, { channel });
        return Promise.resolve();
      },
    },

    music: {
      list({ id }, { offset, limit }) {
        const tracks = getTracks(id);
        return Promise.resolve({ tracks: tracks.slice(offset, offset + limit), total: tracks.length });
      },

      save(ref, after) {
        const track = getTracks(SELF_ID).find((item) => item.ref === ref) ?? findTrack(state, ref);
        const tracks = getTracks(SELF_ID).filter((item) => item !== track);
        tracks.splice(tracks.findIndex((item) => item.ref === after) + 1, 0, track);
        saveTracks(tracks);
        return Promise.resolve();
      },

      remove(ref) {
        saveTracks(getTracks(SELF_ID).filter((track) => track.ref !== ref));
        return Promise.resolve();
      },
    },

    setActiveHandles(active, chat = SELF_REF) {
      const record = chat.kind === 'user' ? undefined : requireChat(state, chat);
      const handles = record ? record.chat.handles : getWorld(state).self.handles;
      const ordered = [
        ...active.map((value) => handles?.find((handle) => handle.value === value)).filter(isDefined)
          .map((handle) => ({ ...handle, isInactive: undefined })),
        ...(handles ?? []).filter(({ value }) => !active.includes(value))
          .map((handle) => ({ ...handle, isInactive: true as const })),
      ];
      if (record) {
        updateChat(state, record, { handles: ordered });
      } else {
        updateUser(state, SELF_ID, { handles: ordered });
      }
      return Promise.resolve();
    },
  };
}

function findTrack(state: MemoryState, ref: MediaRef) {
  const message = [...getWorld(state).chats.values()].flatMap(getChatMessages)
    .find(({ media }) => media?.type === 'audio' && media.ref === ref);
  if (!message) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown track ${ref}` });
  return message.media as AudioMedia;
}

export function createPrivacyPort(): PrivacyPort {
  const rules = new Map<PrivacyKey, PrivacyRule>();

  return {
    get: (key) => Promise.resolve(rules.get(key) ?? {
      audience: CONTACTS_ONLY.includes(key) ? 'contacts' : 'everyone',
      denied: key === 'presence' ? [PEERS.hana] : undefined,
    }),

    set(key, rule) {
      rules.set(key, rule);
      return Promise.resolve(rule);
    },

    autoArchive: createSwitch(),
    hiddenReadTime: createSwitch(),
  };
}

export function createBlockingPort(state: MemoryState): BlockingPort {
  return {
    list({ cursor, limit }) {
      const peers = [...state.blocked.values()];
      const start = Number(cursor ?? 0);
      const end = start + limit;
      return Promise.resolve({
        peers: peers.slice(start, end), total: peers.length, next: end < peers.length ? String(end) : undefined,
      });
    },

    setBlocked(peer, isBlocked) {
      const key = getPeerKey(peer);
      if (isBlocked) {
        state.blocked.set(key, peer);
      } else {
        state.blocked.delete(key);
      }
      emit(state, { type: 'peer.block', peer, isBlocked });
      return Promise.resolve();
    },
  };
}

// Asks for a reason, and for a comment when none of the reasons fits
export function createReportingPort(): ReportingPort {
  return {
    report({ option, comment }) {
      if (!option) return Promise.resolve({ type: 'choose', title: 'What is wrong?', options: REPORT_REASONS });
      if (option === 'other' && comment === undefined) return Promise.resolve({ type: 'comment', option });
      return Promise.resolve({ type: 'done' });
    },
  };
}

export function createNotificationsPort(state: MemoryState): NotificationsPort {
  return {
    defaults: () => Promise.resolve({ ...state.notifications }),

    setDefault(kind, settings) {
      state.notifications[kind] = { ...state.notifications[kind], ...settings };
      emit(state, { type: 'notifications', kind, settings: state.notifications[kind] });
      return Promise.resolve();
    },

    contactJoined: createSwitch(true),
  };
}
