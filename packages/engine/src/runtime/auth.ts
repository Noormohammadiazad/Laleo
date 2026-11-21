// SPDX-License-Identifier: GPL-3.0-only

import type { AuthMethod, AuthStep, ProtocolErrorInfo, ProtocolUpdate } from '@laleo/protocol';

import type { ApiUpdateAuthorizationState } from '../api/types';
import type { Runtime } from './runtime';

import { buildApiUser } from './normalize/peers';
import { setLocalMessageSenderId } from './localMessages';
import { buildSessionData } from './runtime';

type AuthUpdate = Extract<ProtocolUpdate, { type: 'auth' }>;

const MOBILE_PLATFORMS = new Set(['iOS', 'Android']);

// Drives the sign-in screens from the adapter's steps. A fresh, signed-out start opens on the QR screen on
// desktops and on the phone screen on mobile devices, when the adapter offers them.
export async function applyAuthUpdate(runtime: Runtime, update: AuthUpdate) {
  if (update.error) {
    runtime.emitUpdate({ '@type': 'updateAuthorizationError', errorKey: { key: getErrorKey(update.error) } });
  }

  if (update.passkey) {
    runtime.emitUpdate({ '@type': 'updatePasskeyOption', option: { publicKey: update.passkey } });
  }

  if (update.step) {
    const stateUpdate = buildAuthorizationState(update.step);
    if (stateUpdate) runtime.emitUpdate(stateUpdate);
    return;
  }

  switch (update.state) {
    case 'unauthorized': {
      const method = pickInitialMethod(runtime);
      if (!method) break;

      await runtime.adapter.auth.start(method);
      if (canOfferPasskey(runtime)) await runtime.adapter.auth.start('passkey');
      break;
    }
    case 'ready':
      await completeSignIn(runtime);
      break;
    case 'loggedOut':
      runtime.isReady = undefined;
      runtime.emitUpdate({ '@type': 'updateAuthorizationState', authorizationState: 'authorizationStateLoggingOut' });
      break;
    case 'authorizing':
      break;
  }
}

async function completeSignIn(runtime: Runtime) {
  const { user, about } = await runtime.adapter.account.self();
  const currentUser = buildApiUser(runtime.context, user);
  // A user already signed in on another slot keeps that slot; the UI moves there and this sign-in is dropped
  if (runtime.otherAccountIds.includes(currentUser.id)) {
    runtime.emitUpdate({ '@type': 'updateUserAlreadyAuthorized', userId: currentUser.id });
    return;
  }

  runtime.context.selfRef = user.ref;
  runtime.isReady = true;

  runtime.deliveredPeerIds.add(currentUser.id);
  setLocalMessageSenderId(currentUser.id);

  runtime.emitUpdate({ '@type': 'updateAuthorizationState', authorizationState: 'authorizationStateReady' });
  if (runtime.session) runtime.emitUpdate({ '@type': 'updateSession', sessionData: buildSessionData(runtime.session) });
  runtime.emitUpdate({ '@type': 'updateApiReady' });
  runtime.emitUpdate({ '@type': 'updateCurrentUser', currentUser, currentUserFullInfo: { bio: about } });
}

function pickInitialMethod({ manifest, platform }: Runtime): AuthMethod | undefined {
  const { methods, isHeadless } = manifest.capabilities.auth;
  if (isHeadless) return undefined;

  const isMobile = platform !== undefined && MOBILE_PLATFORMS.has(platform);
  if (!isMobile && methods.includes('qr')) return 'qr';
  return methods.includes('phone') ? 'phone' : undefined;
}

// A passkey is offered on the first screen, not as a screen of its own
function canOfferPasskey({ manifest, adapter, hasPasskeySupport }: Runtime) {
  const { methods } = manifest.capabilities.auth;
  return Boolean(hasPasskeySupport && adapter.auth.submitPasskey && methods.includes('passkey'));
}

function buildAuthorizationState(step: AuthStep): ApiUpdateAuthorizationState | undefined {
  switch (step.kind) {
    case 'phone':
      return { '@type': 'updateAuthorizationState', authorizationState: 'authorizationStateWaitPhoneNumber' };
    case 'code':
      return {
        '@type': 'updateAuthorizationState',
        authorizationState: 'authorizationStateWaitCode',
        isCodeViaApp: step.channel === 'app',
      };
    case 'password':
      return {
        '@type': 'updateAuthorizationState', authorizationState: 'authorizationStateWaitPassword', hint: step.hint,
      };
    case 'registration':
      return { '@type': 'updateAuthorizationState', authorizationState: 'authorizationStateWaitRegistration' };
    case 'qr':
      return {
        '@type': 'updateAuthorizationState',
        authorizationState: 'authorizationStateWaitQrCode',
        qrCode: { token: step.payload, expires: step.expiresAt },
      };
  }
}

function getErrorKey({ code, field }: ProtocolErrorInfo) {
  if (code === 'INVALID') {
    switch (field) {
      case 'code':
        return 'ErrorCodeInvalid';
      case 'password':
        return 'ErrorIncorrectPassword';
      case 'phone':
        return 'ErrorPhoneNumberInvalid';
    }
  }

  return code === 'RATE_LIMITED' ? 'FloodWait' : 'ErrorUnexpected';
}
