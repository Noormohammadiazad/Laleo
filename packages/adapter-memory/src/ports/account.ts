// SPDX-License-Identifier: GPL-3.0-only

import type {
  AccountPort, ContactsPort, Handle, HandlePurchase, PeerRef, PeersPort, ProtocolSession, ProtocolUser,
  SessionOptions, WebSession,
} from '@laleo/protocol';

import type { MemoryState } from '../state';

import { updateProfileDetails, updateUser } from '../chatState';
import { isDefined } from '../collect';
import { getWorld } from '../state';
import { getPeerKey, PEERS, SELF_ID } from '../world';
import { USD, WALLET_ASSETS } from '../world/money';
import { BOT_INFO, BUSINESS_PROFILE, PROFILE_WIDGET } from '../world/showcase';
import { KEPT_STORY_PEER_IDS } from '../world/stories';
import { countReceivedGifts } from './money';
import { createPasswordPort } from './settings';

const DAY = 86400;
const DEFAULT_SESSION_LIFETIME_DAYS = 180;
const DEFAULT_DELETION_DAYS = 365;
const SIMILAR_CHANNEL_COUNT = 6;
const COLLECTIBLE_AGE = 200 * DAY;
const COLLECTIBLE_URL = 'https://help.laleo.example/collectibles';
const COLLECTIBLE_PRICE: Pick<HandlePurchase, 'price' | 'fiat'> = {
  price: { asset: WALLET_ASSETS.coin, value: 2_500_000_000_000n },
  fiat: { asset: USD, value: 1250n },
};
const COMMON_CHAT_PEERS = new Set<string>([PEERS.leila.id, PEERS.omar.id]);
const COMMON_CHATS: PeerRef[] = [PEERS.guild, PEERS.persianGroup];
const TOP_PEERS: PeerRef[] = [PEERS.leila, PEERS.omar, PEERS.alex, PEERS.guild, PEERS.persianGroup];

export function createAccountPort(state: MemoryState): AccountPort {
  const endedSessionIds = new Set<string>();
  const sessionOptions = new Map<string, SessionOptions>();
  let areOthersEnded = false;
  let areWebSessionsEnded = false;
  let deletionDays = DEFAULT_DELETION_DAYS;
  let lifetimeDays = DEFAULT_SESSION_LIFETIME_DAYS;

  return {
    self() {
      const world = getWorld(state);
      return Promise.resolve({ user: world.self, about: world.selfAbout });
    },

    sessions() {
      const { epoch } = getWorld(state);
      const sessions: ProtocolSession[] = [
        {
          id: '0',
          isCurrent: true,
          device: 'Web browser',
          platform: 'Web',
          systemVersion: 'macOS',
          appName: 'Laleo Web',
          appVersion: '0.1',
          createdAt: epoch - 30 * DAY,
          activeAt: epoch,
          ip: '192.0.2.10',
          country: 'Netherlands',
          region: 'North Holland',
        },
        {
          id: '1',
          device: 'Pixel 9',
          platform: 'Android',
          systemVersion: '16',
          appName: 'Laleo Android',
          appVersion: '0.1',
          createdAt: epoch - 90 * DAY,
          activeAt: epoch - 2 * DAY,
          ip: '198.51.100.24',
          country: 'Iran',
          region: 'Tehran',
        },
      ];

      return Promise.resolve({
        sessions: sessions.filter(({ id, isCurrent }) => isCurrent || (!areOthersEnded && !endedSessionIds.has(id)))
          .map((session) => ({ ...session, ...sessionOptions.get(session.id) })),
        lifetimeDays,
      });
    },

    endSession(id) {
      endedSessionIds.add(id);
      return Promise.resolve();
    },

    endOtherSessions() {
      areOthersEnded = true;
      return Promise.resolve();
    },

    setSessionLifetime(days) {
      lifetimeDays = days;
      return Promise.resolve();
    },

    setSessionOptions(id, change) {
      sessionOptions.set(id, { ...sessionOptions.get(id), ...change });
      return Promise.resolve();
    },

    webSessions: {
      list() {
        const { epoch, users } = getWorld(state);
        const session: WebSession = {
          id: 'toolbox',
          bot: PEERS.toolboxBot,
          domain: 'toolbox.laleo.example',
          browser: 'Firefox',
          platform: 'Linux',
          createdAt: epoch - 12 * DAY,
          activeAt: epoch - DAY,
          ip: '203.0.113.7',
          region: 'Rotterdam, Netherlands',
        };
        return Promise.resolve({
          sessions: areWebSessionsEnded ? [] : [session], users: [users.get(PEERS.toolboxBot.id)!],
        });
      },

      end() {
        areWebSessionsEnded = true;
        return Promise.resolve();
      },
    },

    deletion: {
      days: () => Promise.resolve(deletionDays),

      setDays(days) {
        deletionDays = days;
        return Promise.resolve();
      },
    },

    setOnline: () => Promise.resolve(),

    setEmojiStatus(emojiStatus) {
      updateUser(state, SELF_ID, { emojiStatus });
      return Promise.resolve();
    },

    password: createPasswordPort(state),
  };
}

export function createPeersPort(state: MemoryState): PeersPort {
  return {
    users(refs) {
      const { users } = getWorld(state);
      return Promise.resolve(refs.map(({ id }) => users.get(id)).filter(isDefined));
    },

    full(ref) {
      const world = getWorld(state);
      const user = world.users.get(ref.id);
      const details = world.userDetails.get(ref.id);
      if (!user) return Promise.resolve(undefined);

      return Promise.resolve({
        user,
        about: world.userAbout.get(ref.id),
        commonChatCount: COMMON_CHAT_PEERS.has(ref.id) ? COMMON_CHATS.length : 0,
        giftCount: countReceivedGifts(state, ref),
        hasKeptStories: KEPT_STORY_PEER_IDS.has(ref.id) ? true : undefined,
        isBlocked: state.blocked.has(getPeerKey(ref)) || undefined,
        bot: ref.id === PEERS.toolboxBot.id ? BOT_INFO : undefined,
        widget: ref.id === PEERS.toolboxBot.id ? PROFILE_WIDGET : undefined,
        business: ref.id === PEERS.bakery.id ? BUSINESS_PROFILE : undefined,
        ...details,
        users: [user],
        chats: details?.channel && [world.chats.get(getPeerKey(details.channel))?.chat].filter(isDefined),
      });
    },

    collectible(item) {
      const { users, epoch } = getWorld(state);
      const isMatch = ({ phone, isPhoneCollectible, handles }: ProtocolUser) => ('phone' in item
        ? isPhoneCollectible && phone === item.phone
        : handles?.some(({ value, isCollectible }) => isCollectible && value === item.handle));
      return Promise.resolve([...users.values()].some(isMatch) ? {
        ...COLLECTIBLE_PRICE, date: epoch - COLLECTIBLE_AGE, url: COLLECTIBLE_URL,
      } : undefined);
    },

    // A domain handle resolves once its domain vouches for it
    resolve(handle) {
      const world = getWorld(state);
      const value = handle.toLowerCase();
      const isMatch = (handles?: Handle[]) => handles?.some((item) => item.value.toLowerCase() === value
        && (item.kind !== 'domain' || item.verification?.status === 'verified'));

      const user = [...world.users.values()].find(({ handles }) => isMatch(handles));
      if (user) return Promise.resolve({ peer: user.ref, users: [user] });

      const record = [...world.chats.values()].find(({ chat }) => chat.ref.kind !== 'user' && isMatch(chat.handles));
      return Promise.resolve(record ? { peer: record.chat.ref, chats: [record.chat] } : undefined);
    },

    commonChats: (ref) => Promise.resolve(COMMON_CHAT_PEERS.has(ref.id) ? COMMON_CHATS : []),
    top: () => Promise.resolve(TOP_PEERS),

    similar(ref) {
      const { users, chats } = getWorld(state);
      if (ref?.kind === 'user') {
        const bots = [...users.values()].filter((user) => user.isBot && user.ref.id !== ref.id);
        return Promise.resolve({ peers: bots.map((user) => user.ref), users: bots, total: bots.length });
      }

      const channels = [...chats.values()].map(({ chat }) => chat)
        .filter((chat) => chat.isBroadcast && chat.handles?.length && chat.ref.id !== ref?.id)
        .slice(0, SIMILAR_CHANNEL_COUNT);
      return Promise.resolve({ peers: channels.map((chat) => chat.ref), chats: channels, total: channels.length });
    },
  };
}

export function createContactsPort(state: MemoryState): ContactsPort {
  return {
    add({
      user, phone, firstName, lastName,
    }) {
      const { users } = getWorld(state);
      const known = user ? users.get(user.id)
        : [...users.values()].find((item) => item.phone && item.phone === phone?.replace(/\D/g, ''));
      return Promise.resolve(known && updateUser(state, known.ref.id, { firstName, lastName, isContact: true }));
    },

    remove({ id }) {
      updateUser(state, id, { isContact: undefined });
      return Promise.resolve();
    },

    list: () => Promise.resolve([...getWorld(state).users.values()].filter(({ isContact }) => isContact)),

    setNote({ id }, note) {
      updateProfileDetails(state, id, { note: note.text ? note : undefined });
      return Promise.resolve();
    },

    setCloseFriends(users) {
      const ids = new Set(users.map(({ id }) => id));
      [...getWorld(state).users.values()]
        .filter(({ ref, isCloseFriend }) => ids.has(ref.id) !== Boolean(isCloseFriend))
        .forEach(({ ref, isCloseFriend }) => {
          updateUser(state, ref.id, { isCloseFriend: isCloseFriend ? undefined : true });
        });
      return Promise.resolve();
    },
  };
}
