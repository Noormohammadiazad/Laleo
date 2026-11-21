// SPDX-License-Identifier: GPL-3.0-only

import type { ApiLanguage, LangPackStringValue } from '../../api/types';

import { buildLangPackStrings } from '../../util/data/readFallbackStrings';

type LangPackStrings = Record<string, LangPackStringValue>;

type BundledLangPack = {
  language: ApiLanguage;
  // Absent for English, whose strings are the bundled fallback that every language falls back to
  loadFile?: () => Promise<{ default: string }>;
};

// Raise it when a `.strings` file changes, so that browsers replace the pack they have cached
export const LANG_PACK_VERSION = 5;

// `npm run check:lang` keeps every bundled pack complete, so the counts only mark a language as available
const COMPLETE_PACK_COUNT = 1;

const stringsByLangCode: Record<string, Promise<LangPackStrings>> = {};

// The packs are part of the build and load on demand: a language never costs a request to someone else's server
export const BUNDLED_LANG_PACKS: Record<string, BundledLangPack> = {
  en: {
    language: buildLanguage('en', 'English', 'English'),
  },
  fa: {
    language: { ...buildLanguage('fa', 'Persian', 'فارسی'), isRtl: true },
    loadFile: () => import('../../assets/localization/fa.strings?raw'),
  },
  ar: {
    // Unicode's default for plain `ar` is Latin digits, while the pack is written with Arabic-Indic ones
    language: { ...buildLanguage('ar', 'Arabic', 'العربية'), isRtl: true, numberingSystem: 'arab' },
    loadFile: () => import('../../assets/localization/ar.strings?raw'),
  },
};

export function loadLangPackStrings(langCode: string): Promise<LangPackStrings> | undefined {
  const pack = BUNDLED_LANG_PACKS[langCode];
  if (!pack) return undefined;

  stringsByLangCode[langCode] ||= readPack(pack).catch((err) => {
    // The next request tries again
    delete stringsByLangCode[langCode];
    throw err;
  });
  return stringsByLangCode[langCode];
}

async function readPack({ loadFile }: BundledLangPack): Promise<LangPackStrings> {
  if (!loadFile) return {};
  return buildLangPackStrings((await loadFile()).default);
}

function buildLanguage(langCode: string, name: string, nativeName: string): ApiLanguage {
  return {
    isOfficial: true,
    name,
    nativeName,
    langCode,
    pluralCode: langCode,
    stringsCount: COMPLETE_PACK_COUNT,
    translatedCount: COMPLETE_PACK_COUNT,
    translationsUrl: '',
  };
}
