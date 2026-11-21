// SPDX-License-Identifier: GPL-3.0-only

import type {
  ChatStatistics, MessageStatistics, PeerRef, StatisticsGraph as ProtocolGraph, StatisticsGraphKey,
  StatisticsGraphSource, StatisticsMetric,
} from '@laleo/protocol';

import type {
  ApiChannelStatistics, ApiGroupStatistics, ApiPostStatistics, StatisticsGraph, StatisticsOverviewItem,
  StatisticsOverviewPercentage, TypeStatisticsGraph,
} from '../../api/types';
import type { NormalizeContext } from './context';

const DAY = 24 * 60 * 60;
const HOUR = 60 * 60;
// How much of a long graph is in view at first
const VISIBLE_POINTS = 30;
const PERCENT = 100;
const MS = 1000;
const COLORS = [
  '#3497ED', '#2373DB', '#9ED448', '#5FB641', '#F5BD25', '#F79E39', '#E65850', '#5D5CDC', '#8E73D9', '#54B4C8',
];
const CHART_TYPES: Record<ProtocolGraph['kind'], StatisticsGraph['type']> = {
  line: 'line', bar: 'bar', stackedBar: 'bar', share: 'area', steps: 'step',
};
// The UI does not draw a graph it has no data for
const NO_GRAPH: TypeStatisticsGraph = { graphType: 'error', error: '' };

export function buildApiChannelStatistics(
  context: NormalizeContext, chat: PeerRef, stats: ChatStatistics,
): ApiChannelStatistics {
  const graph = (key: StatisticsGraphKey) => buildOptionalGraph(stats.graphs[key]);
  const metric = (key: StatisticsMetric) => buildOverviewItem(stats.metrics[key]);
  return {
    type: 'channel',
    growthGraph: graph('growth'),
    followersGraph: graph('members'),
    muteGraph: graph('notifications'),
    topHoursGraph: graph('hours'),
    reactionsByEmotionGraph: graph('reactions'),
    interactionsGraph: graph('interactions') || NO_GRAPH,
    viewsBySourceGraph: graph('viewSources') || NO_GRAPH,
    newFollowersBySourceGraph: graph('memberSources') || NO_GRAPH,
    languagesGraph: graph('languages') || NO_GRAPH,
    followers: metric('members'),
    viewsPerPost: metric('viewsPerPost'),
    sharesPerPost: metric('sharesPerPost'),
    reactionsPerPost: metric('reactionsPerPost'),
    viewsPerStory: metric('viewsPerStory'),
    sharesPerStory: metric('sharesPerStory'),
    reactionsPerStory: metric('reactionsPerStory'),
    enabledNotifications: buildOverviewPercentage(stats.notifications),
    recentPosts: (stats.recentPosts || []).flatMap(({
      message, views = 0, shares = 0, reactions = 0,
    }) => {
      const msgId = context.ordering.toOrdinal(chat, message.id);
      return msgId === undefined ? [] : [{
        type: 'message' as const, msgId, viewsCount: views, forwardsCount: shares, reactionsCount: reactions,
      }];
    }),
  };
}

export function buildApiGroupStatistics(stats: ChatStatistics): ApiGroupStatistics {
  const graph = (key: StatisticsGraphKey) => buildOptionalGraph(stats.graphs[key]);
  const metric = (key: StatisticsMetric) => buildOverviewItem(stats.metrics[key]);
  return {
    type: 'group',
    growthGraph: graph('growth'),
    membersGraph: graph('members'),
    topHoursGraph: graph('hours'),
    languagesGraph: graph('languages') || NO_GRAPH,
    messagesGraph: graph('messages') || NO_GRAPH,
    actionsGraph: graph('actions') || NO_GRAPH,
    period: { minDate: stats.period.from, maxDate: stats.period.to },
    members: metric('members'),
    viewers: metric('activeMembers'),
    messages: metric('messages'),
    posters: metric('posters'),
  };
}

export function buildApiPostStatistics(stats: MessageStatistics): ApiPostStatistics {
  return {
    viewsGraph: buildOptionalGraph(stats.graphs.views),
    reactionsGraph: buildOptionalGraph(stats.graphs.reactions),
    viewsCount: stats.views,
    forwardsCount: stats.shares,
    reactionsCount: stats.reactions,
  };
}

function buildOptionalGraph(source?: StatisticsGraphSource): TypeStatisticsGraph | undefined {
  if (!source) return undefined;
  return 'token' in source ? { graphType: 'async', token: source.token } : buildApiGraph(source);
}

export function buildApiGraph({
  kind, x, lines, isByHour, hasSecondScale, zoomToken,
}: ProtocolGraph): StatisticsGraph {
  const lastIndex = Math.max(x.length - 1, 0);
  const labelFromIndex = Math.max(lastIndex - VISIBLE_POINTS, 0);
  const isDetailed = !isByHour && x.length > 1 && x[1] - x[0] < DAY;
  const formatter = isByHour ? undefined : isDetailed && x[1] - x[0] < HOUR ? 'statsFormat(\'5min\')'
    : isDetailed ? 'statsFormat(\'hour\')' : 'statsFormat(\'day\')';

  return {
    graphType: 'graph',
    type: CHART_TYPES[kind],
    zoomToken,
    labelFormatter: formatter,
    tooltipFormatter: formatter,
    labels: isByHour ? x : x.map((time) => time * MS),
    noCaption: Boolean(isByHour),
    withMinimap: true,
    hasSecondYAxis: hasSecondScale,
    isStacked: kind === 'stackedBar',
    isPercentage: kind === 'share',
    datasets: lines.map(({ name, color, values }, index) => ({
      name, color: color ?? COLORS[index % COLORS.length], values,
    })),
    minimapRange: [lastIndex ? labelFromIndex / lastIndex : 0, 1],
    labelFromIndex,
    labelToIndex: lastIndex,
  };
}

function buildOverviewItem(metric?: { current: number; previous?: number }): StatisticsOverviewItem {
  if (!metric) return { percentage: '' };

  const { current, previous } = metric;
  const change = previous !== undefined ? current - previous : 0;
  return { current, change, percentage: (previous ? (Math.abs(change) / previous) * PERCENT : 0).toFixed(2) };
}

function buildOverviewPercentage(
  { enabled, total }: { enabled: number; total: number } = { enabled: 0, total: 0 },
): StatisticsOverviewPercentage {
  return { part: enabled, total, percentage: (total ? (enabled / total) * PERCENT : 0).toFixed(2) };
}
