// SPDX-License-Identifier: GPL-3.0-only

import { readFileSync } from 'node:fs';
import path from 'node:path';

import readStrings from '../packages/engine/src/util/data/readStrings';

const LOCALIZATION_PATH = path.resolve('packages/engine/src/assets/localization');
const SOURCE_FILE = 'fallback.strings';
const LANG_CODES = ['fa', 'ar'];

const RE_VARIABLE = /\{\w+\}|%[A-Z_]+%/g;
const RE_BOLD = /\*\*/g;
// These forms may spell the number out, as Arabic does for two, and so leave out the variable that counts
const COUNTLESS_FORMS = new Set(['zero', 'one', 'two']);
const MAX_SHOWN_PROBLEMS = 40;

// A bundled pack has every string of the English one, with the same variables, in all plural forms of its language
const source = groupByKey(readPack(SOURCE_FILE));
const problems = LANG_CODES.flatMap(checkPack);

if (problems.length) {
  // eslint-disable-next-line no-console
  console.error(problems.slice(0, MAX_SHOWN_PROBLEMS).join('\n'));
  // eslint-disable-next-line no-console
  console.error(`\nLanguage packs: ${problems.length} problems`);
  process.exitCode = 1;
} else {
  // eslint-disable-next-line no-console
  console.log(`Language packs are complete: ${LANG_CODES.join(', ')}, ${Object.keys(source).length} strings each`);
}

function checkPack(langCode: string) {
  const file = `${langCode}.strings`;
  const pack = groupByKey(readPack(file));
  const pluralForms = new Intl.PluralRules(langCode).resolvedOptions().pluralCategories;
  const result: string[] = [];

  Object.keys(pack).filter((key) => !source[key]).forEach((key) => result.push(`${file}: ${key} is not in English`));

  Object.entries(source).forEach(([key, english]) => {
    const translation = pack[key];
    if (!translation) {
      result.push(`${file}: ${key} is missing`);
      return;
    }

    const isPlural = !('' in english);
    const expectedForms = isPlural ? pluralForms : [''];
    expectedForms.filter((form) => !translation[form])
      .forEach((form) => result.push(`${file}: ${key} has no form "${form}"`));
    Object.keys(translation).filter((form) => !(expectedForms).includes(form))
      .forEach((form) => result.push(`${file}: ${key} has a form its language does not use, "${form}"`));

    const reference = isPlural ? english.other : english[''];
    Object.entries(translation).forEach(([form, value]) => {
      const difference = getVariableDifference(reference, value);
      const canOmitCount = COUNTLESS_FORMS.has(form) && difference.length === 1 && !value.includes(difference[0]);
      if (difference.length && !canOmitCount) {
        result.push(`${file}: ${key}${form && `_${form}`} differs from English in ${difference.join(', ')}`);
      }
      if ((value.match(RE_BOLD)?.length || 0) % 2) {
        result.push(`${file}: ${key}${form && `_${form}`} has an unclosed bold mark`);
      }
    });
  });

  return result;
}

function getVariableDifference(reference: string, value: string) {
  const expected = new Set(reference.match(RE_VARIABLE));
  const actual = new Set(value.match(RE_VARIABLE));
  return [...expected.symmetricDifference(actual)];
}

function readPack(file: string) {
  return readStrings(readFileSync(path.join(LOCALIZATION_PATH, file), 'utf8'), true);
}

function groupByKey(strings: Record<string, string>) {
  const result: Record<string, Record<string, string>> = {};
  Object.entries(strings).forEach(([fullKey, value]) => {
    const [key, form = ''] = fullKey.split('_');
    result[key] ||= {};
    result[key][form] = value;
  });
  return result;
}
