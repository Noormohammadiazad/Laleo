// SPDX-License-Identifier: GPL-3.0-only

import type { ProtocolMedia } from './media';
import type { MessageRef, PeerRef } from './refs';
import type { FormattedText } from './text';

export type ArticleListItem = {
  // A line of text, or blocks when the item holds more than that
  text?: FormattedText;
  blocks?: ArticleBlock[];
  // A checkbox, ticked or not
  isChecked?: boolean;
};

export type ArticleTableCell = {
  text?: FormattedText;
  colSpan?: number;
  rowSpan?: number;
  isHeader?: true;
  align?: 'center' | 'end';
  verticalAlign?: 'middle' | 'bottom';
};

// A document as a list of blocks, for pages the app shows itself and for long formatted messages
export type ArticleBlock =
  | { type: 'title' | 'subtitle' | 'kicker' | 'paragraph' | 'footer'; text: FormattedText }
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; text: FormattedText }
  | { type: 'byline'; author?: FormattedText; publishedAt?: number }
  | { type: 'code'; text: FormattedText; language?: string }
  // TeX
  | { type: 'math'; source: string }
  | { type: 'divider' }
  // A place links with `#name` lead to
  | { type: 'anchor'; name: string }
  | { type: 'list'; items: ArticleListItem[]; isOrdered?: true; start?: number }
  | { type: 'quote'; text?: FormattedText; blocks?: ArticleBlock[]; caption?: FormattedText; isPull?: true }
  | { type: 'media'; media: ProtocolMedia; caption?: FormattedText; url?: string }
  | { type: 'gallery'; layout: 'grid' | 'slides'; items: ProtocolMedia[]; caption?: FormattedText }
  // A page of another site in a sandboxed frame
  | { type: 'embed'; url?: string; html?: string; width?: number; height?: number; caption?: FormattedText }
  | {
    type: 'table';
    title?: FormattedText;
    rows: ArticleTableCell[][];
    isBordered?: true;
    isStriped?: true;
  }
  | { type: 'details'; title: FormattedText; blocks: ArticleBlock[]; isOpen?: true }
  | {
    type: 'related';
    title?: FormattedText;
    articles: { url: string; title?: string; description?: string; image?: ProtocolMedia; publishedAt?: number }[];
  }
  | { type: 'chat'; chat: PeerRef; handle: string; title: string };

export type Article = {
  blocks: ArticleBlock[];
  isRtl?: true;
  viewCount?: number;
  // Only the beginning; `ArticlesPort` has the rest
  isPartial?: true;
};

// What a message shows under a link
export type LinkPreview = {
  url: string;
  // Defaults to the URL without its scheme
  displayUrl?: string;
  siteName?: string;
  title?: string;
  description?: string;
  media?: ProtocolMedia;
  isMediaLarge?: true;
  // The page itself, which opens in the app
  article?: Article;
};

export interface ArticlesPort {
  // The whole of a page, for previews with a partial article and for links inside articles
  page(url: string): Promise<LinkPreview | undefined>;
  // The whole of a message with a partial `article`
  message?(message: MessageRef): Promise<Article | undefined>;
}
