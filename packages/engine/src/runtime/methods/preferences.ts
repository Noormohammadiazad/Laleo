// SPDX-License-Identifier: GPL-3.0-only

import type { GiftAcceptance } from '@laleo/protocol';

import type { ApiDisallowedGiftsSettings, ApiWebSession } from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { withErrorReports } from '../errors';
import { buildApiWallpaper } from '../normalize/media';
import { buildApiDisallowedGifts } from '../normalize/money';
import { deliverPeers } from '../runtime';

const REFUSED_GIFT_FIELDS: Record<NonNullable<GiftAcceptance['refused']>[number], keyof ApiDisallowedGiftsSettings> = {
  unlimited: 'shouldDisallowUnlimitedStarGifts',
  limited: 'shouldDisallowLimitedStarGifts',
  unique: 'shouldDisallowUniqueStarGifts',
  tier: 'shouldDisallowPremiumGifts',
};

// Settings of the account that the backend keeps, each of them on its own
export const PREFERENCE_METHODS = {
  async fetchDefaultHistoryTtl(runtime) {
    return runtime.adapter.messages.autoDelete?.default();
  },

  fetchGlobalPrivacySettings: (runtime) => fetchGlobalPrivacy(runtime),

  async fetchContactSignUpSetting(runtime) {
    return runtime.adapter.notifications?.contactJoined?.isOn();
  },

  async fetchAccountTTL(runtime) {
    const days = await runtime.adapter.account.deletion?.days();
    return days !== undefined ? { days } : undefined;
  },

  async fetchWebAuthorizations(runtime) {
    const result = await runtime.adapter.account.webSessions?.list();
    if (!result) return undefined;

    deliverPeers(runtime, result.users);
    const webAuthorizations: Record<string, ApiWebSession> = {};
    result.sessions.forEach(({
      id, bot, createdAt, activeAt, domain, browser, platform, ip, region,
    }) => {
      webAuthorizations[id] = {
        hash: id,
        botId: bot ? runtime.context.identity.toEngineId(bot) : '',
        domain,
        browser,
        platform,
        dateCreated: createdAt,
        dateActive: activeAt,
        ip: ip ?? '',
        region: region ?? '',
      };
    });
    return { webAuthorizations };
  },

  // The screen shows a spinner until it has a list
  async fetchWallpapers(runtime) {
    const wallpapers = await runtime.adapter.media.wallpapers?.() || [];
    return { wallpapers: wallpapers.map((wallpaper) => buildApiWallpaper(runtime.context, wallpaper)) };
  },

  ...withErrorReports({
    async setDefaultHistoryTtl(runtime, { period }) {
      await runtime.adapter.messages.autoDelete?.setDefault(period);
      return true as const;
    },

    async updateGlobalPrivacySettings(runtime, {
      shouldArchiveAndMuteNewNonContact, shouldHideReadMarks, shouldDisplayGiftsButton, disallowedGifts,
    }) {
      const { privacy, gifts } = runtime.adapter;
      await Promise.all([
        privacy?.autoArchive?.set(Boolean(shouldArchiveAndMuteNewNonContact)),
        privacy?.hiddenReadTime?.set(Boolean(shouldHideReadMarks)),
        gifts?.acceptance?.set({
          hasChatButton: shouldDisplayGiftsButton || undefined, refused: buildRefusedGifts(disallowedGifts),
        }),
      ]);
      return fetchGlobalPrivacy(runtime);
    },

    async updateContactSignUpNotification(runtime, isSilent) {
      await runtime.adapter.notifications?.contactJoined?.set(!isSilent);
      return true;
    },

    async toggleDialogFilterTags(runtime, isEnabled) {
      await runtime.adapter.folders?.tags?.set(isEnabled);
      return true;
    },

    async setAccountTTL(runtime, { days }) {
      await runtime.adapter.account.deletion?.setDays(days);
      return true as const;
    },

    async changeSessionSettings(runtime, { hash, areCallsEnabled, areSecretChatsEnabled }) {
      await runtime.adapter.account.setSessionOptions?.(hash, {
        acceptsCalls: areCallsEnabled, acceptsEncryptedChats: areSecretChatsEnabled,
      });
      return true;
    },

    async terminateWebAuthorization(runtime, hash) {
      await runtime.adapter.account.webSessions?.end(hash);
      return true;
    },

    async terminateAllWebAuthorizations(runtime) {
      await runtime.adapter.account.webSessions?.end();
      return true;
    },

    async uploadWallpaper(runtime, file) {
      const wallpaper = await runtime.adapter.media.uploadWallpaper?.(file, {});
      return wallpaper && { wallpaper: buildApiWallpaper(runtime.context, wallpaper) };
    },

    // Resolves once the user has entered the code that was sent to the new address
    async updateRecoveryEmail(runtime, currentPassword, email) {
      const recoveryEmail = runtime.adapter.account.password?.recoveryEmail;
      if (!recoveryEmail) return false;

      runtime.recoveryEmailRequest?.resolve(false);
      const { codeLength } = await recoveryEmail.request(currentPassword, email);
      runtime.emitUpdate({ '@type': 'updateTwoFaStateWaitCode', length: codeLength });
      return new Promise<boolean>((resolve) => {
        runtime.recoveryEmailRequest = { codeLength, resolve };
      });
    },
  } satisfies RuntimeMethods),

  async provideRecoveryEmailCode(runtime, code) {
    const request = runtime.recoveryEmailRequest;
    if (!request) return;

    try {
      await runtime.adapter.account.password!.recoveryEmail!.confirm(code);
      runtime.recoveryEmailRequest = undefined;
      request.resolve(true);
    } catch (err) {
      runtime.emitUpdate({ '@type': 'updateTwoFaError', messageKey: { key: 'ErrorCodeInvalid' } });
      runtime.emitUpdate({ '@type': 'updateTwoFaStateWaitCode', length: request.codeLength });
    }
  },
} satisfies RuntimeMethods;

async function fetchGlobalPrivacy({ adapter: { privacy, gifts } }: Runtime) {
  const [shouldArchiveAndMuteNewNonContact, shouldHideReadMarks, acceptance] = await Promise.all([
    privacy?.autoArchive?.isOn(), privacy?.hiddenReadTime?.isOn(), gifts?.acceptance?.get(),
  ]);
  return {
    shouldArchiveAndMuteNewNonContact: Boolean(shouldArchiveAndMuteNewNonContact),
    shouldHideReadMarks: Boolean(shouldHideReadMarks),
    shouldNewNonContactPeersRequirePremium: false,
    nonContactPeersPaidStars: undefined,
    shouldDisplayGiftsButton: Boolean(acceptance?.hasChatButton),
    disallowedGifts: buildApiDisallowedGifts(acceptance),
  };
}

function buildRefusedGifts(settings: ApiDisallowedGiftsSettings = {}) {
  return (Object.keys(REFUSED_GIFT_FIELDS) as (keyof typeof REFUSED_GIFT_FIELDS)[])
    .filter((kind) => settings[REFUSED_GIFT_FIELDS[kind]]);
}
