// SPDX-License-Identifier: GPL-3.0-only

import type {
  AuthPort, AuthStep, ProtocolErrorInfo, RegistrationProfile,
} from '@laleo/protocol';

import type { MemoryState } from '../state';

import {
  MEMORY_AUTH_CODE,
  MEMORY_AUTH_PASSWORD,
  MEMORY_AUTH_PASSWORD_HINT,
  PHONE_FLOW_PASSWORD_DIGIT,
  PHONE_FLOW_REGISTRATION_DIGIT,
} from '../authValues';
import { emit, getWorld } from '../state';

// Short enough to keep the QR code at the size real login tokens produce
const QR_PAYLOAD = 'laleo://login?token=bGFsZW8tZml4dHVyZS1xci1sb2dpbi10b2tlbg';
const QR_LIFETIME = 30;
// Any discoverable credential for the page's origin answers it
const PASSKEY_OPTIONS = {
  challenge: 'bGFsZW8tbWVtb3J5LXBhc3NrZXktY2hhbGxlbmdl',
  timeout: 60_000,
  userVerification: 'preferred',
} as const;
export const MEMORY_SESSION_TOKEN = 'memory-session';

// Plays a backend's sign-in: QR, phone and code, then a password or registration depending on the phone number
export function createAuthPort(state: MemoryState): AuthPort {
  const flow: { step?: AuthStep['kind']; phone?: string } = {};

  function goTo(step: AuthStep, error?: ProtocolErrorInfo) {
    flow.step = step.kind;
    emit(state, {
      type: 'auth', state: 'authorizing', step, error,
    });
  }

  function complete() {
    flow.step = undefined;
    emit(state, [{ type: 'session', token: MEMORY_SESSION_TOKEN }, { type: 'auth', state: 'ready' }]);
  }

  return {
    start(method) {
      switch (method) {
        case 'qr':
          goTo({ kind: 'qr', payload: QR_PAYLOAD, expiresAt: state.epoch + QR_LIFETIME });
          break;
        case 'phone':
          goTo({ kind: 'phone' });
          break;
        case 'passkey':
          emit(state, { type: 'auth', state: 'authorizing', passkey: PASSKEY_OPTIONS });
          break;
      }

      return Promise.resolve();
    },

    submitPhone(phone) {
      if (flow.step === 'phone') {
        flow.phone = phone;
        goTo({ kind: 'code', channel: 'app' });
      }

      return Promise.resolve();
    },

    submitCode(code) {
      if (flow.step !== 'code') return Promise.resolve();

      const lastDigit = flow.phone?.slice(-1);
      if (code !== MEMORY_AUTH_CODE) {
        goTo({ kind: 'code', channel: 'app' }, { code: 'INVALID', field: 'code' });
      } else if (lastDigit === PHONE_FLOW_PASSWORD_DIGIT) {
        goTo({ kind: 'password', hint: MEMORY_AUTH_PASSWORD_HINT });
      } else if (lastDigit === PHONE_FLOW_REGISTRATION_DIGIT) {
        goTo({ kind: 'registration' });
      } else {
        complete();
      }

      return Promise.resolve();
    },

    submitPassword(password) {
      if (flow.step !== 'password') return Promise.resolve();

      if (password === MEMORY_AUTH_PASSWORD) {
        complete();
      } else {
        goTo({ kind: 'password', hint: MEMORY_AUTH_PASSWORD_HINT }, { code: 'INVALID', field: 'password' });
      }

      return Promise.resolve();
    },

    submitRegistration({ firstName, lastName }: RegistrationProfile) {
      if (flow.step !== 'registration') return Promise.resolve();

      const world = getWorld(state);
      world.self = { ...world.self, firstName, lastName };
      world.users.set(world.self.ref.id, world.self);
      complete();
      return Promise.resolve();
    },

    // Any assertion signs in; the memory backend keeps no credentials
    submitPasskey() {
      complete();
      return Promise.resolve();
    },

    logOut() {
      emit(state, [{ type: 'session' }, { type: 'auth', state: 'loggedOut' }]);
      return Promise.resolve();
    },
  };
}
