// SPDX-License-Identifier: GPL-3.0-only

import type {
  ChatFull, ChatMember, Handle, InviteLink, JoinRequest, NotifySettings, PeerRef, Presence, ProtocolChat,
  ProtocolMessage, ProtocolUser, ReactionSummary, ReadState, SavedDraft, Topic, UserFull, UserRef,
  WritingStyle,
} from '@laleo/protocol';

import type { ReactionSpec, Script } from './conversations';
import type { GeneratedName } from './people';

import { createRandom } from '../random';
import {
  ARABIC_SCRIPT,
  BOT_SCRIPT,
  CHANNEL_SCRIPT,
  GUILD_SCRIPT,
  LONG_CHAT_LINES,
  PERSIAN_GROUP_SCRIPT,
  PERSIAN_SCRIPT,
  SAVED_SCRIPT,
} from './conversations';
import { buildAvatar, buildMedia } from './media';
import { PLUS_TIER_ID } from './money';
import { buildGeneratedName, FEATURED_PEOPLE, PERSON_IDS } from './people';
import {
  buildShowcaseChats, FORUM_REF, NOTES_REF, READING_REF, SUPPER_REF, TALK_REF,
} from './showcase';
import { buildPeerStories, getStoryPeerIds } from './stories';
import { parseFormattedText } from './text';
import { TOUR_HANDLE, TOUR_REF } from './tour';

export const SELF_ID = '100';
export const SELF_REF: UserRef = { kind: 'user', id: SELF_ID };
export const PEERS = {
  leila: userRef(PERSON_IDS.leila),
  omar: userRef(PERSON_IDS.omar),
  alex: userRef(PERSON_IDS.alex),
  hana: userRef(PERSON_IDS.hana),
  helperBot: userRef(PERSON_IDS.helperBot),
  toolboxBot: userRef(PERSON_IDS.toolboxBot),
  bakery: userRef(PERSON_IDS.bakery),
  guild: { kind: 'channel', id: '101' },
  persianGroup: { kind: 'group', id: '102' },
  channel: { kind: 'channel', id: '103' },
  notes: NOTES_REF,
  talk: TALK_REF,
  forum: FORUM_REF,
  reading: READING_REF,
  supper: SUPPER_REF,
} as const satisfies Record<string, PeerRef>;

const TOOLBOX_BOT: ProtocolUser['bot'] = {
  canJoinGroups: true, inlinePlaceholder: 'Search the tea shelf', hasMainApp: true,
};
const PROFILE_DETAILS: [userId: string, details: Partial<UserFull>][] = [
  [PERSON_IDS.leila, {
    birthday: { day: 21, month: 3, year: 1994 },
    channel: NOTES_REF,
    note: { text: 'Prefers voice messages in the evening' },
  }],
];
const MINUTE = 60;
const DAY = 86400;
const LONG_CHAT_MESSAGE_COUNT = 5000;
const LONG_CHAT_SPAN_MINUTES = 60 * 24 * 60;
const GENERATED_CHAT_COUNT = 190;
const GENERATED_USER_ID_BASE = 1000;
const GENERATED_GROUP_ID_BASE = 2000;
const MUTED_FOREVER = 2147483647;
const WORLD_SEED = 20261120;
const GENERATED_MESSAGES_PER_CHAT = 6;
const LONG_CHAT_PHOTO_ID_BASE = 600_000;
const SELF_MENTION = '@nika';
const STATUS_CYCLE: Presence['state'][] = ['recently', 'offline', 'online', 'lastWeek', 'offline'];
const GROUP_SUFFIX: Record<GeneratedName['script'], string> = {
  latin: 'and friends', persian: 'و دوستان', arabic: 'والأصدقاء',
};
const CHANNEL_SUFFIX: Record<GeneratedName['script'], string> = {
  latin: 'Weekly', persian: 'هفتگی', arabic: 'أسبوعياً',
};
const GENERATED_LINES: Record<GeneratedName['script'], string[]> = {
  latin: ['See you tomorrow!', 'Sent the files 📎', 'Works on my machine 😄', 'Can we move the call to 4?',
    'Love it.', 'Shared the doc with you.'],
  persian: ['فردا می‌بینمت!', 'فایل‌ها رو فرستادم 📎', 'جلسه ساعت ۴ خوبه؟', 'عالی شد، ممنون 🙏',
    'لینک Figma رو چک کن.', 'باشه، خبرت می‌کنم.'],
  arabic: ['أراك غداً!', 'أرسلت الملفات 📎', 'هل يناسبك الساعة 4؟', 'رائع، شكراً 🙏', 'راجع رابط Figma من فضلك.',
    'تمام، سأخبرك.'],
};

export type ChatRecord = {
  chat: ProtocolChat;
  buildMessages: () => ProtocolMessage[];
  messages?: ProtocolMessage[];
  // Deleted messages do not give their ids back
  nextId?: number;
  read?: ReadState;
  notify?: NotifySettings;
  memberIds?: string[];
  isPinned?: true;
  isArchived?: true;
  about?: string;
  // Built from `memberIds` on first use
  members?: ChatMember[];
  topics?: Topic[];
  // By thread, for chats without topics
  threadReads?: Map<string, ReadState>;
  // The group with the comments of a channel, or the other way around
  linkedChat?: PeerRef;
  // The message of the linked group that the comments of a post hang from, by the post's id
  commentRoots?: Map<string, string>;
  // The current user is not in it, but can find it
  isUnlisted?: true;
  // The current user asked to join
  hasOwnRequest?: true;
  invites?: InviteLink[];
  requests?: JoinRequest[];
  // What only the profile and the management screens show
  details?: Partial<ChatFull>;
  // By thread, and `''` for the chat itself
  drafts?: Map<string, SavedDraft>;
  scheduled?: ProtocolMessage[];
  writingStyle?: WritingStyle;
};

export type World = {
  epoch: number;
  self: ProtocolUser;
  selfAbout: string;
  users: Map<string, ProtocolUser>;
  userAbout: Map<string, string>;
  // What only the profile shows
  userDetails: Map<string, Partial<UserFull>>;
  chats: Map<string, ChatRecord>;
};

export function getPeerKey(ref: PeerRef) {
  return `${ref.kind}:${ref.id}`;
}

// Builds a chat's history on first access
export function getChatMessages(record: ChatRecord) {
  if (!record.messages) {
    record.messages = record.buildMessages();
    record.read ||= { unreadCount: 0 };
  }

  return record.messages;
}

export function getLastMessage(record: ChatRecord): ProtocolMessage | undefined {
  const messages = getChatMessages(record);
  return messages[messages.length - 1];
}

// Ids grow with every message, even with one whose date puts it between older ones
export function getNextMessageId(record: ChatRecord) {
  record.nextId = Math.max(record.nextId ?? 0, ...getChatMessages(record).map(({ ref }) => Number(ref.id) + 1), 1);
  return String(record.nextId++);
}

// Two contacts also have domain handles: one their domain vouches for, one still being checked
function buildDomainHandles(personId: string, epoch: number): Handle[] {
  switch (personId) {
    case PERSON_IDS.alex:
      return [{
        value: 'alex@laleo.test',
        kind: 'domain',
        verification: { status: 'verified', method: 'dns', checkedAt: epoch - DAY },
      }];
    case PERSON_IDS.hana:
      return [{ value: 'hana@studio.laleo.test', kind: 'domain', verification: { status: 'pending' } }];
    default:
      return [];
  }
}

// The world is built once per adapter instance at `epoch` (Unix seconds) and then mutated by the ports
export function buildWorld(epoch: number, tour?: Script): World {
  const users = new Map<string, ProtocolUser>();
  const userAbout = new Map<string, string>();
  const userDetails = new Map(PROFILE_DETAILS);
  const chats = new Map<string, ChatRecord>();

  users.set(SELF_ID, {
    ref: SELF_REF,
    firstName: 'Nika',
    lastName: 'Farahani',
    phone: '15550100',
    handles: [{ value: 'nika', isEditable: true }, { value: 'nika_draws', isCollectible: true }],
    avatar: buildAvatar(SELF_REF),
  });

  FEATURED_PEOPLE.forEach((person) => {
    const ref = userRef(person.id);
    users.set(person.id, {
      ref,
      firstName: person.firstName,
      lastName: person.lastName,
      phone: person.phoneNumber,
      isPhoneCollectible: person.isCollector,
      handles: person.username
        ? [{ value: person.username, isCollectible: person.isCollector }, ...buildDomainHandles(person.id, epoch)]
        : undefined,
      isBot: person.isBot,
      bot: person.id === PERSON_IDS.toolboxBot ? TOOLBOX_BOT : undefined,
      isContact: person.isContact,
      isVerified: person.isVerified,
      tierId: person.isPremium ? PLUS_TIER_ID : undefined,
      avatar: person.hasPhoto ? buildAvatar(ref) : undefined,
      presence: buildPresence(person.status, epoch, person.minutesSinceSeen),
    });
    if (person.bio) userAbout.set(person.id, person.bio);
  });

  markStoryPeers(users, epoch);

  addChat(chats, {
    chat: { ref: SELF_REF },
    buildMessages: () => buildScriptMessages(SELF_REF, SAVED_SCRIPT, epoch),
  });
  addScriptedDirectChat(chats, PEERS.leila, PERSIAN_SCRIPT, epoch, { isPinned: true });
  addScriptedDirectChat(chats, PEERS.omar, ARABIC_SCRIPT, epoch);
  addChat(chats, {
    chat: { ref: PEERS.alex },
    buildMessages: () => buildLongChatMessages(PEERS.alex, epoch),
    read: { unreadCount: 2, lastReadInboxId: String(LONG_CHAT_MESSAGE_COUNT - 2) },
  });
  addScriptedDirectChat(chats, PEERS.helperBot, BOT_SCRIPT, epoch);

  const guildMembers = [SELF_ID, PERSON_IDS.priya, PERSON_IDS.mateo, PERSON_IDS.hana, PERSON_IDS.leila,
    PERSON_IDS.omar, PERSON_IDS.jonas, PERSON_IDS.yasmin];
  addChat(chats, {
    chat: {
      ref: PEERS.guild,
      title: 'Design Guild',
      memberCount: guildMembers.length,
      avatar: buildAvatar(PEERS.guild),
      handles: [{ value: 'design_guild' }],
    },
    buildMessages: () => buildScriptMessages(PEERS.guild, GUILD_SCRIPT, epoch),
    memberIds: guildMembers,
    isPinned: true,
  });

  addChat(chats, {
    chat: { ref: PEERS.persianGroup, title: 'تیم محصول', memberCount: 3 },
    buildMessages: () => buildScriptMessages(PEERS.persianGroup, PERSIAN_GROUP_SCRIPT, epoch),
    memberIds: [SELF_ID, PERSON_IDS.leila, PERSON_IDS.sina],
  });

  addChat(chats, {
    chat: {
      ref: PEERS.channel,
      title: 'Laleo Updates',
      memberCount: 2480,
      avatar: buildAvatar(PEERS.channel),
      handles: [{ value: 'laleo_updates' }, {
        value: 'laleo.test',
        kind: 'domain',
        verification: { status: 'verified', method: 'wellKnown', checkedAt: epoch - DAY },
      }],
      isVerified: true,
      isBroadcast: true,
    },
    buildMessages: () => buildScriptMessages(PEERS.channel, CHANNEL_SCRIPT, epoch, { isChannel: true }),
    notify: { mutedUntil: MUTED_FOREVER },
    about: 'Release notes, tips and previews. نکته‌ها و نسخه‌های تازه. ملاحظات الإصدار.',
  });

  if (tour) {
    addChat(chats, {
      chat: {
        ref: TOUR_REF,
        title: 'Tour',
        memberCount: 1,
        avatar: buildAvatar(TOUR_REF),
        handles: [{ value: TOUR_HANDLE }],
        isVerified: true,
        isBroadcast: true,
      },
      buildMessages: () => buildScriptMessages(TOUR_REF, tour, epoch, { isChannel: true }),
      read: buildScriptReadState(tour),
      isPinned: true,
    });
  }

  buildShowcaseChats(epoch).forEach(({
    chat, script, isChannel, ...rest
  }) => {
    addChat(chats, {
      ...rest,
      chat,
      buildMessages: () => buildScriptMessages(chat.ref, script, epoch, { isChannel }),
      read: buildScriptReadState(script),
    });
  });

  addGeneratedChats(chats, users, epoch);

  return {
    epoch,
    self: users.get(SELF_ID)!,
    selfAbout: 'Designing calm interfaces. طراحی رابط‌های آرام.',
    users,
    userAbout,
    userDetails,
    chats,
  };
}

function markStoryPeers(users: Map<string, ProtocolUser>, epoch: number) {
  [SELF_ID, ...getStoryPeerIds()].forEach((id) => {
    const { stories, lastReadId } = buildPeerStories(id, SELF_ID, epoch)!;
    const latestId = Math.max(...stories.map((story) => Number(story.id)));
    const hasUnread = id !== SELF_ID && Number(lastReadId ?? 0) < latestId;
    users.set(id, {
      ...users.get(id)!,
      stories: { latestId: String(latestId), hasUnread: hasUnread ? true : undefined },
    });
  });
}

function addChat(chats: Map<string, ChatRecord>, record: ChatRecord) {
  chats.set(getPeerKey(record.chat.ref), record);
}

function addScriptedDirectChat(
  chats: Map<string, ChatRecord>, ref: UserRef, script: Script, epoch: number, options?: { isPinned?: true },
) {
  addChat(chats, {
    chat: { ref },
    buildMessages: () => buildScriptMessages(ref, script, epoch),
    read: buildScriptReadState(script),
    isPinned: options?.isPinned,
  });
}

function buildScriptMessages(
  chat: PeerRef, script: Script, epoch: number, options?: { isChannel?: true },
): ProtocolMessage[] {
  return script.lines.map((line, index) => {
    const date = epoch - line.minutesAgo * MINUTE;
    const isOutgoing = line.from === 'me';
    const isMentioned = line.text?.includes(SELF_MENTION);

    return {
      ref: { chat, id: String(index + 1) },
      date,
      sender: options?.isChannel ? chat : isOutgoing ? SELF_REF : userRef(line.from),
      isOutgoing: isOutgoing ? true : undefined,
      text: line.text ? parseFormattedText(line.text) : undefined,
      media: line.media ? buildMedia(line.media) : undefined,
      replyTo: line.replyTo !== undefined ? String(line.replyTo + 1) : undefined,
      albumId: line.groupedId,
      editedAt: line.isEdited ? date + MINUTE : undefined,
      isPinned: line.isPinned,
      isMentioned: isMentioned ? true : undefined,
      hasUnreadMention: isMentioned && index > script.lastReadIndex ? true : undefined,
      reactions: line.reactions ? buildReactions(line.reactions) : undefined,
      viewCount: line.views,
      ...line.extra,
    };
  });
}

function buildScriptReadState(script: Script): ReadState {
  const lastReadId = script.lastReadIndex + 1;
  const unreadLines = script.lines.slice(lastReadId).filter((line) => line.from !== 'me');
  const unreadMentionIds = script.lines
    .map((line, index) => ({ line, id: index + 1 }))
    .filter(({ line, id }) => id > lastReadId && line.text?.includes(SELF_MENTION))
    .map(({ id }) => String(id));

  return {
    unreadCount: unreadLines.length,
    lastReadInboxId: lastReadId ? String(lastReadId) : undefined,
    lastReadOutboxId: String(script.lines.length),
    unreadMentionIds: unreadMentionIds.length ? unreadMentionIds : undefined,
  };
}

function buildReactions(reactions: ReactionSpec[]): ReactionSummary {
  let chosenOrder = 0;
  return {
    isListVisible: true,
    results: reactions.map(({ emoticon, count, isChosen }) => ({
      reaction: { emoji: emoticon },
      count,
      chosenOrder: isChosen ? chosenOrder++ : undefined,
    })),
  };
}

// A long, steady conversation for scrolling: about one message an hour over two months, with replies, photos and
// a day separator every day
function buildLongChatMessages(chat: UserRef, epoch: number): ProtocolMessage[] {
  const random = createRandom(WORLD_SEED);
  const step = (LONG_CHAT_SPAN_MINUTES * MINUTE) / LONG_CHAT_MESSAGE_COUNT;

  return Array.from({ length: LONG_CHAT_MESSAGE_COUNT }, (_, index) => {
    const id = index + 1;
    const date = Math.round(epoch - (LONG_CHAT_MESSAGE_COUNT - index) * step);
    const isOutgoing = random.chance(0.45);
    const hasPhoto = id % 37 === 0;
    const replyTo = id > 20 && id % 13 === 0 ? id - random.int(2, 12) : undefined;
    const text = parseFormattedText(LONG_CHAT_LINES[random.int(0, LONG_CHAT_LINES.length - 1)]);

    return {
      ref: { chat, id: String(id) },
      date,
      sender: isOutgoing ? SELF_REF : chat,
      isOutgoing: isOutgoing ? true : undefined,
      text,
      media: hasPhoto ? buildMedia({
        kind: 'photo', id: String(LONG_CHAT_PHOTO_ID_BASE + id), width: 1200, height: 900,
      }) : undefined,
      replyTo: replyTo ? String(replyTo) : undefined,
    };
  });
}

function addGeneratedChats(chats: Map<string, ChatRecord>, users: Map<string, ProtocolUser>, epoch: number) {
  const random = createRandom(WORLD_SEED + 1);

  for (let index = 0; index < GENERATED_CHAT_COUNT; index++) {
    const name = buildGeneratedName(index);
    const minutesAgo = 600 + index * 330 + random.int(0, 300);
    const isMuted = index % 9 === 4;
    const isArchived = index % 23 === 11;
    const unreadCount = index % 5 === 2 ? random.int(1, 40) : 0;

    let chat: ProtocolChat;
    let senders: PeerRef[];
    if (index % 17 === 8) {
      chat = {
        ref: { kind: 'channel', id: String(GENERATED_GROUP_ID_BASE + index) },
        title: `${name.lastName} ${CHANNEL_SUFFIX[name.script]}`,
        memberCount: random.int(100, 90_000),
        isBroadcast: true,
      };
      senders = [chat.ref];
    } else if (index % 7 === 3) {
      chat = {
        ref: { kind: 'group', id: String(GENERATED_GROUP_ID_BASE + index) },
        title: `${name.firstName} ${GROUP_SUFFIX[name.script]}`,
        memberCount: random.int(3, 40),
      };
      senders = [SELF_REF, userRef(PERSON_IDS.priya), userRef(PERSON_IDS.sina), userRef(PERSON_IDS.yasmin)];
    } else {
      const user = buildGeneratedUser(GENERATED_USER_ID_BASE + index, name, index, epoch);
      users.set(user.ref.id, user);
      chat = { ref: user.ref };
      senders = [SELF_REF, user.ref];
    }

    addChat(chats, {
      chat,
      buildMessages: () => buildGeneratedMessages(chat.ref, name, senders, minutesAgo, index, epoch),
      read: {
        unreadCount, lastReadInboxId: unreadCount ? undefined : String(GENERATED_MESSAGES_PER_CHAT),
      },
      notify: isMuted ? { mutedUntil: MUTED_FOREVER } : undefined,
      isArchived: isArchived ? true : undefined,
    });
  }
}

function buildGeneratedMessages(
  chat: PeerRef, name: GeneratedName, senders: PeerRef[], minutesAgo: number, seed: number, epoch: number,
): ProtocolMessage[] {
  const lines = GENERATED_LINES[name.script];

  return Array.from({ length: GENERATED_MESSAGES_PER_CHAT }, (_, index) => {
    const sender = senders[(index + seed) % senders.length];
    const isOutgoing = sender.kind === 'user' && sender.id === SELF_ID;
    return {
      ref: { chat, id: String(index + 1) },
      date: epoch - (minutesAgo + (GENERATED_MESSAGES_PER_CHAT - index) * 7) * MINUTE,
      sender,
      isOutgoing: isOutgoing ? true : undefined,
      text: parseFormattedText(lines[(index + seed) % lines.length]),
    };
  });
}

function buildGeneratedUser(id: number, name: GeneratedName, index: number, epoch: number): ProtocolUser {
  const ref = userRef(String(id));
  return {
    ref,
    firstName: name.firstName,
    lastName: name.lastName,
    phone: `1555${String(id).padStart(7, '0')}`,
    isContact: index % 2 === 0 ? true : undefined,
    avatar: index % 3 === 0 ? buildAvatar(ref) : undefined,
    presence: buildPresence(STATUS_CYCLE[index % STATUS_CYCLE.length], epoch, index * 7),
  };
}

function buildPresence(state: Presence['state'], epoch: number, minutesSinceSeen = 0): Presence {
  switch (state) {
    case 'online':
      return { state, expiresAt: epoch + 5 * MINUTE };
    case 'offline':
      return { state, lastSeenAt: epoch - minutesSinceSeen * MINUTE };
    default:
      return { state };
  }
}

function userRef(id: string): UserRef {
  return { kind: 'user', id };
}
