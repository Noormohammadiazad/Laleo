// SPDX-License-Identifier: GPL-3.0-only

import type { ProtocolChat, ProtocolMessage, ProtocolUser } from './entities';
import type { StickerMedia } from './media';
import type { PeerRef } from './refs';
import type { FormattedText } from './text';

// What a business shows on its profile
export type BusinessProfile = {
  address?: string;
  coordinates?: { latitude: number; longitude: number };
  hours?: {
    // An IANA name, such as `Asia/Tehran`
    timeZone: string;
    // Minutes since Monday 00:00 in that time zone; a range may cross midnight, up to 7 days and one day more
    ranges: { start: number; end: number }[];
  };
  // Greets a user whose chat with the business has no messages yet
  intro?: { title: string; text: string; sticker?: StickerMedia };
};

// Messages the current user prepared, which `/<shortcut>` sends in a chat
export type QuickReply = {
  id: string;
  shortcut: string;
  // In the order they are sent
  messages: ProtocolMessage[];
};

export interface BusinessPort {
  quickReplies(): Promise<QuickReply[]>;
  sendQuickReply(chat: PeerRef, id: string): Promise<void>;
  // A link that opens a chat with a text in the composer
  chatLink?(slug: string): Promise<{
    chat: PeerRef; text: FormattedText; users?: ProtocolUser[]; chats?: ProtocolChat[];
  } | undefined>;
}
