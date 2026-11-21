// SPDX-License-Identifier: GPL-3.0-only

import type {
  ChatKind, PrivacyKey, PrivacyRule, Report, ReportStep,
} from '@laleo/protocol';
import { isProtocolError } from '@laleo/protocol';

import type {
  ApiInputPrivacyRules, ApiMessageReportResult, ApiPrivacyKey, ApiPrivacySettings,
} from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { getServerTime } from '../../util/serverTime';
import { PRIVACY_KEYS } from '../capabilities';
import { withErrorReports } from '../errors';
import { uploadFile } from '../messages';
import { buildApiPhoto } from '../normalize/media';
import { buildApiDefaultNotifySettings, buildEngineIds } from '../normalize/peers';
import { buildDeliveredUsers, requirePeerRef, requireUserRef } from '../runtime';
import { PREFERENCE_METHODS } from './preferences';

const AVATAR_DIMENSION = 640;
const BLOCKED_LIMIT = 100;
const VISIBILITIES: Record<PrivacyRule['audience'], ApiPrivacySettings['visibility']> = {
  everyone: 'everybody', contacts: 'contacts', nobody: 'nobody',
};
// The answer when the UI does not ask the user what is wrong
const SPAM = 'spam';
const CHAT_KINDS: ChatKind[] = ['users', 'groups', 'channels'];

// The user's own profile and settings, their contacts, and people they block or report
export const PEOPLE_METHODS = {
  async checkUsername(runtime, username) {
    const isAvailable = await runtime.adapter.profile?.isHandleAvailable(username);
    return { result: isAvailable, error: undefined };
  },

  async fetchPrivacySettings(runtime, privacyKey) {
    const key = getPrivacyKey(privacyKey);
    const rule = key && isPrivacyKeyKept(runtime, key) && await runtime.adapter.privacy?.get(key);
    // The caller needs every setting at once; what the backend does not keep is open to all, and has no row
    return { rules: buildApiPrivacy(runtime, rule || { audience: 'everyone' }) };
  },

  async fetchBlockedUsers(runtime, { isOnlyStories }) {
    if (isOnlyStories) return { blockedIds: [], totalCount: 0 };

    const result = await runtime.adapter.blocking?.list({ limit: BLOCKED_LIMIT });
    return result && { blockedIds: buildEngineIds(runtime.context, result.peers), totalCount: result.total };
  },

  async fetchNotifyDefaultSettings(runtime) {
    const defaults = await runtime.adapter.notifications?.defaults();
    return Object.fromEntries(CHAT_KINDS.map((kind) => (
      [kind, buildApiDefaultNotifySettings(defaults?.[kind] ?? {})]
    ))) as Record<ChatKind, ReturnType<typeof buildApiDefaultNotifySettings>>;
  },

  // These answer whether the password was right, which the caller shows next to the field
  checkPassword: (runtime, password) => getIsAccepted(runtime.adapter.account.password?.check(password)),
  clearPassword: (runtime, current) => getIsAccepted(runtime.adapter.account.password?.remove(current)),
  async updatePassword(runtime, current, next, hint, email) {
    const isAccepted = await getIsAccepted(runtime.adapter.account.password?.set({
      current: current || undefined, next, hint: hint || undefined,
    }));
    return isAccepted && (!email || PREFERENCE_METHODS.updateRecoveryEmail(runtime, next, email));
  },

  ...withErrorReports({
    async updateProfile(runtime, { firstName, lastName, about }) {
      await runtime.adapter.profile?.edit({ firstName, lastName, about });
      return true as const;
    },

    async updateUsername(runtime, username) {
      await runtime.adapter.profile?.edit({ handle: username });
      return true as const;
    },

    async uploadProfilePhoto(runtime, { photo, bot, isFallback }) {
      if (bot || isFallback) return undefined;

      const avatar = await uploadFile(runtime, photo.file);
      await runtime.adapter.profile?.edit({ avatar });
      return {
        photo: buildApiPhoto(runtime.context, avatar, AVATAR_DIMENSION, AVATAR_DIMENSION, getServerTime()),
      };
    },

    // The profile has one picture, so deleting any deletes it
    async deleteProfilePhotos(runtime) {
      await runtime.adapter.profile?.edit({ avatar: '' });
      return true as const;
    },

    async updateEmojiStatus(runtime, emojiStatus) {
      const emoji = emojiStatus.type === 'regular' ? runtime.context.media.toRef(emojiStatus.documentId) : undefined;
      await runtime.adapter.account.setEmojiStatus?.(emoji !== undefined ? { emoji, expiresAt: emojiStatus.until }
        : undefined);
      return true as const;
    },

    async setPrivacySettings(runtime, privacyKey, rules) {
      const key = getPrivacyKey(privacyKey);
      const rule = key && await runtime.adapter.privacy?.set(key, buildPrivacyRule(runtime, rules));
      return rule && { rules: buildApiPrivacy(runtime, rule) };
    },

    async blockUser(runtime, { user, isOnlyStories }) {
      if (isOnlyStories) return undefined;

      await runtime.adapter.blocking?.setBlocked(requirePeerRef(runtime, user.id), true);
      return true;
    },

    async unblockUser(runtime, { user }) {
      await runtime.adapter.blocking?.setBlocked(requirePeerRef(runtime, user.id), false);
      return true;
    },

    async updateNotificationSettings(runtime, peerType, { isMuted, shouldShowPreviews }) {
      await runtime.adapter.notifications?.setDefault(peerType, {
        mutedUntil: isMuted ? Number.MAX_SAFE_INTEGER : 0, hidesPreviews: !shouldShowPreviews,
      });
      return true;
    },

    async importContact(runtime, { phone, firstName = '', lastName }) {
      const user = await runtime.adapter.contacts?.add?.({ phone, firstName, lastName: lastName || undefined });
      return user && buildDeliveredUsers(runtime, [user]).map((apiUser) => {
        runtime.emitUpdate({ '@type': 'updateUser', id: apiUser.id, user: apiUser });
        return apiUser.id;
      })[0];
    },

    async updateContact(runtime, {
      id, phoneNumber, firstName = '', lastName,
    }) {
      await runtime.adapter.contacts?.add?.({
        user: requireUserRef(runtime, id), phone: phoneNumber || undefined, firstName, lastName: lastName || undefined,
      });
      runtime.emitUpdate({
        '@type': 'updateUser', id, user: { firstName, lastName: lastName || undefined, isContact: true },
      });
      return true as const;
    },

    async deleteContact(runtime, { id }) {
      await runtime.adapter.contacts?.remove?.(requireUserRef(runtime, id));
      runtime.emitUpdate({ '@type': 'updateUser', id, user: { isContact: undefined } });
    },

    async terminateAuthorization(runtime, hash) {
      await runtime.adapter.account.endSession?.(hash);
      return true;
    },

    async changeSessionTtl(runtime, { days }) {
      await runtime.adapter.account.setSessionLifetime?.(days);
      return true;
    },

    async terminateAllAuthorizations(runtime) {
      await runtime.adapter.account.endOtherSessions?.();
      return true;
    },

    reportMessages: (runtime, {
      peer, messageIds, description, option,
    }) => {
      const ref = requirePeerRef(runtime, peer.id);
      return report(runtime, {
        peer: ref,
        messageIds: messageIds.map((id) => runtime.context.ordering.toNativeId(ref, id)).filter(Boolean),
        option: option || undefined,
        comment: description || undefined,
      });
    },

    reportStory: (runtime, {
      peer, storyId, description, option,
    }) => report(runtime, {
      peer: requirePeerRef(runtime, peer.id),
      storyId: String(storyId),
      option: option || undefined,
      comment: description || undefined,
    }),

    async reportPeer(runtime, { peer, reason, description }) {
      await reportInOneStep(runtime, { peer: requirePeerRef(runtime, peer.id), option: reason, comment: description });
      return true;
    },

    async reportProfilePhoto(runtime, { peer, reason, description }) {
      await reportInOneStep(runtime, {
        peer: requirePeerRef(runtime, peer.id), isAvatar: true, option: reason, comment: description,
      });
      return true;
    },

    async reportSpam(runtime, { id }) {
      await reportInOneStep(runtime, { peer: requirePeerRef(runtime, id), option: SPAM });
      return true as const;
    },

    async reportChannelSpam(runtime, { peer, chat, messageIds }) {
      const ref = requirePeerRef(runtime, chat.id);
      await reportInOneStep(runtime, {
        peer: requirePeerRef(runtime, peer.id),
        messageIds: messageIds.map((id) => runtime.context.ordering.toNativeId(ref, id)).filter(Boolean),
        option: SPAM,
      });
      return true;
    },

    async reportMessageReaction(runtime, { chat, messageId, reactorPeer }) {
      const ref = requirePeerRef(runtime, chat.id);
      const nativeId = runtime.context.ordering.toNativeId(ref, messageId);
      await reportInOneStep(runtime, {
        peer: requirePeerRef(runtime, reactorPeer.id), messageIds: nativeId ? [nativeId] : undefined, option: SPAM,
      });
      return true as const;
    },
  } satisfies RuntimeMethods),
} satisfies RuntimeMethods;

function getPrivacyKey(apiKey: ApiPrivacyKey) {
  return (Object.keys(PRIVACY_KEYS) as PrivacyKey[]).find((key) => PRIVACY_KEYS[key] === apiKey);
}

function isPrivacyKeyKept({ context }: Runtime, key: PrivacyKey) {
  return Boolean(context.capabilities.privacy?.keys.includes(key));
}

function buildApiPrivacy(runtime: Runtime, { audience, allowed = [], denied = [] }: PrivacyRule): ApiPrivacySettings {
  const toIds = (refs: typeof allowed, isUser: boolean) => (
    buildEngineIds(runtime.context, refs.filter(({ kind }) => (kind === 'user') === isUser))
  );
  return {
    visibility: VISIBILITIES[audience],
    allowUserIds: toIds(allowed, true),
    allowChatIds: toIds(allowed, false),
    blockUserIds: toIds(denied, true),
    blockChatIds: toIds(denied, false),
    botsPrivacy: 'none',
  };
}

function buildPrivacyRule(runtime: Runtime, rules: ApiInputPrivacyRules): PrivacyRule {
  const toRefs = (peers: { id: string }[] = []) => peers.map(({ id }) => requirePeerRef(runtime, id));
  return {
    audience: rules.visibility === 'everybody' ? 'everyone' : rules.visibility === 'nobody' ? 'nobody' : 'contacts',
    allowed: [...toRefs(rules.allowedUsers), ...toRefs(rules.allowedChats)],
    denied: [...toRefs(rules.blockedUsers), ...toRefs(rules.blockedChats)],
  };
}

async function report(runtime: Runtime, query: Report) {
  const step = await runtime.adapter.reporting?.report(query);
  return step && { result: buildApiReportResult(step), error: undefined };
}

function buildApiReportResult(step: ReportStep): ApiMessageReportResult {
  switch (step.type) {
    case 'done':
      return { type: 'reported' };
    case 'comment':
      return { type: 'comment', option: step.option, isOptional: step.isOptional };
    case 'choose':
      return {
        type: 'selectOption', title: step.title, options: step.options.map(({ id, text }) => ({ option: id, text })),
      };
  }
}

// The screens for these ask everything at once, so a backend that still wants more gets the comment as its answer
async function reportInOneStep(runtime: Runtime, query: Report) {
  const { reporting } = runtime.adapter;
  const step = await reporting?.report(query);
  if (step?.type === 'comment') await reporting!.report({ ...query, option: step.option });
}

async function getIsAccepted(change: Promise<void> | undefined) {
  try {
    await change;
    return Boolean(change);
  } catch (err) {
    if (isProtocolError(err) && err.code === 'INVALID') return false;
    throw err;
  }
}
