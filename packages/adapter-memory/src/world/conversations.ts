// SPDX-License-Identifier: GPL-3.0-only

import type { ProtocolMessage } from '@laleo/protocol';

import { PERSON_IDS } from './people';

// Original content written for the fixture world. Persian and Arabic lines deliberately mix in Latin words, inline
// code, URLs, e-mail addresses, Latin and native digits and parentheses, which is where bidirectional layout breaks.

export type MediaSpec =
  | { kind: 'photo'; id: string; width: number; height: number; isSpoiler?: true }
  | { kind: 'video'; id: string; width: number; height: number; duration: number; isGif?: true; isRound?: true }
  | { kind: 'voice'; id: string; duration: number }
  | { kind: 'audio'; id: string; duration: number; title: string; performer: string }
  | { kind: 'document'; id: string; fileName: string; mimeType: string; size: number }
  | { kind: 'sticker'; id: string; emoji: string }
  // A still image of an emoji glyph, used for reaction icons
  | { kind: 'emoji'; id: string; emoji: string };

export type ReactionSpec = { emoticon: string; count: number; isChosen?: true };

export type ScriptLine = {
  // A person id, `'me'` for the current user or `'channel'` for a channel post
  from: string;
  minutesAgo: number;
  text?: string;
  media?: MediaSpec;
  // Index of the line this one replies to
  replyTo?: number;
  groupedId?: string;
  isEdited?: true;
  isPinned?: true;
  reactions?: ReactionSpec[];
  views?: number;
  // Anything else the message carries
  extra?: Partial<ProtocolMessage>;
};

export type Script = {
  lines: ScriptLine[];
  // Index of the last line the current user has read; later incoming lines are unread
  lastReadIndex: number;
};

export const PERSIAN_SCRIPT: Script = {
  lastReadIndex: 14,
  lines: [
    {
      from: PERSON_IDS.leila,
      minutesAgo: 1500,
      text: 'سلام نیکا! 👋 نسخه‌ی جدید `laleo` رو روی سرور staging بالا آوردم.',
    },
    { from: 'me', minutesAgo: 1496, text: 'عالیه! لینکش رو می‌فرستی؟' },
    {
      from: PERSON_IDS.leila,
      minutesAgo: 1494,
      text: 'اینجاست: https://staging.example.com/app\nفقط **حواست به cache مرورگر** باشه.',
    },
    { from: 'me', minutesAgo: 1490, replyTo: 2, text: 'دیدم. چرا `npm run build` روی Node 22 خطا می‌ده؟' },
    {
      from: PERSON_IDS.leila,
      minutesAgo: 1485,
      text: 'چون فیلد engines روی `^24.15 || ^26` تنظیم شده. این‌ها رو اجرا کن:\n'
        + '```bash\nnvm use 26\nnpm ci\nnpm run build\n```',
    },
    {
      from: PERSON_IDS.leila,
      minutesAgo: 1480,
      text: 'اسکرین‌شات صفحه‌ی Settings در حالت تاریک 🌙',
      media: { kind: 'photo', id: '5001', width: 1280, height: 800 },
    },
    { from: 'me', minutesAgo: 1470, text: 'قرار فردا ساعت ۱۰:۳۰ (10:30 AM) هنوز سر جاشه؟' },
    { from: PERSON_IDS.leila, minutesAgo: 1468, replyTo: 6, text: 'آره، توی اتاق ۲ (Room 2) طبقه‌ی سوم.' },
    { from: PERSON_IDS.leila, minutesAgo: 1465, media: { kind: 'voice', id: '5002', duration: 9 } },
    { from: 'me', minutesAgo: 300, text: '> «کیفیت، یک انتخاب روزانه است.» — جمله‌ی امروز تیم 💡' },
    {
      from: PERSON_IDS.leila,
      minutesAgo: 240,
      text: 'هزینه‌ی سرور ماهانه 12.5 USD هست، یعنی حدود ۱۲٫۵ دلار. صورت‌حساب رو به billing@example.com بفرست.',
    },
    { from: PERSON_IDS.leila, minutesAgo: 238, text: '||خبر خوب: نسخه‌ی ۲٫۰ آماده‌ست|| 🎉' },
    {
      from: 'me',
      minutesAgo: 60,
      text: 'لیست کارهای امروز:\n1. بررسی PR شماره‌ی 42\n2. تست RTL روی Safari و Firefox\n3. به‌روزرسانی `README.md`',
    },
    { from: PERSON_IDS.leila, minutesAgo: 20, media: { kind: 'sticker', id: '7001', emoji: '👍' } },
    {
      from: 'me',
      minutesAgo: 15,
      replyTo: 10,
      text: 'باشه، ممنون! 🙏 امروز عصر انجامش می‌دم.',
      reactions: [{ emoticon: '❤', count: 1 }],
    },
    {
      from: PERSON_IDS.leila,
      minutesAgo: 3,
      text: 'یک سؤال: کامپوننت `<MessageList />` توی حالت RTL درست اسکرول می‌شه؟ روی iPhone 15 تست کردم.',
    },
  ],
};

export const ARABIC_SCRIPT: Script = {
  lastReadIndex: 11,
  lines: [
    { from: PERSON_IDS.omar, minutesAgo: 2900, text: 'مرحباً نيكا! هل جرّبتِ الإصدار 8 من `vite`؟' },
    { from: 'me', minutesAgo: 2890, text: 'نعم، البناء أسرع بكثير ⚡ — حوالي 4 ثوانٍ فقط.' },
    { from: PERSON_IDS.omar, minutesAgo: 2880, text: 'رائع! سأرسل لكِ ملف التصميم بعد الاجتماع.' },
    {
      from: PERSON_IDS.omar,
      minutesAgo: 2600,
      text: 'ملف نظام التصميم (Design System) — النسخة 1.3',
      media: {
        kind: 'document', id: '5101', fileName: 'design-system-v1.3.pdf', mimeType: 'application/pdf', size: 2_457_600,
      },
    },
    { from: 'me', minutesAgo: 2590, replyTo: 3, text: 'شكراً جزيلاً! سأراجعه اليوم مساءً.' },
    {
      from: PERSON_IDS.omar,
      minutesAgo: 1400,
      text: '**ملاحظة:** التوثيق موجود على https://example.org/docs/ar والكود: `const dir = \'rtl\';`',
    },
    {
      from: PERSON_IDS.omar,
      minutesAgo: 1390,
      text: 'عرض سريع للحركة الجديدة 🎬',
      media: {
        kind: 'video', id: '5102', width: 640, height: 360, duration: 6,
      },
    },
    { from: 'me', minutesAgo: 700, text: 'الاجتماع يوم الأحد الساعة ٣:٠٠ مساءً (3:00 PM GMT+3)، صحيح؟' },
    {
      from: PERSON_IDS.omar,
      minutesAgo: 690,
      replyTo: 7,
      text: 'صحيح ✅ وسنناقش أيضاً دعم العربية والفارسية في المحرّر.',
      reactions: [{ emoticon: '👍', count: 1, isChosen: true }],
    },
    {
      from: PERSON_IDS.omar,
      minutesAgo: 680,
      groupedId: 'album-omar',
      media: { kind: 'photo', id: '5103', width: 1080, height: 1350 },
    },
    {
      from: PERSON_IDS.omar,
      minutesAgo: 680,
      groupedId: 'album-omar',
      text: 'لقطات من ورشة العمل 📸',
      media: { kind: 'photo', id: '5104', width: 1080, height: 1350 },
    },
    {
      from: 'me', minutesAgo: 100, isEdited: true, text: '~~غداً~~ اليوم بعد الظهر أفضل لي.',
    },
    {
      from: PERSON_IDS.omar,
      minutesAgo: 8,
      text: 'تمام. سأحجز القاعة رقم 3 وأرسل الرابط على omar@example.org قبل الساعة ١٢.',
    },
  ],
};

export const GUILD_SCRIPT: Script = {
  lastReadIndex: 8,
  lines: [
    {
      from: PERSON_IDS.priya,
      minutesAgo: 1440,
      isPinned: true,
      text: '**Welcome to the guild!** This week\'s agenda is pinned. Bring sketches, not slides.',
    },
    {
      from: PERSON_IDS.mateo,
      minutesAgo: 1430,
      text: 'Agenda:\n• Bubble tails in RTL\n• Composer formatting\n• Media viewer gestures',
    },
    { from: PERSON_IDS.hana, minutesAgo: 1420, replyTo: 1, text: 'I\'ll take the media viewer 🙋‍♀️' },
    {
      from: PERSON_IDS.leila,
      minutesAgo: 1400,
      text: 'من بخش RTL رو برمی‌دارم — مخصوصاً **dir=auto** توی پیام‌های ترکیبی مثل این یکی.',
    },
    {
      from: PERSON_IDS.omar,
      minutesAgo: 1395,
      replyTo: 3,
      text: 'وأنا سأساعد في الخطوط العربية. نستخدم خط Vazirmatn للفارسية، صحيح؟',
      reactions: [{ emoticon: '👍', count: 3 }],
    },
    {
      from: PERSON_IDS.jonas,
      minutesAgo: 600,
      groupedId: 'album-guild',
      media: {
        kind: 'photo', id: '5201', width: 1200, height: 900,
      },
    },
    {
      from: PERSON_IDS.jonas,
      minutesAgo: 600,
      groupedId: 'album-guild',
      media: {
        kind: 'photo', id: '5202', width: 900, height: 1200,
      },
    },
    {
      from: PERSON_IDS.jonas,
      minutesAgo: 600,
      groupedId: 'album-guild',
      text: 'Whiteboard from Tuesday',
      media: { kind: 'photo', id: '5203', width: 1200, height: 900 },
    },
    { from: PERSON_IDS.yasmin, minutesAgo: 300, text: 'شاهدت التحديث الأخير، الأداء ممتاز 👌' },
    {
      from: 'me',
      minutesAgo: 120,
      text: 'Thanks all! The draft is up at [the design doc](https://example.com/design). Comments welcome — '
        + 'especially on ++spacing++ and __motion__.',
      reactions: [{ emoticon: '👍', count: 4, isChosen: true }, { emoticon: '🔥', count: 2 }],
    },
    {
      from: PERSON_IDS.hana,
      minutesAgo: 30,
      media: {
        kind: 'video', id: '5204', width: 320, height: 320, duration: 3, isGif: true,
      },
    },
    { from: PERSON_IDS.mateo, minutesAgo: 5, text: '@nika could you check scroll anchoring on mobile? It jumps once.' },
  ],
};

export const PERSIAN_GROUP_SCRIPT: Script = {
  lastReadIndex: 3,
  lines: [
    { from: PERSON_IDS.sina, minutesAgo: 2000, text: 'سلام به همه! جلسه‌ی برنامه‌ریزی Sprint 12 فردا ساعت ۹ صبح.' },
    { from: PERSON_IDS.leila, minutesAgo: 1990, text: 'من دمو رو آماده می‌کنم. کسی مانیتور HDMI داره؟ 🖥️' },
    { from: 'me', minutesAgo: 1980, replyTo: 1, text: 'من دارم، می‌آرم.' },
    { from: PERSON_IDS.sina, minutesAgo: 900, text: 'یادآوری: گزارش هفتگی تا پنج‌شنبه، نسخه‌ی PDF.' },
    { from: PERSON_IDS.leila, minutesAgo: 45, text: 'نسخه‌ی جدید روی staging هست، لطفاً تست کنید 🙏' },
  ],
};

export const CHANNEL_SCRIPT: Script = {
  lastReadIndex: 2,
  lines: [
    {
      from: 'channel',
      minutesAgo: 4300,
      views: 1240,
      text: '**Release 0.1** — the first build ✨\n\nWhat\'s new:\n• Two hundred chats to look around in\n'
        + '• Persian and Arabic conversations\n• Stories, calls and a wallet',
      media: { kind: 'photo', id: '5301', width: 1600, height: 900 },
    },
    {
      from: 'channel',
      minutesAgo: 2800,
      views: 980,
      text: '**نسخه‌ی ۰٫۱** منتشر شد. مهم‌ترین تغییر: پشتیبانی کامل از راست‌به‌چپ (RTL) در همه‌ی صفحه‌ها.',
    },
    {
      from: 'channel',
      minutesAgo: 1300,
      views: 875,
      text: '**الإصدار 0.1** متاح الآن. جرّبوا المحرّر الجديد وأخبرونا برأيكم! #laleo',
      media: {
        kind: 'video', id: '5302', width: 1280, height: 720, duration: 6,
      },
    },
    {
      from: 'channel',
      minutesAgo: 90,
      views: 412,
      text: 'Tip of the day: hold Shift while scrolling the media viewer to step one frame at a time.',
    },
  ],
};

export const SAVED_SCRIPT: Script = {
  lastReadIndex: 3,
  lines: [
    { from: 'me', minutesAgo: 8000, text: 'Ideas: calmer typing indicator, softer bubble shadows.' },
    { from: 'me', minutesAgo: 5000, text: '```ts\nconst dir = document.dir || \'auto\';\n```' },
    {
      from: 'me',
      minutesAgo: 1000,
      media: {
        kind: 'audio', id: '5401', duration: 12, title: 'Focus Tone', performer: 'The Sine Ensemble',
      },
    },
    { from: 'me', minutesAgo: 400, text: 'یادداشت: فونت Vazirmatn برای فارسی، Noto Naskh برای عربی.' },
  ],
};

export const BOT_SCRIPT: Script = {
  lastReadIndex: 1,
  lines: [
    { from: 'me', minutesAgo: 500, text: '/start' },
    {
      from: PERSON_IDS.helperBot,
      minutesAgo: 500,
      text: 'Hi! I answer questions about the app. Try /help or /status.',
    },
  ],
};

export const LONG_CHAT_LINES = [
  'Did you see the new build?',
  'Yes — it\'s fast. Scrolling feels smooth now.',
  'Let me know if the anchoring jumps again.',
  'Pushed a fix for the date separators.',
  'Coffee later? ☕',
  'Sure, 3 pm works.',
  'Here\'s a longer message to exercise wrapping: the quick brown fox keeps jumping over the lazy dog while we '
  + 'measure how the bubble grows, where the time sits, and whether the tail stays attached on every line.',
  'ok',
  '👍',
  'Can you review **the pull request** when you have a minute?',
  'Done. Left two comments on `useScrollAnchor`.',
  'Thanks! Merging after CI.',
  'Weekend plans?',
  'Hiking, if the weather holds 🏔️',
  'Remember to update the changelog.',
  'Already did — see `CHANGELOG.md`.',
];
