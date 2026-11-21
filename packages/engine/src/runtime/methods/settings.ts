// SPDX-License-Identifier: GPL-3.0-only

import type {
  ApiPeerColorOption, ApiPeerColorSet, ApiPeerProfileColorSet, LangPackStringValue,
} from '../../api/types';
import type { RuntimeMethods } from './types';

import { buildApiAppConfig, buildApiConfig } from '../capabilities';

import { COUNTRIES } from '../assets/countries';
import { BUNDLED_LANG_PACKS, LANG_PACK_VERSION, loadLangPackStrings } from '../assets/langPacks';
import { PEER_COLORS, PEER_COLORS_DARK } from '../assets/peerColors';

const PEER_COLORS_HASH = 1;

// Configuration, colors, countries and language packs are engine assets: nothing is fetched from a server
export const SETTINGS_METHODS = {
  fetchConfig: (runtime) => Promise.resolve(buildApiConfig(runtime.manifest)),
  fetchAppConfig: (runtime) => Promise.resolve(buildApiAppConfig(runtime.manifest)),

  fetchPeerColors() {
    const colors: Record<number, ApiPeerColorOption<ApiPeerColorSet>> = Object.fromEntries(
      PEER_COLORS.map((color, index) => [index, { colors: [color], darkColors: [PEER_COLORS_DARK[index]] }]),
    );
    return Promise.resolve({ colors, hash: PEER_COLORS_HASH });
  },

  fetchPeerProfileColors() {
    const colors: Record<number, ApiPeerColorOption<ApiPeerProfileColorSet>> = Object.fromEntries(
      PEER_COLORS.map((color, index) => [index, {
        colors: { paletteColors: [color], bgColors: [color, PEER_COLORS_DARK[index]], storyColors: [color, color] },
      }]),
    );
    return Promise.resolve({ colors, hash: PEER_COLORS_HASH });
  },

  fetchCountryList() {
    const countries = COUNTRIES.map(([iso2, defaultName, countryCode, pattern]) => ({
      isHidden: undefined,
      iso2,
      defaultName,
      name: undefined,
      countryCode,
      prefixes: undefined,
      patterns: pattern ? [pattern] : undefined,
    }));
    return Promise.resolve({ phoneCodes: countries, general: countries });
  },

  fetchLanguages: () => Promise.resolve(Object.values(BUNDLED_LANG_PACKS).map(({ language }) => language)),
  fetchLanguage: (_runtime, { langCode }) => Promise.resolve(BUNDLED_LANG_PACKS[langCode]?.language),

  async fetchLangPack(_runtime, { langCode }) {
    const strings = await loadLangPackStrings(langCode);
    return strings && { langCode, fromVersion: 0, version: LANG_PACK_VERSION, strings, keysToRemove: [] };
  },

  async fetchLangStrings(_runtime, { langCode, keys }) {
    const packStrings = await loadLangPackStrings(langCode);
    const strings: Record<string, LangPackStringValue> = {};
    keys.forEach((key) => {
      const value = packStrings?.[key];
      if (value !== undefined) strings[key] = value;
    });
    return { keysToRemove: [], strings };
  },

  // A pack cached from an earlier build gets the whole of the current one
  async fetchLangDifference(_runtime, { langCode, fromVersion }) {
    const strings = fromVersion < LANG_PACK_VERSION ? await loadLangPackStrings(langCode) : undefined;
    return { langCode, fromVersion, version: LANG_PACK_VERSION, strings: strings || {}, keysToRemove: [] };
  },
} satisfies RuntimeMethods;
