// SPDX-License-Identifier: GPL-3.0-only

import type { WritingStyle } from '@laleo/protocol';

import type { ApiAiComposeStyle, ApiInputAiComposeTone } from '../../api/types';

export function buildApiWritingStyle({
  shouldFixMistakes, shouldAddEmoji, language, tone,
}: WritingStyle): ApiAiComposeStyle {
  return {
    shouldProofread: shouldFixMistakes ? true : undefined,
    isEmojify: shouldAddEmoji ? true : undefined,
    translateToLang: language,
    tone: tone && (tone.isBuiltIn ? { type: 'default', tone: tone.id } : { type: 'id', id: tone.id }),
  };
}

export function buildWritingStyle({
  shouldProofread, isEmojify, translateToLang, tone,
}: ApiAiComposeStyle): WritingStyle {
  return {
    shouldFixMistakes: shouldProofread,
    shouldAddEmoji: isEmojify,
    language: translateToLang,
    tone: tone && { id: getToneId(tone)!, isBuiltIn: tone.type === 'default' ? true : undefined },
  };
}

export function getToneId(tone: ApiInputAiComposeTone) {
  switch (tone.type) {
    case 'default':
      return tone.tone;
    case 'id':
      return tone.id;
    case 'slug':
      return tone.slug;
    case 'singleUse':
      return undefined;
  }
}
