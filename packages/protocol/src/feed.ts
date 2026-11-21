// SPDX-License-Identifier: GPL-3.0-only

import type { ProtocolChat, ProtocolMessage, ProtocolUser } from './entities';
import type { MessageRef, PeerRef } from './refs';

// A place in the feed, which goes by date across chats
export type FeedPosition = { post: MessageRef; date: number };

// Where the feed takes posts from. Without folders, from every channel the user follows.
export type FeedSources = { folderIds: string[]; excludesArchive?: true };

export type InterestCategory = { id: string; title: string; emoji?: string };

type WithPeers<T> = T & { users?: ProtocolUser[]; chats?: ProtocolChat[] };

// Posts of many channels in one list
export interface FeedPort {
  // The newest first, `limit` messages at most; fewer end the feed. `readUpTo` is how far the user has read.
  following(query: { before?: FeedPosition; limit: number; sources: FeedSources }): Promise<WithPeers<{
    messages: ProtocolMessage[];
    readUpTo?: FeedPosition;
  }>>;
  markRead(upTo: FeedPosition): Promise<void>;
  // With `feed.feedOnly`: a followed channel shows up in the feed and not in the chat list, or in both.
  // `ProtocolChat.isFeedOnly` tells which.
  setFeedOnly?(channel: PeerRef, isFeedOnly: boolean): Promise<void>;
  recommended?: RecommendedFeedPort;
  interests?: InterestsPort;
}

// Posts the backend picks for the user, also from channels they do not follow
export interface RecommendedFeedPort {
  // The next picks, or the ones that match `search`. The messages of an album are one post. An empty list ends the
  // feed. `shouldRefresh` asks for new picks in front of those already shown.
  list(query: { search?: string; limit: number; shouldRefresh?: boolean }): Promise<WithPeers<{
    posts: ProtocolMessage[][];
    // With `feed.interests`: ask the user what they like before the first post
    isMissingInterests?: true;
  }>>;
  rate(post: MessageRef, isLiked: boolean): Promise<void>;
  // Channels the user does not want posts from
  hidden(query: { cursor?: string; limit: number }): Promise<{ chats: ProtocolChat[]; total: number; next?: string }>;
  setHidden(channel: PeerRef, isHidden: boolean): Promise<void>;
}

export interface InterestsPort {
  list(): Promise<{ categories: InterestCategory[]; selectedIds: string[] }>;
  select(ids: string[]): Promise<void>;
}
