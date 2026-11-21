// SPDX-License-Identifier: GPL-3.0-only

import type { PeerRef, ProtocolChat } from '@laleo/protocol';

import type { ThreadId } from '../types';
import type { MessageOrderIndex } from './ordering';
import type { RuntimeStorage } from './storage';
import { MAIN_THREAD_ID } from '../api/types';

import { GENERAL_TOPIC_ID } from '../config';
import { getPeerKey } from './identity';
import { SurrogateIndex } from './surrogates';

const TOPIC_ID_SPACE = {
  directMin: 2n, directLimit: 2n ** 30n, hashBase: 2n ** 30n, hashSpan: 2n ** 30n - 1n, storageKey: 'topicIds',
};
const CHATS_STORAGE_KEY = 'topicChats';
const NO_GENERAL_TOPIC = '';

// Native thread ids ↔ the UI's. The UI numbers topics, with a number of its own for the general one, and names any
// other thread by the message it hangs from. Which chats have topics is remembered, because the UI may ask for a
// thread it cached before the chat arrives again.
export class ThreadIndex {
  private readonly topicIds: SurrogateIndex;

  // Chats with topics, with the id of their general topic
  private readonly topicChats: Record<string, string>;

  constructor(private readonly storage: RuntimeStorage, private readonly ordering: MessageOrderIndex) {
    this.topicIds = new SurrogateIndex(TOPIC_ID_SPACE, storage);
    this.topicChats = storage.read<Record<string, string>>(CHATS_STORAGE_KEY) || {};
  }

  learnChat({ ref, topics }: ProtocolChat) {
    const key = getPeerKey(ref);
    const generalId = topics && (topics.generalId ?? NO_GENERAL_TOPIC);
    if (this.topicChats[key] === generalId) return;

    if (generalId === undefined) {
      delete this.topicChats[key];
    } else {
      this.topicChats[key] = generalId;
    }
    this.storage.write(CHATS_STORAGE_KEY, this.topicChats);
  }

  hasTopics(chat: PeerRef) {
    return this.topicChats[getPeerKey(chat)] !== undefined;
  }

  // `undefined` for a thread whose message the runtime has not learned about
  toThreadId(chat: PeerRef, thread: string) {
    const generalId = this.topicChats[getPeerKey(chat)];
    if (generalId === undefined) return this.ordering.toOrdinal(chat, thread);

    return thread === generalId ? GENERAL_TOPIC_ID : Number(this.topicIds.toRaw(thread));
  }

  // `undefined` for the whole chat
  toNative(chat: PeerRef, threadId: ThreadId | undefined) {
    if (threadId === undefined || Number(threadId) === MAIN_THREAD_ID) return undefined;

    const generalId = this.topicChats[getPeerKey(chat)];
    if (generalId === undefined) return this.ordering.toNativeId(chat, Number(threadId));
    if (Number(threadId) === GENERAL_TOPIC_ID) return generalId || undefined;
    return this.topicIds.toNative(BigInt(threadId));
  }
}
