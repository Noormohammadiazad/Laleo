// SPDX-License-Identifier: GPL-3.0-only

import type { PeerRef, ProtocolMessage, ReadState } from '@laleo/protocol';
import { describe, expect, it } from 'vitest';

import type { NormalizeContext } from './context';

import { MessageOrderIndex } from '../ordering';
import { buildThreadReadState } from './messages';

const CHAT: PeerRef = { kind: 'group', id: 'guild' };
const LAST_MESSAGE: ProtocolMessage = { ref: { chat: CHAT, id: '12' }, date: 0 };
// Only the ordering takes part in building a read state
const CONTEXT = { ordering: new MessageOrderIndex() } as NormalizeContext;

describe('buildThreadReadState', () => {
  it('counts a chat with nothing unread and no mark as read up to its last message', () => {
    expect(getLastReadId({ unreadCount: 0 })).toBe(12);
  });

  it('keeps the mark of the adapter', () => {
    expect(getLastReadId({ unreadCount: 0, lastReadInboxId: '9' })).toBe(9);
    expect(getLastReadId({ unreadCount: 3, lastReadInboxId: '9' })).toBe(9);
  });

  it('leaves a chat with unread messages and no mark as never read', () => {
    expect(getLastReadId({ unreadCount: 12 })).toBeUndefined();
  });

  it('has no mark for a chat without messages', () => {
    expect(buildThreadReadState(CONTEXT, CHAT, { unreadCount: 0 }).lastReadInboxMessageId).toBeUndefined();
  });
});

function getLastReadId(read: ReadState) {
  return buildThreadReadState(CONTEXT, CHAT, read, LAST_MESSAGE).lastReadInboxMessageId;
}
