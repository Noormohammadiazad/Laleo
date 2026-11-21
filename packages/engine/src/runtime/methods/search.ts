// SPDX-License-Identifier: GPL-3.0-only

import type {
  GlobalSearchQuery, Page, ProtocolMessage, SharedMediaKind,
} from '@laleo/protocol';

import type { SearchResults } from '../../api/engine/methods';
import type { ApiGlobalMessageSearchType, ApiMessageSearchContext } from '../../api/types';
import type { Runtime } from '../runtime';
import type { RuntimeMethods } from './types';

import { buildApiMessages } from '../messages';
import { buildApiUserStatuses, buildEngineIds } from '../normalize/peers';
import { deliverPeers } from '../runtime';

const PUBLIC_POSTS_LIMIT = 20;
const KINDS: Partial<Record<ApiGlobalMessageSearchType, SharedMediaKind>> = {
  media: 'media', documents: 'documents', links: 'links', audio: 'audio', voice: 'voice',
};
const CHAT_KINDS: Partial<Record<ApiMessageSearchContext, GlobalSearchQuery['chatKind']>> = {
  users: 'users', groups: 'groups', channels: 'channels',
};

export const SEARCH_METHODS = {
  async searchChats(runtime, { query }) {
    const result = await runtime.adapter.search?.peers?.(query);
    if (!result) return undefined;

    deliverPeers(runtime, result.users, result.chats);
    return {
      accountResultIds: buildEngineIds(runtime.context, result.known),
      globalResultIds: buildEngineIds(runtime.context, result.others),
    };
  },

  searchMessagesGlobal(runtime, {
    query, offsetId, limit, type = 'text', context: chatContext = 'all', minDate, maxDate,
  }) {
    const { search } = runtime.adapter;
    const text = query || undefined;
    if (type === 'publicPosts') return searchPublicPosts(runtime, { text, offsetId, limit });

    return searchInPages(runtime, {
      listKey: JSON.stringify([query, type, chatContext, minDate, maxDate]), offsetId,
    }, (cursor) => search?.global?.({
      text,
      kind: KINDS[type],
      chatKind: type === 'channels' ? 'channels' : CHAT_KINDS[chatContext],
      after: minDate || undefined,
      before: maxDate || undefined,
      cursor,
      limit,
    }));
  },

  searchPublicPosts(runtime, {
    hashtag, query, offsetId, limit = PUBLIC_POSTS_LIMIT,
  }) {
    return searchPublicPosts(runtime, { text: hashtag ? `#${hashtag}` : query, offsetId, limit });
  },

  // No protocol of ours counts these searches, so all of them are free
  checkSearchPostsFlood: (_runtime, query) => Promise.resolve({
    query, queryIsFree: true, totalDaily: 0, remains: 1, starsAmount: 0,
  }),
} satisfies RuntimeMethods;

async function searchPublicPosts(
  runtime: Runtime, { text, offsetId, limit }: { text?: string; offsetId?: number; limit: number },
) {
  const { search } = runtime.adapter;
  if (!text) return undefined;

  return searchInPages(runtime, { listKey: `posts:${text}`, offsetId }, (cursor) => (
    search?.publicPosts?.({ text, cursor, limit })
  ));
}

// The UI pages by the last message of the previous page; the adapter pages with cursors
async function searchInPages(
  runtime: Runtime,
  { listKey, offsetId }: { listKey: string; offsetId?: number },
  fetchPage: (cursor?: string) => Promise<Page<ProtocolMessage>> | undefined,
): Promise<SearchResults | undefined> {
  const { context, cursors } = runtime;
  const page = await fetchPage(offsetId ? cursors.get(`search:${listKey}:${offsetId}`) : undefined);
  if (!page) return undefined;

  deliverPeers(runtime, page.users, page.chats);
  const messages = await buildApiMessages(runtime, page.items);
  const lastMessage = messages[messages.length - 1];
  if (page.next && lastMessage) cursors.set(`search:${listKey}:${lastMessage.id}`, page.next);

  return {
    messages,
    topics: [],
    userStatusesById: buildApiUserStatuses(context, page.users || []),
    totalCount: page.total ?? messages.length,
    nextOffsetRate: page.next ? lastMessage?.date : undefined,
    nextOffsetPeerId: page.next ? lastMessage?.chatId : undefined,
    nextOffsetId: page.next ? lastMessage?.id : undefined,
  };
}
