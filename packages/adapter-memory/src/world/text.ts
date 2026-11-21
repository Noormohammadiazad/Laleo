// SPDX-License-Identifier: GPL-3.0-only

import type { FormattedText, TextEntity, TextEntityType } from '@laleo/protocol';

type InlineRule = {
  pattern: RegExp;
  build: (match: RegExpExecArray, offset: number) => { text: string; entities: TextEntity[] };
  // Auto-detected entities start only at a word boundary, so `name@example.com` is not a mention
  isBoundaryRequired?: true;
};

type WrapEntityType = Extract<TextEntityType, 'bold' | 'italic' | 'strike' | 'underline' | 'spoiler' | 'code'>;
type AutoEntityType = Extract<TextEntityType, 'url' | 'email' | 'mention' | 'hashtag' | 'payment'>;

const RE_WORD_CHARACTER = /[\p{L}\p{N}_.+-]/u;

// Inline markup for the world's texts. Offsets are UTF-16 code units, which is what JavaScript string indices count, so
// Persian, Arabic and emoji keep exact entity boundaries.
const INLINE_RULES: InlineRule[] = [
  {
    pattern: /```(\w*)\n([\s\S]*?)```/y,
    build: ([, language, code], offset) => ({
      text: code,
      entities: [{
        type: 'pre', offset, length: code.length, language: language || undefined,
      }],
    }),
  },
  wrapRule(/\*\*(.+?)\*\*/y, 'bold'),
  wrapRule(/__(.+?)__/y, 'italic'),
  wrapRule(/~~(.+?)~~/y, 'strike'),
  wrapRule(/\+\+(.+?)\+\+/y, 'underline'),
  wrapRule(/\|\|(.+?)\|\|/y, 'spoiler'),
  wrapRule(/`([^`]+?)`/y, 'code'),
  {
    pattern: /\[(.+?)\]\((\S+?)\)/y,
    build: ([, label, url], offset) => ({
      text: label,
      entities: [{
        type: 'textUrl', offset, length: label.length, url,
      }],
    }),
  },
  plainRule(/https?:\/\/[^\s)]+/y, 'url'),
  plainRule(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/y, 'email'),
  plainRule(/@[a-zA-Z][\w]{3,}/y, 'mention'),
  plainRule(/#[\p{L}\p{N}_]+/uy, 'hashtag'),
  plainRule(/(?:lightning|testcoin):\w+/y, 'payment'),
];
const BLOCKQUOTE_PREFIX = '> ';

// Parses `**bold**`, `__italic__`, `~~strike~~`, `++underline++`, `||spoiler||`, `` `code` ``, fenced code blocks,
// `[label](url)`, bare URLs, `@mentions`, `#hashtags`, and a leading `> ` for a quote
export function parseFormattedText(markup: string): FormattedText {
  const isQuote = markup.startsWith(BLOCKQUOTE_PREFIX);
  const source = isQuote ? markup.slice(BLOCKQUOTE_PREFIX.length) : markup;

  let text = '';
  const entities: TextEntity[] = [];
  let index = 0;

  while (index < source.length) {
    const parsed = parseInlineAt(source, index, text.length);
    if (parsed) {
      text += parsed.text;
      entities.push(...parsed.entities);
      index = parsed.end;
    } else {
      text += source[index];
      index++;
    }
  }

  if (isQuote) {
    entities.unshift({ type: 'blockquote', offset: 0, length: text.length });
  }

  return entities.length ? { text, entities } : { text };
}

function parseInlineAt(source: string, index: number, outputOffset: number) {
  const isAtBoundary = index === 0 || !RE_WORD_CHARACTER.test(source[index - 1]);

  for (const rule of INLINE_RULES) {
    if (rule.isBoundaryRequired && !isAtBoundary) continue;

    rule.pattern.lastIndex = index;
    const match = rule.pattern.exec(source);
    if (match) {
      return { ...rule.build(match, outputOffset), end: index + match[0].length };
    }
  }

  return undefined;
}

function wrapRule(pattern: RegExp, type: WrapEntityType): InlineRule {
  return {
    pattern,
    build: ([, inner], offset) => ({ text: inner, entities: [{ type, offset, length: inner.length }] }),
  };
}

function plainRule(pattern: RegExp, type: AutoEntityType): InlineRule {
  return {
    pattern,
    build: ([value], offset) => ({ text: value, entities: [{ type, offset, length: value.length }] }),
    isBoundaryRequired: true,
  };
}
