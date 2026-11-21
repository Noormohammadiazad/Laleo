// SPDX-License-Identifier: GPL-3.0-only

const numberingSystems: Record<string, string | undefined> = {};

export function setNumberingSystem(langCode: string, numberingSystem?: string) {
  numberingSystems[langCode] = numberingSystem;
}

// The locale `Intl` formats a language with: its code, with the digits its language pack prefers
export function buildIntlLocale(langCode: string) {
  const numberingSystem = numberingSystems[langCode];
  return numberingSystem ? `${langCode}-u-nu-${numberingSystem}` : langCode;
}
