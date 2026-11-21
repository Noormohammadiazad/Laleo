// SPDX-License-Identifier: GPL-3.0-only

import type { Page, ProtocolChat } from './entities';
import type { MessageRef, PeerRef } from './refs';

export type StatisticsGraph = {
  // `share` stacks the lines to 100%
  kind: 'line' | 'bar' | 'stackedBar' | 'share' | 'steps';
  // Unix seconds, evenly spaced; or hours from 0 to 23 with `isByHour`
  x: number[];
  isByHour?: true;
  lines: { name: string; color?: string; values: number[] }[];
  // The second line has a scale of its own
  hasSecondScale?: true;
  // The graph can be opened by day with `StatisticsPort.graph`
  zoomToken?: string;
};

// A graph, or the token `StatisticsPort.graph` loads it with when it takes long to compute
export type StatisticsGraphSource = StatisticsGraph | { token: string };

export type StatisticsMetric = 'members' | 'activeMembers' | 'posters' | 'messages' | 'viewsPerPost' | 'sharesPerPost'
  | 'reactionsPerPost' | 'viewsPerStory' | 'sharesPerStory' | 'reactionsPerStory';

export type StatisticsGraphKey = 'growth' | 'members' | 'notifications' | 'hours' | 'interactions' | 'viewSources'
  | 'memberSources' | 'languages' | 'reactions' | 'messages' | 'actions';

export type PostCounts = { views?: number; shares?: number; reactions?: number };

export type ChatStatistics = {
  // Unix seconds
  period: { from: number; to: number };
  // Averages or totals of the period, next to those of the period before
  metrics: Partial<Record<StatisticsMetric, { current: number; previous?: number }>>;
  // Members who get notifications
  notifications?: { enabled: number; total: number };
  graphs: Partial<Record<StatisticsGraphKey, StatisticsGraphSource>>;
  recentPosts?: (PostCounts & { message: MessageRef })[];
};

export type MessageStatistics = PostCounts & {
  graphs: { views?: StatisticsGraphSource; reactions?: StatisticsGraphSource };
};

// Of chats whose `ChatFull` has `canViewStatistics`
export interface StatisticsPort {
  chat(chat: PeerRef): Promise<ChatStatistics>;
  message?(message: MessageRef): Promise<MessageStatistics>;
  // The public messages that shared one
  shares?(message: MessageRef, query: { cursor?: string; limit: number }): Promise<Page<{
    message: MessageRef; views?: number;
  }> & { chats?: ProtocolChat[] }>;
  // Loads a graph by its token, or a closer look at the day of `x` by its `zoomToken`
  graph?(token: string, x?: number): Promise<StatisticsGraph>;
}
