// SPDX-License-Identifier: GPL-3.0-only

import type { MediaRef, UserRef } from './refs';

// `payment`: an address, invoice or token the backend recognized in the text, which the engine offers to pay or claim
type PlainEntityType = 'bold' | 'italic' | 'underline' | 'strike' | 'spoiler' | 'code' | 'url' | 'email' | 'phone'
  | 'mention' | 'hashtag' | 'cashtag' | 'botCommand' | 'payment';

// What only articles show; elsewhere the text stays plain. The text of `math` is TeX.
type ArticleEntityType = 'marked' | 'subscript' | 'superscript' | 'math';

type EntityRange = {
  // Offsets and lengths count UTF-16 code units, like JavaScript string indices
  offset: number;
  length: number;
};

export type TextEntity = EntityRange & (
  | { type: PlainEntityType | ArticleEntityType }
  | { type: 'pre'; language?: string }
  | { type: 'textUrl'; url: string }
  | { type: 'mentionName'; user: UserRef }
  | { type: 'blockquote'; isCollapsed?: true }
  | { type: 'customEmoji'; emoji: MediaRef }
);

export type TextEntityType = TextEntity['type'];

export type FormattedText = {
  text: string;
  entities?: TextEntity[];
};
