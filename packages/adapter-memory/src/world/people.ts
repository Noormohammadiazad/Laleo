// SPDX-License-Identifier: GPL-3.0-only

import type { Presence } from '@laleo/protocol';

// Every person is fictional
export const PERSON_IDS = {
  leila: '201',
  omar: '202',
  alex: '203',
  priya: '204',
  mateo: '205',
  hana: '206',
  sina: '207',
  yasmin: '208',
  jonas: '209',
  helperBot: '301',
  toolboxBot: '302',
  bakery: '303',
} as const;

export type PersonSeed = {
  id: string;
  firstName: string;
  lastName?: string;
  username?: string;
  phoneNumber: string;
  status: Presence['state'];
  minutesSinceSeen?: number;
  isBot?: true;
  isVerified?: true;
  isPremium?: true;
  isContact?: true;
  hasPhoto?: true;
  // Bought their username and their phone number as items
  isCollector?: true;
  bio?: string;
};

export const FEATURED_PEOPLE: PersonSeed[] = [
  {
    id: PERSON_IDS.leila,
    firstName: 'لیلا',
    lastName: 'احمدی',
    username: 'leila_ahmadi',
    phoneNumber: '989120000201',
    status: 'online',
    isContact: true,
    hasPhoto: true,
    isPremium: true,
    bio: 'مهندس فرانت‌اند · Frontend engineer · تهران',
  },
  {
    id: PERSON_IDS.omar,
    firstName: 'عمر',
    lastName: 'حداد',
    username: 'omar_haddad',
    phoneNumber: '962790000202',
    status: 'offline',
    minutesSinceSeen: 42,
    isContact: true,
    hasPhoto: true,
    bio: 'مصمم واجهات · Interface designer',
  },
  {
    id: PERSON_IDS.alex,
    firstName: 'Alex',
    lastName: 'Morgan',
    username: 'alexm',
    phoneNumber: '15550000203',
    status: 'recently',
    isContact: true,
    bio: 'Keeps the long threads alive.',
  },
  {
    id: PERSON_IDS.priya,
    firstName: 'Priya',
    lastName: 'Raman',
    username: 'priya',
    phoneNumber: '15550000204',
    status: 'offline',
    minutesSinceSeen: 180,
    isContact: true,
    hasPhoto: true,
    isVerified: true,
  },
  {
    id: PERSON_IDS.mateo,
    firstName: 'Mateo',
    lastName: 'Silva',
    phoneNumber: '15550000205',
    status: 'lastWeek',
    isContact: true,
  },
  {
    id: PERSON_IDS.hana,
    firstName: 'Hana',
    lastName: 'Sato',
    username: 'hana_s',
    isCollector: true,
    phoneNumber: '15550000206',
    status: 'online',
    isContact: true,
    hasPhoto: true,
  },
  {
    id: PERSON_IDS.sina,
    firstName: 'سینا',
    lastName: 'رضایی',
    phoneNumber: '989120000207',
    status: 'recently',
    isContact: true,
  },
  {
    id: PERSON_IDS.yasmin,
    firstName: 'ياسمين',
    lastName: 'خليل',
    phoneNumber: '971500000208',
    status: 'offline',
    minutesSinceSeen: 600,
    hasPhoto: true,
  },
  {
    id: PERSON_IDS.jonas,
    firstName: 'Jonas',
    lastName: 'Berg',
    phoneNumber: '15550000209',
    status: 'lastMonth',
  },
  {
    id: PERSON_IDS.helperBot,
    firstName: 'Helper',
    username: 'laleo_helper_bot',
    phoneNumber: '',
    status: 'hidden',
    isBot: true,
    isVerified: true,
    hasPhoto: true,
  },
  {
    id: PERSON_IDS.toolboxBot,
    firstName: 'Toolbox',
    username: 'toolbox_bot',
    phoneNumber: '',
    status: 'hidden',
    isBot: true,
    hasPhoto: true,
  },
  {
    id: PERSON_IDS.bakery,
    firstName: 'نانوایی رویا',
    username: 'roya_bakery',
    phoneNumber: '982100000303',
    status: 'recently',
    hasPhoto: true,
    bio: 'نان سنگک و شیرمال · Fresh bread every morning',
  },
];

const LATIN_FIRST = ['Ada', 'Ben', 'Cleo', 'Dev', 'Elio', 'Faye', 'Gus', 'Iris', 'Kai', 'Lena', 'Milo', 'Nora',
  'Otto', 'Pia', 'Rui', 'Sana', 'Theo', 'Uma', 'Vik', 'Wren'];
const LATIN_LAST = ['Adler', 'Brooks', 'Costa', 'Diaz', 'Evans', 'Frey', 'Grant', 'Holm', 'Ito', 'Klein', 'Lopez',
  'Moss', 'Novak', 'Ortiz', 'Park', 'Quinn', 'Reyes', 'Stone', 'Tran', 'Vale'];
const PERSIAN_FIRST = ['آرش', 'بهار', 'پرستو', 'تینا', 'داریوش', 'رها', 'سارا', 'شیرین', 'کاوه', 'مهسا', 'نیما',
  'یاسمن'];
const PERSIAN_LAST = ['کریمی', 'محمدی', 'حسینی', 'رستمی', 'جعفری', 'نوری', 'صادقی', 'مرادی'];
const ARABIC_FIRST = ['أحمد', 'ليلى', 'خالد', 'نور', 'سارة', 'يوسف', 'مريم', 'علي', 'هدى', 'زيد'];
const ARABIC_LAST = ['العلي', 'الحسن', 'المصري', 'السيد', 'الخطيب', 'النجار', 'الشامي', 'العمر'];

export type GeneratedName = { firstName: string; lastName: string; script: 'latin' | 'persian' | 'arabic' };

// Deterministic names for the bulk of the chat list; every third name is Persian or Arabic
export function buildGeneratedName(index: number): GeneratedName {
  switch (index % 6) {
    case 1:
      return {
        firstName: PERSIAN_FIRST[index % PERSIAN_FIRST.length],
        lastName: PERSIAN_LAST[(index >> 1) % PERSIAN_LAST.length],
        script: 'persian',
      };
    case 4:
      return {
        firstName: ARABIC_FIRST[index % ARABIC_FIRST.length],
        lastName: ARABIC_LAST[(index >> 1) % ARABIC_LAST.length],
        script: 'arabic',
      };
    default:
      return {
        firstName: LATIN_FIRST[index % LATIN_FIRST.length],
        lastName: LATIN_LAST[(index * 7) % LATIN_LAST.length],
        script: 'latin',
      };
  }
}
