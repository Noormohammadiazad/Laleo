// SPDX-License-Identifier: GPL-3.0-only

import type {
  Article, BotInfo, BusinessProfile, ChatFull, ChatMembership, InterestCategory, InviteLink, JoinRequest, LinkPreview,
  NamedApp,
  PeerRef, Poll, ProfileWidget, ProtocolChat, SavedDraft, StickerMedia, TodoList, Topic, UserRef,
} from '@laleo/protocol';

import type { Script, ScriptLine } from './conversations';

import { buildAvatar, buildCustomEmoji, buildMedia } from './media';
import { PERSON_IDS } from './people';
import { parseFormattedText } from './text';

// Chats that show what messages alone do not: a channel of the current user with comments, a group they run, a group
// with topics, and a bot. They are older than the first screens of the chat list.

export const NOTES_REF: PeerRef = { kind: 'channel', id: '104' };
export const TALK_REF: PeerRef = { kind: 'channel', id: '105' };
export const FORUM_REF: PeerRef = { kind: 'channel', id: '106' };
export const READING_REF: PeerRef = { kind: 'channel', id: '107' };
export const SUPPER_REF: PeerRef = { kind: 'channel', id: '108' };
export const FIELD_REF: PeerRef = { kind: 'channel', id: '109' };
export const GENERAL_TOPIC_ID = 'topic-general';
export const NOTES_INVITE_HASH = 'notes-studio';
export const OPEN_INVITE_HASH = 'reading-club';
export const APPROVAL_INVITE_HASH = 'supper-club';
export const CHAT_LINK_SLUG = 'order-bread';
export const ARTICLE_URL = 'https://journal.laleo.example/calm-interfaces';
export const APP_URL = 'https://toolbox.laleo.example/app';
export const NAMED_APP: NamedApp = {
  name: 'timer', title: 'Tea Timer', description: 'Counts down while the tea steeps.', isMessageAccessRequested: true,
};

const SELF: UserRef = { kind: 'user', id: '100' };
const DAY = 86400;
const DAYS_AGO = 24 * 60;
const GRID_BLUE = 0x6FB9F0;
const GRID_GREEN = 0x8EEE98;
const GRID_PINK = 0xFF93B2;
const HOURS_OPEN = [7 * 60, 19 * 60];
const OPEN_DAYS = 6;
// The post at this line of the channel has comments
const DISCUSSED_POST_ID = '2';
// The same post in the group, which its comments hang from
export const COMMENTS_ROOT_ID = '1';

export const POLL: Poll = {
  id: 'poll-venue',
  question: { text: 'Where do we meet on Thursday?' },
  options: [
    { id: 'library', text: { text: 'The library 📚' }, voteCount: 3 },
    { id: 'cafe', text: { text: 'کافه‌ی سر کوچه ☕' }, voteCount: 5 },
    { id: 'park', text: { text: 'الحديقة 🌳' }, voteCount: 1 },
  ],
  isPublic: true,
  isOwn: true,
  canAddOptions: true,
  totalVoters: 9,
  recentVoters: [person('leila'), person('omar'), person('hana')],
};

export const QUIZ: Poll = {
  id: 'poll-quiz',
  question: { text: 'Which script joins its letters?' },
  options: [
    { id: 'arabic', text: { text: 'العربية' } }, { id: 'latin', text: { text: 'Latin' } },
    { id: 'hebrew', text: { text: 'עברית' } },
  ],
  isQuiz: true,
  isVoteFinal: true,
  totalVoters: 4,
  explanation: { text: 'Arabic letters change shape with their neighbors.' },
};
export const QUIZ_ANSWER_ID = 'arabic';
// Hidden from the current user until they vote
export const QUIZ_VOTE_COUNTS: Record<string, number> = { arabic: 3, latin: 1, hebrew: 0 };

const TODO: TodoList = {
  title: { text: 'Before the workshop' },
  items: [
    { id: 1, text: { text: 'Book the room' }, doneBy: person('hana'), doneAt: 1 },
    { id: 2, text: { text: 'چاپ کارت‌ها' } },
    { id: 3, text: { text: 'Bring the projector' } },
  ],
  canOthersAdd: true,
  canOthersComplete: true,
};

export const ARTICLE: Article = {
  viewCount: 5400,
  blocks: [
    { type: 'title', text: { text: 'Calm interfaces' } },
    { type: 'subtitle', text: { text: 'What an app can leave out' } },
    { type: 'byline', author: { text: 'Hana Sato' }, publishedAt: 1_795_000_000 },
    {
      type: 'media',
      media: buildMedia({
        kind: 'photo', id: '5601', width: 1200, height: 675,
      }),
      caption: { text: 'A desk by the window' },
    },
    { type: 'heading', level: 2, text: { text: 'Less motion' } },
    { type: 'paragraph', text: parseFormattedText('Movement should **explain** a change, never __decorate__ it.') },
    { type: 'list', items: [{ text: { text: 'One accent color' } }, { text: { text: 'Room around text' } }] },
    { type: 'quote', text: { text: 'سادگی، نتیجه‌ی حذف است.' }, caption: { text: 'لیلا احمدی' } },
    {
      type: 'table',
      isBordered: true,
      rows: [
        [{ text: { text: 'Duration' }, isHeader: true }, { text: { text: 'Use' }, isHeader: true }],
        [{ text: { text: '150 ms' } }, { text: { text: 'Buttons' } }],
        [{ text: { text: '250 ms' } }, { text: { text: 'Screens' } }],
      ],
    },
    { type: 'code', text: { text: 'transition: opacity 150ms ease;' }, language: 'css' },
    { type: 'divider' },
    {
      type: 'details',
      title: { text: 'Notes' },
      blocks: [{ type: 'paragraph', text: { text: 'Measured on a phone.' } }],
    },
  ],
};

export const LINK_PREVIEW: LinkPreview = {
  url: ARTICLE_URL,
  siteName: 'Laleo Journal',
  title: 'Calm interfaces',
  description: 'What an app can leave out, and why less motion reads as more care.',
  media: buildMedia({
    kind: 'photo', id: '5602', width: 800, height: 450,
  }),
  article: ARTICLE,
};

// A message of its own, sent only in part
export const REPORT_ARTICLE: Article = {
  blocks: [
    { type: 'heading', level: 1, text: { text: 'Weekly report' } },
    { type: 'paragraph', text: parseFormattedText('Search is **twice as fast** as last week.') },
    {
      type: 'list', isOrdered: true, items: [{ text: { text: 'Index built in the background' } },
        { text: { text: 'Results grouped by chat' } }],
    },
    { type: 'heading', level: 2, text: { text: 'Next' } },
    { type: 'paragraph', text: { text: 'Offline search, and highlights in long messages.' } },
  ],
};
const PARTIAL_REPORT: Article = { blocks: REPORT_ARTICLE.blocks.slice(0, 2), isPartial: true };

export const WIDGET_HTML = '<!doctype html><meta charset="utf-8"><style>body{margin:0;display:grid;place-items:center;'
  + 'height:100vh;font:600 1.25rem system-ui;color:#fff;background:linear-gradient(135deg,#0d9488,#6366f1)}'
  + '</style><p id="status">Tap to brew</p><script>document.body.onclick=()=>{'
  + 'document.getElementById("status").textContent="Brewing…"}</script>';

const LONG_NOTE = 'We tried three layouts for the media viewer this week. The first kept the toolbar on top of the '
  + 'picture, which hid faces in portraits. The second moved it below, and thumbs could reach every button without '
  + 'covering the picture. The third dropped the toolbar until the user taps, which testers found calm but hard to '
  + 'discover.\n\nWe will ship the second one. It needs one more pass for right-to-left languages, because the share '
  + 'button should mirror and the play button should not. Leila will check the Persian build on Wednesday, and Omar '
  + 'the Arabic one.\n\nPerformance is good on every device we tested, including the oldest phone in the drawer. The '
  + 'only open question is the caption: it can cover up to a third of the picture when it is long. Hana suggests '
  + 'folding it after four lines and opening it with a tap, like the web version does today.';

export const BOT_INFO: BotInfo = {
  description: 'I show what bots can do here: buttons, keyboards, apps and small widgets.',
  commands: [
    { command: 'start', description: 'Say hello' }, { command: 'tea', description: 'Start a tea timer' },
  ],
  menuApp: { title: 'Open', url: APP_URL },
};

export const PROFILE_WIDGET: ProfileWidget = {
  html: '<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:1.5rem;font:1rem system-ui;color:#fff;'
    + 'background:linear-gradient(160deg,#0f766e,#4f46e5)}h1{font-size:1.5rem;margin:0 0 .25rem}ul{padding:0;'
    + 'margin:1rem 0 0;list-style:none}li{padding:.75rem 1rem;margin-top:.5rem;border-radius:.75rem;'
    + 'background:rgba(255,255,255,.16)}</style><h1>Toolbox</h1><p id="status">Pick a tea to brew</p><ul>'
    + '<li>Black, 4 minutes<li>Green, 2 minutes<li>Mint, 6 minutes</ul><script>document.querySelectorAll("li")'
    + '.forEach((item)=>{item.onclick=()=>{document.getElementById("status").textContent='
    + '"Brewing: "+item.textContent}})</script>',
  canQuery: true,
  sharedData: '{"cups":3}',
};

export const BUSINESS_PROFILE: BusinessProfile = {
  address: 'خیابان ولیعصر، پلاک ۱۲',
  coordinates: { latitude: 35.7219, longitude: 51.4097 },
  hours: {
    timeZone: 'Asia/Tehran',
    ranges: Array.from({ length: OPEN_DAYS }, (_, day) => ({
      start: day * DAYS_AGO + HOURS_OPEN[0], end: day * DAYS_AGO + HOURS_OPEN[1],
    })),
  },
  intro: { title: 'نان تازه، هر صبح', text: 'سفارش‌ها تا ساعت ۵ عصر برای فردا ثبت می‌شوند.' },
};

const NOTES_SCRIPT: Script = {
  lastReadIndex: 3,
  lines: [
    {
      from: 'channel',
      minutesAgo: 34 * DAYS_AGO,
      views: 640,
      text: 'A quiet place for sketches and half-finished ideas.',
    },
    {
      from: 'channel',
      minutesAgo: 31 * DAYS_AGO,
      views: 1420,
      text: 'New sketch: a composer that grows with the text. What would you change?',
      media: {
        kind: 'photo', id: '5603', width: 1200, height: 800,
      },
      extra: {
        shareCount: 12,
        comments: { chat: TALK_REF, count: 3, recent: [SELF, person('omar'), person('hana')] },
      },
    },
    {
      from: 'channel',
      minutesAgo: 29 * DAYS_AGO,
      views: 1180,
      text: LONG_NOTE,
      extra: { shareCount: 5, summaryLanguage: 'en' },
    },
    {
      from: 'channel',
      minutesAgo: 28 * DAYS_AGO,
      views: 990,
      text: `Worth a read: ${ARTICLE_URL}`,
      extra: { linkPreview: LINK_PREVIEW },
    },
  ],
};

// A channel the user does not follow; its posts are the feed's recommendations
const FIELD_SCRIPT: Script = {
  lastReadIndex: 3,
  lines: [
    {
      from: 'channel',
      minutesAgo: 9 * DAYS_AGO,
      views: 5120,
      text: 'The first swifts are back over the harbour. They sleep on the wing and will not land for months.',
      media: {
        kind: 'photo', id: '5701', width: 1400, height: 900,
      },
    },
    {
      from: 'channel',
      minutesAgo: 6 * DAYS_AGO,
      views: 4380,
      text: 'امروز در جنگل‌های ابر، مه تا ظهر روی درخت‌ها ماند. صدای دارکوب از هر طرف می‌آمد.',
    },
    {
      from: 'channel',
      minutesAgo: 4 * DAYS_AGO,
      views: 3975,
      text: 'بعد المطر تفوح رائحة الزعتر البري في كل الوادي. أفضل وقت للمشي هو الصباح الباكر.',
      media: {
        kind: 'photo', id: '5702', width: 1200, height: 1200,
      },
    },
    {
      from: 'channel',
      minutesAgo: 1.5 * DAYS_AGO,
      views: 2210,
      text: 'Tide pools: go an hour before low water, step on bare rock, and put every stone back the way it was.',
    },
  ],
};

export const INTEREST_CATEGORIES: InterestCategory[] = [
  { id: 'nature', title: 'Nature', emoji: '🌿' },
  { id: 'design', title: 'Design', emoji: '🎨' },
  { id: 'cooking', title: 'Cooking', emoji: '🍳' },
  { id: 'books', title: 'Books', emoji: '📚' },
  { id: 'travel', title: 'Travel', emoji: '🧭' },
  { id: 'music', title: 'Music', emoji: '🎧' },
];

const TALK_SCRIPT: Script = {
  lastReadIndex: 8,
  lines: [
    {
      from: 'channel',
      minutesAgo: 31 * DAYS_AGO,
      text: 'New sketch: a composer that grows with the text. What would you change?',
      media: {
        kind: 'photo', id: '5603', width: 1200, height: 800,
      },
      extra: { sender: NOTES_REF, forward: { date: 0, sender: NOTES_REF } },
    },
    comment(PERSON_IDS.hana, 30.9, 'The send button could stay in place while it grows.'),
    comment(PERSON_IDS.omar, 30.8, 'أحب الحركة، لكنها طويلة قليلاً.'),
    comment('me', 30.5, 'Good point, I will shorten it to 150 ms.'),
    { from: PERSON_IDS.priya, minutesAgo: 30 * DAYS_AGO, text: 'Shall we meet in person this month?' },
    { from: 'me', minutesAgo: 29.9 * DAYS_AGO, extra: { poll: POLL } },
    { from: PERSON_IDS.jonas, minutesAgo: 29.8 * DAYS_AGO, extra: { poll: QUIZ } },
    { from: PERSON_IDS.hana, minutesAgo: 29.7 * DAYS_AGO, extra: { todo: TODO } },
    {
      from: PERSON_IDS.mateo,
      minutesAgo: 29.6 * DAYS_AGO,
      media: undefined,
      extra: {
        media: {
          type: 'location', latitude: 52.3676, longitude: 4.9041, title: 'Studio', address: 'Herengracht 1',
        },
      },
    },
  ],
};

const FORUM_SCRIPT: Script = {
  lastReadIndex: 8,
  lines: [
    topicLine(PERSON_IDS.priya, 40, GENERAL_TOPIC_ID, 'Welcome! Pick a topic, or start one.'),
    {
      from: PERSON_IDS.priya,
      minutesAgo: 39 * DAYS_AGO,
      extra: { thread: 'topic-birds', event: { type: 'topicCreated', title: 'Birds', iconColor: GRID_BLUE } },
    },
    topicLine(PERSON_IDS.jonas, 38, 'topic-birds', 'A kingfisher by the canal this morning!'),
    topicLine('me', 37.9, 'topic-birds', 'Lucky! Did you get a picture?'),
    {
      from: PERSON_IDS.leila,
      minutesAgo: 37 * DAYS_AGO,
      extra: { thread: 'topic-plants', event: { type: 'topicCreated', title: 'گیاهان', iconColor: GRID_GREEN } },
    },
    topicLine(PERSON_IDS.leila, 36, 'topic-plants', 'لاله‌های وحشی این هفته باز شدند 🌷'),
    {
      from: PERSON_IDS.priya,
      minutesAgo: 35 * DAYS_AGO,
      extra: { thread: 'topic-archive', event: { type: 'topicCreated', title: 'Last year', iconColor: GRID_PINK } },
    },
    topicLine(PERSON_IDS.priya, 34, 'topic-archive', 'Everything from last season is here.'),
    topicLine(PERSON_IDS.jonas, 33, GENERAL_TOPIC_ID, 'Walk on Sunday, nine o\'clock at the bridge.'),
    topicLine(PERSON_IDS.jonas, 32, 'topic-birds', '@nika here it is, a bit blurry.'),
  ],
};

const TOOLBOX_SCRIPT: Script = {
  lastReadIndex: 7,
  lines: [
    { from: 'me', minutesAgo: 45 * DAYS_AGO, text: '/start' },
    {
      from: PERSON_IDS.toolboxBot,
      minutesAgo: 45 * DAYS_AGO,
      text: 'Pick a button and see what happens.',
      extra: {
        buttons: [
          [{ text: 'Count: 0', action: { type: 'callback', payload: 'count' } },
            { text: 'Fortune', style: 'primary', action: { type: 'callback', payload: 'fortune' } }],
          [{ text: 'Open the app', action: { type: 'app', url: APP_URL } },
            { text: 'Copy the code', action: { type: 'copy', text: 'TEA-2026' } }],
          [{ text: 'Read the journal', action: { type: 'signIn', url: 'https://journal.laleo.example/login', id: 1 } },
            { text: 'Search here', action: { type: 'inlineQuery', text: 'tea', isSameChat: true } }],
        ],
      },
    },
    {
      from: PERSON_IDS.toolboxBot,
      minutesAgo: 44 * DAYS_AGO,
      text: 'Or answer with the keyboard.',
      extra: {
        keyboard: {
          rows: [
            [{ text: 'Green tea', action: { type: 'text' } }, { text: 'چای سیاه', action: { type: 'text' } }],
            [{ text: 'Share a friend', action: { type: 'sharePeers', id: 1, kind: 'user', maxCount: 1 } }],
          ],
          placeholder: 'Which tea?',
        },
      },
    },
    { from: PERSON_IDS.toolboxBot, minutesAgo: 43 * DAYS_AGO, extra: { article: PARTIAL_REPORT } },
    {
      from: PERSON_IDS.toolboxBot,
      minutesAgo: 42 * DAYS_AGO,
      extra: {
        widget: {
          id: 'widget-tea', html: WIDGET_HTML, width: 320, height: 160, canQuery: true, sharedData: '{"cups":3}',
        },
      },
    },
    { from: PERSON_IDS.toolboxBot, minutesAgo: 41 * DAYS_AGO, media: { kind: 'voice', id: '5604', duration: 7 } },
    {
      from: PERSON_IDS.toolboxBot,
      minutesAgo: 41 * DAYS_AGO,
      extra: { viaBot: person('helperBot') },
      text: 'A message can also come through another bot.',
    },
    { from: PERSON_IDS.toolboxBot, minutesAgo: 41 * DAYS_AGO, text: 'That is all for now.' },
  ],
};

const READING_SCRIPT: Script = {
  lastReadIndex: 1,
  lines: [
    { from: PERSON_IDS.priya, minutesAgo: 50 * DAYS_AGO, text: 'This month: a book under two hundred pages.' },
    { from: PERSON_IDS.yasmin, minutesAgo: 49 * DAYS_AGO, text: 'أقترح مجموعة قصص قصيرة.' },
  ],
};

export type ShowcaseChat = {
  chat: ProtocolChat;
  script: Script;
  isChannel?: true;
  isUnlisted?: true;
  about?: string;
  memberIds?: string[];
  linkedChat?: PeerRef;
  topics?: Topic[];
  invites?: InviteLink[];
  requests?: JoinRequest[];
  details?: Partial<ChatFull>;
  drafts?: Map<string, SavedDraft>;
};

export function buildShowcaseChats(epoch: number): ShowcaseChat[] {
  const owner: ChatMembership = { role: 'owner' };
  return [
    {
      chat: {
        ref: NOTES_REF,
        title: 'Studio Notes',
        memberCount: 1840,
        avatar: buildAvatar(NOTES_REF),
        handles: [{ value: 'studio_notes', isEditable: true }],
        isBroadcast: true,
        membership: owner,
      },
      script: NOTES_SCRIPT,
      isChannel: true,
      about: 'Sketches, half-finished ideas and what became of them.',
      memberIds: [SELF.id, PERSON_IDS.hana, PERSON_IDS.omar, PERSON_IDS.leila],
      linkedChat: TALK_REF,
      details: { canViewStatistics: true },
      drafts: new Map([['', { text: { text: 'Next up: how captions fold' }, date: epoch - 27 * DAY }]]),
      invites: [{
        hash: NOTES_INVITE_HASH, isPrimary: true, creator: SELF, createdAt: epoch - 60 * DAY, useCount: 214,
      }],
    },
    {
      chat: {
        ref: TALK_REF, title: 'Studio Talk', memberCount: 6, membership: owner, hasCall: true,
      },
      script: TALK_SCRIPT,
      memberIds: [SELF.id, PERSON_IDS.hana, PERSON_IDS.omar, PERSON_IDS.priya, PERSON_IDS.jonas, PERSON_IDS.mateo],
      linkedChat: NOTES_REF,
      details: { canViewStatistics: true },
      invites: [
        {
          hash: 'talk-studio', isPrimary: true, creator: SELF, createdAt: epoch - 60 * DAY, useCount: 4,
        },
        {
          hash: 'talk-workshop',
          title: 'Workshop guests',
          creator: SELF,
          createdAt: epoch - 20 * DAY,
          maxUses: 20,
          useCount: 2,
          isApprovalNeeded: true,
        },
      ],
      requests: [
        { user: person('yasmin'), requestedAt: epoch - 2 * DAY, about: 'أعمل على خطوط عربية.' },
        { user: person('sina'), requestedAt: epoch - DAY },
      ],
    },
    {
      chat: {
        ref: FORUM_REF,
        title: 'Field Notes',
        memberCount: 5,
        avatar: buildAvatar(FORUM_REF),
        topics: { generalId: GENERAL_TOPIC_ID },
        membership: {
          role: 'admin', rights: ['changeInfo', 'deleteMessages', 'pinMessages', 'manageTopics', 'addMembers'],
        },
      },
      script: FORUM_SCRIPT,
      memberIds: [SELF.id, PERSON_IDS.priya, PERSON_IDS.jonas, PERSON_IDS.leila, PERSON_IDS.yasmin],
      topics: [
        buildTopic(GENERAL_TOPIC_ID, 'General', epoch - 40 * DAY, 9),
        { ...buildTopic('topic-birds', 'Birds', epoch - 39 * DAY, 4), iconColor: GRID_BLUE, isPinned: true },
        { ...buildTopic('topic-plants', 'گیاهان', epoch - 37 * DAY, 6), iconColor: GRID_GREEN },
        { ...buildTopic('topic-archive', 'Last year', epoch - 35 * DAY, 8), iconColor: GRID_PINK, isClosed: true },
      ],
    },
    { chat: { ref: person('toolboxBot') }, script: TOOLBOX_SCRIPT },
    {
      chat: {
        ref: READING_REF,
        title: 'Reading Club',
        memberCount: 41,
        handles: [{ value: 'reading_club' }],
        membership: { role: 'none' },
      },
      script: READING_SCRIPT,
      isUnlisted: true,
      about: 'One short book a month.',
      memberIds: [PERSON_IDS.priya, PERSON_IDS.mateo, PERSON_IDS.yasmin],
      invites: [{ hash: OPEN_INVITE_HASH, isPrimary: true, createdAt: epoch - 90 * DAY }],
    },
    {
      chat: {
        ref: FIELD_REF,
        title: 'Field Notes',
        memberCount: 18_400,
        avatar: buildAvatar(FIELD_REF),
        handles: [{ value: 'field_notes' }],
        isBroadcast: true,
        membership: { role: 'none' },
      },
      script: FIELD_SCRIPT,
      isChannel: true,
      isUnlisted: true,
      about: 'What grows, flies and swims nearby.',
    },
    {
      chat: {
        ref: SUPPER_REF, title: 'Supper Club', memberCount: 12, isApprovalNeeded: true, membership: { role: 'none' },
      },
      script: { lines: [], lastReadIndex: -1 },
      isUnlisted: true,
      about: 'We cook on Fridays.',
      memberIds: [PERSON_IDS.jonas, PERSON_IDS.hana],
      invites: [{ hash: APPROVAL_INVITE_HASH, isPrimary: true, createdAt: epoch - 90 * DAY, isApprovalNeeded: true }],
    },
  ];
}

// The comments of the channel's posts, by the post's id
export function getCommentsRootId(postId: string) {
  return postId === DISCUSSED_POST_ID ? COMMENTS_ROOT_ID : undefined;
}

export function getDiscussedPostId() {
  return DISCUSSED_POST_ID;
}

export const CUSTOM_EMOJIS: StickerMedia[] = ['🌿', '🫖', '🎨', '🪴', '📚', '🧭'].map(buildCustomEmoji);

function buildTopic(id: string, title: string, createdAt: number, lastReadId: number): Topic {
  return {
    id, title, createdAt, read: { unreadCount: 0, lastReadInboxId: String(lastReadId) },
  };
}

function comment(from: string, daysAgo: number, text: string): ScriptLine {
  return {
    from, minutesAgo: daysAgo * DAYS_AGO, text, replyTo: 0, extra: { thread: COMMENTS_ROOT_ID },
  };
}

function topicLine(from: string, daysAgo: number, thread: string, text: string): ScriptLine {
  return {
    from, minutesAgo: daysAgo * DAYS_AGO, text, extra: { thread },
  };
}

function person(name: keyof typeof PERSON_IDS) {
  return { kind: 'user' as const, id: PERSON_IDS[name] };
}
