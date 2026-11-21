// SPDX-License-Identifier: GPL-3.0-only

import type {
  MediaRef, MessageRef, PeerRef, UserRef,
} from './refs';
import type { FormattedText } from './text';

// Languages are BCP 47 tags, such as `fa` or `pt-BR`

export interface TranslationPort {
  // Texts come back in the order given. A text that cannot be translated is `undefined`.
  texts(texts: FormattedText[], language: string): Promise<(FormattedText | undefined)[]>;
  // With `translation.chatSwitch`: whether the app offers to translate this chat
  setOffered?(chat: PeerRef, isOffered: boolean): Promise<void>;
}

export interface SummariesPort {
  // The gist of a long message, in `language` or its own
  message(message: MessageRef, language?: string): Promise<FormattedText>;
}

export interface TranscriptionPort {
  // What a voice or round video message says. With `isPending` the rest arrives in `transcription` updates.
  message(message: MessageRef): Promise<{ id: string; text: string; isPending?: true }>;
}

export type WritingTone = {
  id: string;
  title: string;
  // A custom emoji
  icon?: MediaRef;
  // One of the backend's own; the rest belong to users
  isBuiltIn?: true;
  author?: UserRef;
  // The current user made it, and may change it
  isOwned?: true;
  // In the current user's list
  isSaved?: true;
  prompt?: string;
  useCount?: number;
};

export type WritingRequest = {
  text: FormattedText;
  shouldFixMistakes?: boolean;
  shouldAddEmoji?: boolean;
  // Translates into this language
  language?: string;
  // A tone's id, or a description of one
  tone?: { id: string } | { prompt: string };
};

// How the user's messages in a chat are rewritten before they are sent
export type WritingStyle = Pick<WritingRequest, 'shouldFixMistakes' | 'shouldAddEmoji' | 'language'> & {
  tone?: Pick<WritingTone, 'id' | 'isBuiltIn'>;
};

export interface AssistantPort {
  rewrite(request: WritingRequest, signal?: AbortSignal): Promise<FormattedText>;

  // With `assistant.tones`
  tones?: {
    list(): Promise<WritingTone[]>;
    byId(id: string): Promise<WritingTone | undefined>;
    // How a text reads before and after
    example?(id: string, index: number): Promise<{ before: FormattedText; after: FormattedText } | undefined>;
    create(tone: { title: string; icon?: MediaRef; prompt: string }): Promise<WritingTone>;
    edit(id: string, change: { title?: string; icon?: MediaRef; prompt?: string }): Promise<WritingTone>;
    delete(id: string): Promise<void>;
    setSaved(id: string, isSaved: boolean): Promise<void>;
  };

  // With `assistant.chatStyles`. The style comes back as `writingStyle` of the chat; none ends the rewriting.
  setChatStyle?(chat: PeerRef, style: WritingStyle | undefined): Promise<void>;
}
