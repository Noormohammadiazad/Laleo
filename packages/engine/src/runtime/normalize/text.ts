// SPDX-License-Identifier: GPL-3.0-only

import type { FormattedText, TextEntity, TextEntityType } from '@laleo/protocol';

import type { ApiFormattedText, ApiMessageEntity } from '../../api/types';
import type { NormalizeContext } from './context';
import { ApiMessageEntityTypes } from '../../api/types';

// Only articles show them
type ArticleEntityType = 'marked' | 'subscript' | 'superscript' | 'math';
type PlainEntityType = Exclude<
  TextEntityType, 'pre' | 'textUrl' | 'mentionName' | 'blockquote' | 'customEmoji' | ArticleEntityType
>;

const PLAIN_ENTITY_TYPES = {
  bold: ApiMessageEntityTypes.Bold,
  italic: ApiMessageEntityTypes.Italic,
  underline: ApiMessageEntityTypes.Underline,
  strike: ApiMessageEntityTypes.Strike,
  spoiler: ApiMessageEntityTypes.Spoiler,
  code: ApiMessageEntityTypes.Code,
  url: ApiMessageEntityTypes.Url,
  email: ApiMessageEntityTypes.Email,
  phone: ApiMessageEntityTypes.Phone,
  mention: ApiMessageEntityTypes.Mention,
  hashtag: ApiMessageEntityTypes.Hashtag,
  cashtag: ApiMessageEntityTypes.Cashtag,
  botCommand: ApiMessageEntityTypes.BotCommand,
  payment: ApiMessageEntityTypes.PaymentTarget,
} as const satisfies Record<PlainEntityType, ApiMessageEntityTypes>;

const PROTOCOL_ENTITY_TYPES = Object.fromEntries(
  Object.entries(PLAIN_ENTITY_TYPES).map(([protocolType, apiType]) => [apiType, protocolType]),
) as Partial<Record<ApiMessageEntityTypes, PlainEntityType>>;

export function buildApiFormattedText(context: NormalizeContext, { text, entities }: FormattedText): ApiFormattedText {
  if (!entities?.length) return { text };
  return { text, entities: entities.map((entity) => buildApiEntity(context, entity)).filter(Boolean) };
}

function buildApiEntity({ identity, media }: NormalizeContext, entity: TextEntity): ApiMessageEntity | undefined {
  const { offset, length } = entity;
  switch (entity.type) {
    case 'pre':
      return {
        type: ApiMessageEntityTypes.Pre, offset, length, language: entity.language,
      };
    case 'textUrl':
      return {
        type: ApiMessageEntityTypes.TextUrl, offset, length, url: entity.url,
      };
    case 'mentionName':
      return {
        type: ApiMessageEntityTypes.MentionName, offset, length, userId: identity.toEngineId(entity.user),
      };
    case 'blockquote':
      return {
        type: ApiMessageEntityTypes.Blockquote, offset, length, canCollapse: entity.isCollapsed,
      };
    case 'customEmoji':
      return {
        type: ApiMessageEntityTypes.CustomEmoji, offset, length, documentId: media.toEngineId(entity.emoji),
      };
    case 'marked':
    case 'subscript':
    case 'superscript':
    case 'math':
      return undefined;
    default:
      return { type: PLAIN_ENTITY_TYPES[entity.type], offset, length };
  }
}

// The text the user typed, for a send. Entities the protocol has no word for, such as local timestamps, are dropped.
export function buildFormattedText(
  { identity, media }: NormalizeContext, text: string, entities?: ApiMessageEntity[],
): FormattedText {
  const protocolEntities = entities?.map((entity): TextEntity | undefined => {
    const { offset, length } = entity;
    switch (entity.type) {
      case ApiMessageEntityTypes.Pre:
        return {
          type: 'pre', offset, length, language: entity.language,
        };
      case ApiMessageEntityTypes.TextUrl:
        return {
          type: 'textUrl', offset, length, url: entity.url,
        };
      case ApiMessageEntityTypes.MentionName: {
        const user = identity.toPeerRef(entity.userId);
        return user?.kind === 'user' ? {
          type: 'mentionName', offset, length, user: { kind: 'user', id: user.id },
        } : undefined;
      }
      case ApiMessageEntityTypes.Blockquote:
        return {
          type: 'blockquote', offset, length, isCollapsed: entity.canCollapse ? true : undefined,
        };
      case ApiMessageEntityTypes.CustomEmoji: {
        const emoji = media.toRef(entity.documentId);
        return emoji ? {
          type: 'customEmoji', offset, length, emoji,
        } : undefined;
      }
      default: {
        const type = PROTOCOL_ENTITY_TYPES[entity.type];
        return type ? { type, offset, length } : undefined;
      }
    }
  }).filter(Boolean);

  return protocolEntities?.length ? { text, entities: protocolEntities } : { text };
}
