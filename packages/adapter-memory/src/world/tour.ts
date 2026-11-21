// SPDX-License-Identifier: GPL-3.0-only

import type { PeerRef } from '@laleo/protocol';

import type { Script } from './conversations';

import { PERSON_IDS } from './people';

// What a demo knows about the app around it
export type DemoOptions = {
  appName: string;
  // Starts links to the app's own screens, such as `laleo://`
  appLinkPrefix: string;
  sourceUrl: string;
};

export const TOUR_REF: PeerRef = { kind: 'channel', id: '110' };
export const TOUR_HANDLE = 'laleo_tour';

// The pinned channel that shows visitors of a demo around. Its posts are unread, so it opens at the first one.
export function buildTourScript({ appName, appLinkPrefix, sourceUrl }: DemoOptions, webPrefix: string): Script {
  const posts = [
    `**Welcome to ${appName}** 👋\n\nThis is the real app. Its backend is made up and runs inside this tab, so `
    + 'nothing you write leaves your browser, and a reload starts the story over.',

    `**به ${appName} خوش آمدید** 👋\n\nاین خودِ برنامه است. سرورش ساختگی است و داخل همین صفحه اجرا می‌شود؛ `
    + 'هیچ نوشته‌ای از مرورگر شما بیرون نمی‌رود و با بارگذاری دوباره‌ی صفحه، همه‌چیز از نو شروع می‌شود.',

    `**أهلاً بكم في ${appName}** 👋\n\nهذا هو التطبيق الحقيقي. خادمه وهمي ويعمل داخل هذه الصفحة، فلا يغادر `
    + 'متصفحكم أي شيء تكتبونه، وإعادة تحميل الصفحة تبدأ القصة من جديد.',

    '**Write to someone**\n\n'
    + `[Alex](${webPrefix}alexm) speaks English, [لیلا](${webPrefix}leila_ahmadi) Persian and `
    + `[عمر](${webPrefix}omar_haddad) Arabic. They read what you send, type for a while and answer.`,

    '**Look around**\n\n'
    + '• Stories wait above the chat list\n'
    + '• The phone in the header of a chat starts a call\n'
    + `• [Toolbox](${webPrefix}toolbox_bot) shows buttons, an app and a widget\n`
    + '• Money, in the main menu, is a wallet with four assets',

    '**Make it yours**\n\n'
    + `• [Themes and wallpapers](${appLinkPrefix}settings/appearance)\n`
    + `• [English, فارسی and العربية](${appLinkPrefix}settings/language): the whole app turns around\n`
    + `• [Folders](${appLinkPrefix}settings/folders) and [animations](${appLinkPrefix}settings/power-saving)`,

    '**Try the front door**\n\n'
    + `[Log out](${appLinkPrefix}settings/edit/log-out) to see every way to sign in. A card on those screens lists `
    + 'the codes and brings you back.',

    `**Put your own backend behind it**\n\nEverything here comes from one adapter. Write yours: ${sourceUrl}`,
  ];

  return {
    lastReadIndex: -1,
    lines: posts.map((text, index) => ({
      from: 'channel', minutesAgo: posts.length - index, text, views: 1,
    })),
  };
}

const ENGLISH_ANSWERS = [
  'Nice! 😄',
  'Sounds good to me.',
  'Give me a minute, I will have a look.',
  'Ha, I was about to write the same.',
  'Can you send a picture?',
  'Deal 🤝',
];
const PERSIAN_ANSWERS = [
  'چه خوب! 😄',
  'موافقم.',
  'یه لحظه، الان نگاه می‌کنم.',
  'اتفاقاً می‌خواستم همین رو بگم.',
  'عکسش رو هم می‌فرستی؟',
  'باشه، حله 🤝',
];
const ARABIC_ANSWERS = [
  'جميل! 😄',
  'يناسبني تماماً.',
  'لحظة، سألقي نظرة.',
  'كنت سأكتب الشيء نفسه.',
  'هل ترسل صورة؟',
  'اتفقنا 🤝',
];
const RE_ARABIC_SCRIPT = /[\u0600-\u06FF]/;
// Letters that Arabic does not use
const RE_PERSIAN_LETTER = /[پچژگکی]/;

// The next answer to a message, in its language, or in that of the person when it has no text
export function getDemoAnswer(personId: string, text: string | undefined, count: number) {
  if (personId === PERSON_IDS.helperBot) return `I only know the way to the tour: @${TOUR_HANDLE}`;

  const answers = getAnswers(personId, text);
  return answers[count % answers.length];
}

function getAnswers(personId: string, text = '') {
  if (RE_PERSIAN_LETTER.test(text)) return PERSIAN_ANSWERS;
  if (RE_ARABIC_SCRIPT.test(text)) return personId === PERSON_IDS.leila ? PERSIAN_ANSWERS : ARABIC_ANSWERS;
  if (text) return ENGLISH_ANSWERS;
  if (personId === PERSON_IDS.leila) return PERSIAN_ANSWERS;
  return personId === PERSON_IDS.omar ? ARABIC_ANSWERS : ENGLISH_ANSWERS;
}
