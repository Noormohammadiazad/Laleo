// SPDX-License-Identifier: GPL-3.0-only

import type {
  ArticlesPort, BusinessPort, QuickReply, StatisticsGraph, StatisticsPort,
} from '@laleo/protocol';
import { ProtocolError } from '@laleo/protocol';

import type { MemoryState } from '../state';

import { addMessage, requireMessage } from '../chatState';
import { getWorld, requireChat } from '../state';
import { getChatMessages, PEERS, SELF_REF } from '../world';
import {
  ARTICLE_URL, CHAT_LINK_SLUG, LINK_PREVIEW, REPORT_ARTICLE,
} from '../world/showcase';

const DAY = 86400;
const PERIOD_DAYS = 14;
const HOURS_PER_DAY = 24;
const LATE_GRAPH_TOKEN = 'languages';
const RECENT_POST_COUNT = 3;
const COLORS = { teal: '#0d9488', indigo: '#6366f1', amber: '#d97706' };

export function createArticlesPort(state: MemoryState): ArticlesPort {
  return {
    page: (url) => Promise.resolve(url.startsWith(ARTICLE_URL) ? LINK_PREVIEW : undefined),
    message(ref) {
      const { article } = requireMessage(state, ref);
      return Promise.resolve(article?.isPartial ? REPORT_ARTICLE : article);
    },
  };
}

export function createStatisticsPort(state: MemoryState): StatisticsPort {
  return {
    chat(chat) {
      const record = requireChat(state, chat);
      const { epoch } = getWorld(state);
      const members = record.chat.memberCount ?? 0;
      const posts = getChatMessages(record).filter(({ viewCount }) => viewCount).slice(-RECENT_POST_COUNT).reverse();
      const isBroadcast = record.chat.isBroadcast;

      return Promise.resolve({
        period: { from: epoch - PERIOD_DAYS * DAY, to: epoch },
        metrics: isBroadcast ? {
          members: { current: members, previous: members - 90 },
          viewsPerPost: { current: 1057, previous: 980 },
          sharesPerPost: { current: 6, previous: 7 },
          reactionsPerPost: { current: 41, previous: 36 },
        } : {
          members: { current: members, previous: members - 1 },
          messages: { current: 84, previous: 61 },
          activeMembers: { current: 5, previous: 4 },
          posters: { current: 4, previous: 4 },
        },
        notifications: isBroadcast ? { enabled: Math.round(members * 0.62), total: members } : undefined,
        graphs: {
          growth: buildGraph(epoch, 'line', [['Members', COLORS.teal, members, 6]], { zoomToken: 'growth' }),
          members: buildGraph(epoch, 'bar', [['Joined', COLORS.teal, 9, 4], ['Left', COLORS.amber, 2, 1]]),
          hours: buildGraph(epoch, 'line', [['This week', COLORS.indigo, 40, 9]], { isByHour: true }),
          languages: { token: LATE_GRAPH_TOKEN },
        },
        recentPosts: posts.map(({ ref, viewCount, shareCount }) => ({
          message: ref, views: viewCount, shares: shareCount, reactions: 0,
        })),
      });
    },

    message(ref) {
      const { viewCount, shareCount } = requireMessage(state, ref);
      const { epoch } = getWorld(state);
      return Promise.resolve({
        views: viewCount,
        shares: shareCount,
        reactions: 0,
        graphs: { views: buildGraph(epoch, 'line', [['Views', COLORS.teal, 80, 12]]) },
      });
    },

    shares: () => Promise.resolve({ items: [], total: 0 }),

    graph(token) {
      const { epoch } = getWorld(state);
      if (token === LATE_GRAPH_TOKEN) {
        return Promise.resolve(buildGraph(epoch, 'share', [
          ['فارسی', COLORS.teal, 45, 5], ['English', COLORS.indigo, 35, 4], ['العربية', COLORS.amber, 20, 3],
        ]));
      }
      if (token === 'growth') {
        return Promise.resolve(buildGraph(epoch, 'line', [['Members', COLORS.teal, 1800, 2]], { isByHour: true }));
      }
      return Promise.reject(new ProtocolError({ code: 'NOT_FOUND', message: `Unknown graph ${token}` }));
    },
  };
}

// Waves around a base value, the same on every run
function buildGraph(
  epoch: number,
  kind: StatisticsGraph['kind'],
  lines: [name: string, color: string, base: number, swing: number][],
  options?: Pick<StatisticsGraph, 'isByHour' | 'zoomToken'>,
): StatisticsGraph {
  const length = options?.isByHour ? HOURS_PER_DAY : PERIOD_DAYS;
  const lastDay = epoch - (epoch % DAY);
  return {
    kind,
    x: Array.from({ length }, (_, index) => (options?.isByHour ? index : lastDay - (length - 1 - index) * DAY)),
    lines: lines.map(([name, color, base, swing], line) => ({
      name,
      color,
      values: Array.from({ length }, (_, index) => Math.round(base + swing * Math.sin(index * 0.8 + line))),
    })),
    ...options,
  };
}

export function createBusinessPort(state: MemoryState): BusinessPort {
  function buildReply(id: string, shortcut: string, texts: string[]): QuickReply {
    const { epoch } = getWorld(state);
    return {
      id,
      shortcut,
      messages: texts.map((text, index) => ({
        ref: { chat: SELF_REF, id: String(index + 1) }, date: epoch, sender: SELF_REF, isOutgoing: true, text: { text },
      })),
    };
  }

  function getReplies() {
    return [
      buildReply('1', 'hello', ['Hello! How can I help?', 'سلام! چطور می‌توانم کمک کنم؟']),
      buildReply('2', 'hours', ['We are open from 7 to 19, Monday to Saturday.']),
    ];
  }

  return {
    quickReplies: () => Promise.resolve(getReplies()),

    sendQuickReply(chat, id) {
      const reply = getReplies().find((item) => item.id === id);
      if (!reply) return Promise.reject(new ProtocolError({ code: 'NOT_FOUND', message: `Unknown reply ${id}` }));

      reply.messages.forEach(({ text }) => addMessage(state, requireChat(state, chat), { text }));
      return Promise.resolve();
    },

    chatLink(slug) {
      return Promise.resolve(slug === CHAT_LINK_SLUG ? {
        chat: PEERS.bakery,
        text: { text: 'سلام، برای فردا دو نان سنگک می‌خواهم.' },
        users: [getWorld(state).users.get(PEERS.bakery.id)!],
      } : undefined);
    },
  };
}
