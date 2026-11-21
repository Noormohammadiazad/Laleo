// SPDX-License-Identifier: GPL-3.0-only

import type { PeerRef, UserFull } from '@laleo/protocol';

import type { ApiUserFullInfo } from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { getServerTime } from '../../util/serverTime';
import { buildApiMessages } from '../messages';
import { buildApiBotInfo, buildApiProfileWidget } from '../normalize/bots';
import { buildApiBusiness } from '../normalize/business';
import { buildApiAudio, buildApiPhoto } from '../normalize/media';
import { buildApiAmount, buildApiDisallowedGifts } from '../normalize/money';
import { buildApiUserStatuses, buildEngineIds } from '../normalize/peers';
import { buildApiSession } from '../normalize/surfaces';
import { buildApiFormattedText } from '../normalize/text';
import { buildApiWalletCard } from '../normalize/wallet';
import { buildDeliveredUsers, deliverPeers, requireUserRef } from '../runtime';

const AVATAR_DIMENSION = 640;
const TOP_PEER_RATING_STEP = 0.1;

export const ACCOUNT_METHODS = {
  // Sign-in input returns at once; the outcome arrives as authorization updates
  provideAuthPhoneNumber(runtime, phoneNumber) {
    void runtime.adapter.auth.submitPhone(phoneNumber);
  },
  provideAuthCode(runtime, code) {
    void runtime.adapter.auth.submitCode(code);
  },
  provideAuthPassword(runtime, password) {
    void runtime.adapter.auth.submitPassword(password);
  },
  provideAuthRegistration(runtime, { firstName, lastName }) {
    void runtime.adapter.auth.submitRegistration({ firstName, lastName });
  },
  restartAuth(runtime) {
    void runtime.adapter.auth.start('phone');
  },
  restartAuthWithQr(runtime) {
    void runtime.adapter.auth.start('qr');
  },
  // The UI has already run the WebAuthn ceremony and passes its result
  restartAuthWithPasskey(runtime, credential) {
    void runtime.adapter.auth.submitPasskey?.(credential);
  },

  async fetchCurrentUser(runtime) {
    const { user, about } = await runtime.adapter.account.self();
    runtime.emitUpdate({
      '@type': 'updateCurrentUser',
      currentUser: buildDeliveredUsers(runtime, [user])[0],
      currentUserFullInfo: { bio: about },
    });
  },

  async getPasswordInfo(runtime) {
    const info = await runtime.adapter.account.password?.info();
    return { hint: info?.hint, hasPassword: Boolean(info?.hasPassword) };
  },

  async fetchAuthorizations(runtime) {
    const result = await runtime.adapter.account.sessions?.();
    if (!result) return undefined;

    const sessions = result.sessions.map(buildApiSession);
    return {
      authorizations: Object.fromEntries(sessions.map((session) => [session.hash, session])),
      ttlDays: result.lifetimeDays ?? 0,
    };
  },

  updateIsOnline: async (runtime, isOnline) => {
    await runtime.adapter.account.setOnline?.(isOnline);
  },

  async fetchFullUser(runtime, { id }) {
    const { context } = runtime;
    const ref = requireUserRef(runtime, id);
    const [full, walletCard] = await Promise.all([
      runtime.adapter.peers.full(ref), runtime.adapter.wallet?.card?.get(ref),
    ]);
    if (!full) return undefined;

    const user = buildDeliveredUsers(runtime, [full.user])[0];
    deliverPeers(runtime, full.users, full.chats);
    const channelPost = context.capabilities.profile?.channel && full.channel
      && await fetchLastPost(runtime, full.channel);
    return {
      user,
      fullInfo: {
        bio: full.about,
        commonChatsCount: full.commonChatCount,
        isBlocked: context.capabilities.blocking ? full.isBlocked : undefined,
        botInfo: full.bot && context.capabilities.bots ? buildApiBotInfo(context, ref, full.bot) : undefined,
        botProfileWidget: full.widget && context.capabilities.widgets ? buildApiProfileWidget(full.widget) : undefined,
        // The profile shows its tabs once it knows whether there are any
        hasPinnedStories: Boolean(context.capabilities.stories?.kept && full.hasKeptStories),
        starGiftCount: context.capabilities.gifts ? full.giftCount : undefined,
        profilePhoto: full.user.avatar !== undefined ? buildApiPhoto(
          context, full.user.avatar, AVATAR_DIMENSION, AVATAR_DIMENSION, getServerTime(),
        ) : undefined,
        walletCard: walletCard && buildApiWalletCard(context, walletCard),
        ...buildProfileParts(runtime, full),
        personalChannelMessageId: channelPost?.id,
        ...(full.business && context.capabilities.business
          && buildApiBusiness(context, full.business, getServerTime())),
      },
      users: buildDeliveredUsers(runtime, full.users),
      chats: [],
      userStatusesById: buildApiUserStatuses(context, [full.user]),
    };
  },

  async fetchUsers(runtime, { users }) {
    const found = await runtime.adapter.peers.users(users.map(({ id }) => requireUserRef(runtime, id)));
    return {
      users: buildDeliveredUsers(runtime, found),
      userStatusesById: buildApiUserStatuses(runtime.context, found),
    };
  },

  async fetchContactList(runtime) {
    const contacts = await runtime.adapter.contacts?.list() || [];
    return {
      users: buildDeliveredUsers(runtime, contacts),
      userStatusesById: buildApiUserStatuses(runtime.context, contacts),
    };
  },

  async fetchCollectionInfo(runtime, collectible) {
    const purchase = await runtime.adapter.peers.collectible?.(
      'phone' in collectible ? collectible : { handle: collectible.username },
    );
    return purchase && {
      price: buildApiAmount(purchase.price),
      fiat: purchase.fiat && buildApiAmount(purchase.fiat),
      purchaseDate: purchase.date,
      url: purchase.url,
    };
  },

  async fetchCommonChats(runtime, { user }) {
    const chats = await runtime.adapter.peers.commonChats?.(requireUserRef(runtime, user.id)) || [];
    return { chatIds: buildEngineIds(runtime.context, chats), count: chats.length };
  },

  fetchProfilePhotos(runtime, { peer }) {
    const avatarPhotoId = 'avatarPhotoId' in peer ? peer.avatarPhotoId : undefined;
    const ref = avatarPhotoId !== undefined ? runtime.context.media.toRef(avatarPhotoId) : undefined;
    const photos = ref !== undefined ? [buildApiPhoto(
      runtime.context, ref, AVATAR_DIMENSION, AVATAR_DIMENSION, getServerTime(),
    )] : [];
    return Promise.resolve({ count: photos.length, photos, nextOffsetId: undefined });
  },

  fetchNearestCountry: (runtime) => Promise.resolve(runtime.manifest.capabilities.auth.phone?.defaultCountry),

  async fetchTopPeers(runtime, { category }) {
    if (category !== 'correspondents' || !runtime.adapter.peers.top) return { type: 'unchanged' as const };

    const peers = await runtime.adapter.peers.top();
    return {
      type: 'topPeers' as const,
      category,
      topPeers: buildEngineIds(runtime.context, peers).map((peerId, index) => ({
        peerId, rating: 1 - index * TOP_PEER_RATING_STEP,
      })),
    };
  },

  // Re-election only stops the adapter; the next master's worker resumes the session
  async destroy(runtime, noLogOut) {
    if (!noLogOut) await runtime.adapter.auth.logOut();
    await runtime.adapter.stop(noLogOut ? 'reelection' : 'logout');
  },
} satisfies RuntimeMethods;

async function fetchLastPost(runtime: Runtime, chat: PeerRef) {
  const page = await runtime.adapter.messages.history({ chat, direction: 'older', limit: 1 });
  return (await buildApiMessages(runtime, page.items, { kind: 'latest' }))[0];
}

// Parts of a profile that only their capability explains
function buildProfileParts({ context }: Runtime, full: UserFull): Partial<ApiUserFullInfo> {
  const {
    profile, contacts, messaging, translation, gifts,
  } = context.capabilities;

  return {
    birthday: profile?.birthday && full.birthday,
    personalChannelId: profile?.channel && full.channel && context.identity.toEngineId(full.channel),
    savedMusic: profile?.music && full.track && buildApiAudio(context, full.track),
    note: contacts?.notes && full.note && buildApiFormattedText(context, full.note),
    noForwardsMyEnabled: messaging.noForwards && full.protectedBy?.includes('self'),
    noForwardsPeerEnabled: messaging.noForwards && full.protectedBy?.includes('other'),
    isTranslationDisabled: translation?.chatSwitch && full.isTranslationOff,
    shouldDisplayGiftsButton: gifts?.acceptance && full.giftAcceptance?.hasChatButton,
    disallowedGifts: gifts?.acceptance && buildApiDisallowedGifts(full.giftAcceptance),
  };
}
