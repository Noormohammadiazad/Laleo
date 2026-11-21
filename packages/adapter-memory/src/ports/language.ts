// SPDX-License-Identifier: GPL-3.0-only

import type {
  AssistantPort, FormattedText, SummariesPort, TranscriptionPort, TranslationPort, WritingTone,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';

import { requireMessage, updateProfileDetails } from '../chatState';
import { emit, pause, requireChat } from '../state';
import { SELF_REF } from '../world';

const TRANSCRIPTION_DELAY_MS = 300;
const TRANSCRIPT = 'The kettle is on. قوری را گرم کردم.';
const TRANSCRIPT_START = 'The kettle';
const SENTENCE_REGEX = /[^.!?؟]+[.!?؟]/g;
const SUMMARY_SENTENCE_COUNT = 2;
// Lines the demo chats use, so that translating them reads like a real backend. Others are marked with the language.
const GLOSSARY: Record<string, Record<string, string>> = {
  'أحب الحركة، لكنها طويلة قليلاً.': {
    en: 'I like the motion, but it is a little long.', fa: 'حرکت را دوست دارم، ولی کمی طولانی است.',
  },
  'لاله‌های وحشی این هفته باز شدند 🌷': {
    en: 'The wild tulips opened this week 🌷', ar: 'تفتحت أزهار التوليب البرية هذا الأسبوع 🌷',
  },
};
const BUILT_IN_TONES: WritingTone[] = [
  { id: 'formal', title: 'Formal', isBuiltIn: true, isSaved: true },
  { id: 'friendly', title: 'Friendly', isBuiltIn: true, isSaved: true },
  { id: 'short', title: 'Short', isBuiltIn: true, isSaved: true },
];

export function createTranslationPort(state: MemoryState): TranslationPort {
  return {
    texts: (texts, language) => Promise.resolve(texts.map((text) => translate(text, language))),

    setOffered(chat, isOffered) {
      const change = { isTranslationOff: isOffered ? undefined : true as const };
      if (chat.kind === 'user') {
        updateProfileDetails(state, chat.id, change);
      } else {
        const record = requireChat(state, chat);
        record.details = { ...record.details, ...change };
      }
      return Promise.resolve();
    },
  };
}

export function createSummariesPort(state: MemoryState): SummariesPort {
  return {
    message(ref, language) {
      const { text } = requireMessage(state, ref);
      const sentences = text?.text.match(SENTENCE_REGEX) ?? [];
      const summary = { text: sentences.slice(0, SUMMARY_SENTENCE_COUNT).join('').trim() || text?.text || '' };
      return Promise.resolve(language ? translate(summary, language) : summary);
    },
  };
}

// The first words come at once, the rest in an update
export function createTranscriptionPort(state: MemoryState): TranscriptionPort {
  return {
    message({ id: messageId }) {
      const id = `transcription-${messageId}`;
      void pause(TRANSCRIPTION_DELAY_MS).then(() => {
        emit(state, { type: 'transcription', id, text: TRANSCRIPT });
      });
      return Promise.resolve({ id, text: TRANSCRIPT_START, isPending: true });
    },
  };
}

export function createAssistantPort(state: MemoryState): AssistantPort {
  let tones = [...BUILT_IN_TONES];
  let lastToneId = 0;

  function requireTone(toneId: string) {
    const tone = tones.find(({ id }) => id === toneId);
    if (!tone) throw new ProtocolError({ code: 'NOT_FOUND', message: `Unknown tone ${toneId}` });
    return tone;
  }

  function saveTone(tone: WritingTone) {
    tones = tones.map((item) => (item.id === tone.id ? tone : item));
    return Promise.resolve(tone);
  }

  return {
    rewrite({
      text, shouldFixMistakes, shouldAddEmoji, language, tone,
    }) {
      const source = language ? translate(text, language).text : text.text;
      const fixed = shouldFixMistakes ? fixMistakes(source) : source;
      const styled = tone ? applyTone(fixed, 'id' in tone ? tone.id : 'custom') : fixed;
      return Promise.resolve({ text: shouldAddEmoji ? `${styled} ✨` : styled });
    },

    tones: {
      list: () => Promise.resolve(tones.filter(({ isSaved }) => isSaved)),
      byId: (id) => Promise.resolve(tones.find((tone) => tone.id === id)),

      example(id, index) {
        const before = ['can we meet tmrw', 'pls send the file'][index];
        return Promise.resolve(before
          ? { before: { text: before }, after: { text: applyTone(before, id) } } : undefined);
      },

      create({ title, icon, prompt }) {
        const tone: WritingTone = {
          id: `tone-${++lastToneId}`, title, icon, prompt, author: SELF_REF, isOwned: true, isSaved: true, useCount: 0,
        };
        tones.push(tone);
        return Promise.resolve(tone);
      },

      edit: (id, change) => saveTone({ ...requireTone(id), ...change }),

      delete(id) {
        tones = tones.filter((tone) => tone.id !== id);
        return Promise.resolve();
      },

      setSaved: (id, isSaved) => saveTone({ ...requireTone(id), isSaved: isSaved || undefined }).then(() => undefined),
    },

    setChatStyle(chat, style) {
      requireChat(state, chat).writingStyle = style;
      emit(state, { type: 'chat.writingStyle', chat, style });
      return Promise.resolve();
    },
  };
}

function translate({ text }: FormattedText, language: string): FormattedText {
  return { text: GLOSSARY[text]?.[language] ?? `[${language}] ${text}` };
}

function fixMistakes(text: string) {
  const trimmed = text.trim();
  const capitalized = `${trimmed.charAt(0).toLocaleUpperCase()}${trimmed.slice(1)}`;
  return /[.!?؟]$/.test(capitalized) ? capitalized : `${capitalized}.`;
}

function applyTone(text: string, toneId: string) {
  switch (toneId) {
    case 'formal': return `Dear all, ${text}`;
    case 'friendly': return `Hey! ${text}`;
    case 'short': return text.split(/\s+/).slice(0, 5).join(' ');
    default: return `“${text}”`;
  }
}
