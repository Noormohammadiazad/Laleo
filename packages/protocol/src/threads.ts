// SPDX-License-Identifier: GPL-3.0-only

import type {
  NotifySettings, Page, ProtocolMessage, ReadState,
} from './entities';
import type { MediaRef, MessageRef, PeerRef } from './refs';

// A thread is a part of a chat's messages with its own read state. `HistoryQuery.thread`, `SendRequest.thread` and
// `ProtocolMessage.thread` name it: in a chat with topics by the id of a topic, elsewhere by the id of the message it
// hangs from, such as a post with comments.

export type Topic = {
  id: string;
  title: string;
  // `0xRRGGBB`, for the letter icon of a topic without `icon`
  iconColor?: number;
  // A custom emoji
  icon?: MediaRef;
  createdAt: number;
  creator?: PeerRef;
  isPinned?: true;
  // Only those who manage topics can write
  isClosed?: true;
  // Only for the general topic
  isHidden?: true;
  notify?: NotifySettings;
  read: ReadState;
  lastMessage?: ProtocolMessage;
};

export type TopicEdit = {
  title?: string;
  icon?: MediaRef;
  isClosed?: boolean;
  isHidden?: boolean;
};

// The topics of chats with `ProtocolChat.topics`. Changes also arrive as `topic.upsert` and `topic.delete` updates.
export interface TopicsPort {
  // Pinned topics lead the first page, in order; the rest follow by their last message
  list(chat: PeerRef, query: { text?: string; cursor?: string; limit: number }): Promise<Page<Topic>>;
  byIds(chat: PeerRef, ids: string[]): Promise<Page<Topic>>;
  create(chat: PeerRef, topic: { title: string; iconColor?: number; icon?: MediaRef }): Promise<Topic>;
  edit(chat: PeerRef, id: string, change: TopicEdit): Promise<void>;
  // Deletes the topic with its messages
  delete(chat: PeerRef, id: string): Promise<void>;
  setPinned(chat: PeerRef, id: string, isPinned: boolean): Promise<void>;
  setNotify?(chat: PeerRef, id: string, settings: NotifySettings): Promise<void>;
  // Turns topics on or off for a group
  setEnabled?(chat: PeerRef, isEnabled: boolean): Promise<void>;
}

// The comments of a post, as its `ProtocolMessage.comments` summarizes them
export type CommentsSummary = {
  // The chat that holds them
  chat: PeerRef;
  count: number;
  // The latest commenters, newest first
  recent?: PeerRef[];
  // Newer than what the current user has read
  hasUnread?: true;
};

export interface CommentsPort {
  // Finds the thread of a post, or the thread that hangs from a message of the chat with the comments. `root` is the
  // post as that chat shows it, with all messages of an album; the first one names the thread.
  open(message: MessageRef): Promise<{
    chat: PeerRef;
    root: ProtocolMessage[];
    read: ReadState;
    lastMessage?: ProtocolMessage;
    total: number;
  } & Pick<Page<never>, 'users' | 'chats'>>;

  // With `comments.linking`: the groups that can hold the comments of a channel, and choosing one or none
  candidates?(): Promise<Page<PeerRef>>;
  link?(channel: PeerRef, group: PeerRef | undefined): Promise<void>;
}
