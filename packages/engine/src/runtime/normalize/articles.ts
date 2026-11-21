// SPDX-License-Identifier: GPL-3.0-only

import type {
  Article, ArticleBlock, ArticleTableCell, FileMedia, FormattedText, LinkPreview, ProtocolMedia, TextEntity,
  TextEntityType,
} from '@laleo/protocol';

import type {
  ApiAudio, ApiDocument, ApiInputRichMessage, ApiInstantViewPage, ApiPageBlock, ApiPageCaption, ApiPageListItem,
  ApiPageListOrderedItem, ApiPageTableCell, ApiPhoto, ApiRichMessage, ApiRichText, ApiVideo, ApiWebPageFull,
} from '../../api/types';
import type { NormalizeContext } from './context';

import { hashString } from '../surrogates';
import { buildApiMediaContent } from './media';

type PlainNodeType = Extract<ApiRichText, { type: 'bold' | 'spoiler' | 'autoUrl' }>['type']
  | 'italic' | 'underline' | 'strike' | 'fixed' | 'autoEmail' | 'autoPhone' | 'mention' | 'hashtag' | 'cashtag'
  | 'botCommand' | 'paymentTarget' | 'marked' | 'subscript' | 'superscript';

const HEADING_TYPES = ['heading1', 'heading2', 'heading3', 'heading4', 'heading5', 'heading6'] as const;
const MAP_ZOOM = 15;
const MAP_WIDTH = 600;
const MAP_HEIGHT = 300;
const EMPTY_TEXT: ApiRichText = { type: 'empty' };
const EMPTY_CAPTION: ApiPageCaption = { text: EMPTY_TEXT, credit: EMPTY_TEXT };
const RE_SCHEME = /^https?:\/\/(www\.)?/;

const NODE_TYPES: Partial<Record<TextEntityType, PlainNodeType>> = {
  bold: 'bold',
  italic: 'italic',
  underline: 'underline',
  strike: 'strike',
  spoiler: 'spoiler',
  code: 'fixed',
  pre: 'fixed',
  url: 'autoUrl',
  email: 'autoEmail',
  phone: 'autoPhone',
  mention: 'mention',
  hashtag: 'hashtag',
  cashtag: 'cashtag',
  botCommand: 'botCommand',
  payment: 'paymentTarget',
  marked: 'marked',
  subscript: 'subscript',
  superscript: 'superscript',
};
const ENTITY_TYPES = Object.fromEntries(
  Object.entries(NODE_TYPES).filter(([type]) => type !== 'pre').map(([type, nodeType]) => [nodeType, type]),
) as Partial<Record<ApiRichText['type'], Extract<TextEntity, { type: 'bold' }>['type']>>;

export function buildApiArticle(context: NormalizeContext, article: Article): ApiRichMessage {
  return {
    blocks: article.blocks.map((block) => buildApiBlock(context, block)),
    isRtl: article.isRtl,
    isPart: article.isPartial,
  };
}

// The UI keeps web pages by id, so the id follows from the address
export function buildApiWebPageId(url: string) {
  return String(hashString(url));
}

export function buildApiWebPage(context: NormalizeContext, preview: LinkPreview): ApiWebPageFull {
  const { url, media, article } = preview;
  const content = media && buildApiMediaContent(context, media, 0);
  const page: ApiInstantViewPage | undefined = article && context.capabilities.articles
    ? { ...buildApiArticle(context, article), url, views: article.viewCount, isV2: true } : undefined;

  return {
    mediaType: 'webpage',
    webpageType: 'full',
    id: buildApiWebPageId(url),
    url,
    // Tells the UI whether the page it holds is still the current one
    hash: article?.isPartial ? 0 : 1,
    displayUrl: preview.displayUrl ?? url.replace(RE_SCHEME, '').replace(/\/$/, ''),
    siteName: preview.siteName,
    title: preview.title,
    description: preview.description,
    photo: content?.photo,
    video: content?.video,
    audio: content?.audio,
    document: content?.document,
    hasLargeMedia: preview.isMediaLarge,
    cachedPage: page,
  };
}

function buildApiBlock(context: NormalizeContext, block: ArticleBlock): ApiPageBlock {
  const toText = (text?: FormattedText) => (text ? buildApiRichText(context, text) : EMPTY_TEXT);
  const toCaption = (text?: FormattedText): ApiPageCaption => ({ text: toText(text), credit: EMPTY_TEXT });
  const toBlocks = (blocks: ArticleBlock[]) => blocks.map((item) => buildApiBlock(context, item));

  switch (block.type) {
    case 'title':
    case 'subtitle':
    case 'kicker':
    case 'paragraph':
    case 'footer':
      return { type: block.type, text: toText(block.text) };
    case 'heading':
      return { type: HEADING_TYPES[block.level - 1], text: toText(block.text) };
    case 'byline':
      return { type: 'authorDate', author: toText(block.author), publishedDate: block.publishedAt ?? 0 };
    case 'code':
      return { type: 'preformatted', text: toText(block.text), language: block.language ?? '' };
    case 'math':
    case 'divider':
    case 'anchor':
      return block;
    case 'list': {
      const items = block.items.map(({ text, blocks, isChecked }): ApiPageListItem & ApiPageListOrderedItem => {
        const checkbox = isChecked !== undefined
          ? { isCheckbox: true as const, isChecked: isChecked ? true as const : undefined } : undefined;
        return blocks
          ? { type: 'blocks', blocks: toBlocks(blocks), ...checkbox }
          : { type: 'text', text: toText(text), ...checkbox };
      });
      return block.isOrdered ? { type: 'orderedList', items, start: block.start } : { type: 'list', items };
    }
    case 'quote': {
      const caption = toText(block.caption);
      if (block.blocks) return { type: 'blockquoteBlocks', blocks: toBlocks(block.blocks), caption };
      return { type: block.isPull ? 'pullquote' : 'blockquote', text: toText(block.text), caption };
    }
    case 'media':
      return buildApiMediaBlock(context, block.media, toCaption(block.caption), block.url);
    case 'gallery':
      return {
        type: block.layout === 'slides' ? 'slideshow' : 'collage',
        items: block.items.map((media) => buildApiMediaBlock(context, media, EMPTY_CAPTION)),
        caption: toCaption(block.caption),
      };
    case 'embed':
      return {
        type: 'embed',
        url: block.url,
        html: block.html,
        width: block.width,
        height: block.height,
        isFullWidth: block.width === undefined ? true : undefined,
        caption: toCaption(block.caption),
      };
    case 'table':
      return {
        type: 'table',
        title: toText(block.title),
        rows: block.rows.map((cells) => ({ cells: cells.map((cell) => buildApiTableCell(context, cell)) })),
        isBordered: block.isBordered,
        isStriped: block.isStriped,
      };
    case 'details':
      return {
        type: 'details', title: toText(block.title), blocks: toBlocks(block.blocks), isOpen: block.isOpen,
      };
    case 'related':
      return {
        type: 'relatedArticles',
        title: toText(block.title),
        articles: block.articles.map(({ image, publishedAt, ...article }) => ({
          ...article,
          photo: image && buildApiMediaContent(context, image, 0).photo,
          publishedDate: publishedAt,
          webPageId: buildApiWebPageId(article.url),
        })),
      };
    case 'chat':
      return { type: 'channel', channelUsername: block.handle, title: block.title };
  }
}

function buildApiMediaBlock(
  context: NormalizeContext, media: ProtocolMedia, caption: ApiPageCaption, url?: string,
): ApiPageBlock {
  const {
    photo, video, audio, document, location,
  } = buildApiMediaContent(context, media, 0);
  if (photo) return { type: 'photo', photo, caption, url, isSpoiler: photo.isSpoiler ? true : undefined };
  if (video) {
    return {
      type: 'video',
      video,
      caption,
      isAutoplay: video.isGif ? true : undefined,
      isLoop: video.isGif ? true : undefined,
      isSpoiler: video.isSpoiler ? true : undefined,
    };
  }
  if (audio) return { type: 'audio', audio, caption };
  if (document) return { type: 'document', document, caption };
  if (location) {
    return {
      type: 'map', geo: location.geo, zoom: MAP_ZOOM, width: MAP_WIDTH, height: MAP_HEIGHT, caption,
    };
  }
  return { type: 'unsupported' };
}

function buildApiTableCell(context: NormalizeContext, cell: ArticleTableCell): ApiPageTableCell {
  return {
    text: cell.text && buildApiRichText(context, cell.text),
    colspan: cell.colSpan,
    rowspan: cell.rowSpan,
    isHeader: cell.isHeader,
    alignCenter: cell.align === 'center' ? true : undefined,
    alignRight: cell.align === 'end' ? true : undefined,
    verticalAlignMiddle: cell.verticalAlign === 'middle' ? true : undefined,
    verticalAlignBottom: cell.verticalAlign === 'bottom' ? true : undefined,
  };
}

// Entities may overlap, while rich text is a tree: every stretch of text between two entity bounds becomes a node of
// its own, inside the entities that cover it
function buildApiRichText(context: NormalizeContext, { text, entities = [] }: FormattedText): ApiRichText {
  if (!text) return EMPTY_TEXT;

  const bounds = [...new Set([
    0, text.length, ...entities.flatMap(({ offset, length }) => [offset, offset + length]),
  ])].filter((bound) => bound >= 0 && bound <= text.length).sort((left, right) => left - right);
  const texts = bounds.slice(0, -1).map((start, index) => {
    const end = bounds[index + 1];
    const covering = entities.filter(({ offset, length }) => offset <= start && offset + length >= end)
      .sort((left, right) => left.length - right.length);
    return covering.reduce<ApiRichText>(
      (node, entity) => wrapNode(context, node, entity), { type: 'plain', text: text.slice(start, end) },
    );
  });

  return texts.length === 1 ? texts[0] : { type: 'concat', texts };
}

function wrapNode({ identity, media }: NormalizeContext, text: ApiRichText, entity: TextEntity): ApiRichText {
  switch (entity.type) {
    case 'textUrl':
      return { type: 'url', text, url: entity.url };
    case 'mentionName':
      return { type: 'mentionName', text, userId: identity.toEngineId(entity.user) };
    case 'customEmoji':
      return {
        type: 'customEmoji', documentId: media.toEngineId(entity.emoji), alt: text.type === 'plain' ? text.text : '',
      };
    case 'math':
      return { type: 'math', source: text.type === 'plain' ? text.text : '' };
    default: {
      const type = NODE_TYPES[entity.type];
      return type ? { type, text } : text;
    }
  }
}

// What the user wrote in the formatted composer. Blocks the composer cannot make are left out.
export function buildArticle(context: NormalizeContext, { blocks, isRtl }: ApiInputRichMessage): Article {
  return { blocks: buildBlocks(context, blocks), isRtl };
}

function buildBlocks(context: NormalizeContext, blocks: ApiPageBlock[]): ArticleBlock[] {
  return blocks.map((block) => buildBlock(context, block)).filter(Boolean);
}

function buildBlock(context: NormalizeContext, block: ApiPageBlock): ArticleBlock | undefined {
  const toText = (text: ApiRichText) => buildTextFromRich(context, text);
  const toOptional = (text: ApiRichText) => {
    const result = toText(text);
    return result.text ? result : undefined;
  };

  switch (block.type) {
    case 'title':
    case 'subtitle':
    case 'kicker':
    case 'paragraph':
    case 'footer':
      return { type: block.type, text: toText(block.text) };
    case 'header':
      return { type: 'heading', level: 2, text: toText(block.text) };
    case 'subheader':
      return { type: 'heading', level: 3, text: toText(block.text) };
    case 'heading1':
    case 'heading2':
    case 'heading3':
    case 'heading4':
    case 'heading5':
    case 'heading6':
      return {
        type: 'heading',
        level: HEADING_TYPES.indexOf(block.type) + 1 as Extract<ArticleBlock, { type: 'heading' }>['level'],
        text: toText(block.text),
      };
    case 'preformatted':
      return { type: 'code', text: toText(block.text), language: block.language || undefined };
    case 'math':
    case 'divider':
    case 'anchor':
      return block;
    case 'list':
    case 'orderedList':
      return {
        type: 'list',
        isOrdered: block.type === 'orderedList' ? true : undefined,
        start: block.type === 'orderedList' ? block.start : undefined,
        items: block.items.map((item) => ({
          text: item.type === 'text' ? toText(item.text) : undefined,
          blocks: item.type === 'blocks' ? buildBlocks(context, item.blocks) : undefined,
          isChecked: item.isCheckbox ? Boolean(item.isChecked) : undefined,
        })),
      };
    case 'blockquote':
    case 'pullquote':
      return {
        type: 'quote',
        text: toText(block.text),
        caption: toOptional(block.caption),
        isPull: block.type === 'pullquote' ? true : undefined,
      };
    case 'blockquoteBlocks':
      return { type: 'quote', blocks: buildBlocks(context, block.blocks), caption: toOptional(block.caption) };
    case 'photo':
    case 'video':
    case 'audio':
    case 'document': {
      const media = buildMediaFromBlock(context, block);
      return media && { type: 'media', media, caption: toOptional(block.caption.text) };
    }
    case 'collage':
    case 'slideshow':
      return {
        type: 'gallery',
        layout: block.type === 'slideshow' ? 'slides' : 'grid',
        items: block.items.map((item) => buildMediaFromBlock(context, item)).filter(Boolean),
        caption: toOptional(block.caption.text),
      };
    case 'table':
      return {
        type: 'table',
        title: toOptional(block.title),
        rows: block.rows.map(({ cells }) => cells.map((cell) => ({
          text: cell.text && toText(cell.text),
          colSpan: cell.colspan,
          rowSpan: cell.rowspan,
          isHeader: cell.isHeader,
          align: cell.alignCenter ? 'center' as const : cell.alignRight ? 'end' as const : undefined,
          verticalAlign: cell.verticalAlignMiddle ? 'middle' as const
            : cell.verticalAlignBottom ? 'bottom' as const : undefined,
        }))),
        isBordered: block.isBordered,
        isStriped: block.isStriped,
      };
    case 'details':
      return {
        type: 'details', title: toText(block.title), blocks: buildBlocks(context, block.blocks), isOpen: block.isOpen,
      };
    default:
      return undefined;
  }
}

function buildMediaFromBlock(context: NormalizeContext, block: ApiPageBlock): FileMedia | undefined {
  switch (block.type) {
    case 'photo':
      return buildFileMedia(context, block.photo);
    case 'video':
      return buildFileMedia(context, block.video);
    case 'audio':
      return buildFileMedia(context, block.audio);
    case 'document':
      return buildFileMedia(context, block.document);
    default:
      return undefined;
  }
}

// A file the UI already shows, as the adapter knows it
export function buildFileMedia(
  { media }: NormalizeContext, file: ApiPhoto | ApiVideo | ApiAudio | ApiDocument,
): FileMedia | undefined {
  const ref = file.id !== undefined ? media.toRef(file.id) : undefined;
  if (ref === undefined) return undefined;

  switch (file.mediaType) {
    case 'photo': {
      const { width, height } = file.sizes[file.sizes.length - 1];
      return {
        type: 'photo', ref, width, height, isSpoiler: file.isSpoiler ? true : undefined,
      };
    }
    case 'video':
      return {
        type: 'video',
        ref,
        width: file.width ?? 0,
        height: file.height ?? 0,
        duration: file.duration,
        mimeType: file.mimeType,
        size: file.size,
        fileName: file.fileName,
        isGif: file.isGif ? true : undefined,
        isSpoiler: file.isSpoiler ? true : undefined,
        isStreamable: file.supportsStreaming ? true : undefined,
      };
    case 'audio':
      return {
        type: 'audio',
        ref,
        duration: file.duration,
        size: file.size,
        mimeType: file.mimeType,
        fileName: file.fileName,
        title: file.title,
        performer: file.performer,
      };
    case 'document':
      return {
        type: 'document', ref, fileName: file.fileName, size: file.size, mimeType: file.mimeType,
      };
  }
}

function buildTextFromRich(context: NormalizeContext, richText: ApiRichText): FormattedText {
  const entities: TextEntity[] = [];
  let text = '';

  function visit(node: ApiRichText) {
    const offset = text.length;
    switch (node.type) {
      case 'empty':
      case 'image':
      case 'button':
        return;
      case 'plain':
        text += node.text;
        return;
      case 'concat':
        node.texts.forEach(visit);
        return;
      case 'math':
        text += node.source;
        entities.push({ type: 'math', offset, length: node.source.length });
        return;
      case 'customEmoji': {
        text += node.alt;
        const emoji = context.media.toRef(node.documentId);
        if (emoji !== undefined) {
          entities.push({
            type: 'customEmoji', offset, length: node.alt.length, emoji,
          });
        }
        return;
      }
      default:
        visit(node.text);
    }

    const length = text.length - offset;
    if (!length) return;

    if (node.type === 'url') {
      entities.push({
        type: 'textUrl', offset, length, url: node.url,
      });
    } else if (node.type === 'mentionName') {
      const user = context.identity.toPeerRef(node.userId);
      if (user?.kind === 'user') {
        entities.push({
          type: 'mentionName', offset, length, user: { kind: 'user', id: user.id },
        });
      }
    } else {
      const type = ENTITY_TYPES[node.type];
      if (type) entities.push({ type, offset, length });
    }
  }

  visit(richText);
  entities.sort((left, right) => left.offset - right.offset || right.length - left.length);
  return entities.length ? { text, entities } : { text };
}
