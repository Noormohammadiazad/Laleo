// SPDX-License-Identifier: GPL-3.0-only

import type { Capabilities, UserRef } from '@laleo/protocol';

import type { PeerIdentityIndex } from '../identity';
import type { MediaRegistry } from '../mediaRegistry';
import type { MessageOrderIndex } from '../ordering';
import type { ThreadIndex } from '../threads';

// The runtime services that turn protocol ids into engine ids while converting entities
export type NormalizeContext = {
  // Data of a capability the adapter does not declare never reaches the UI
  capabilities: Capabilities;
  identity: PeerIdentityIndex;
  ordering: MessageOrderIndex;
  // Scheduled messages have ids of their own
  scheduledOrdering: MessageOrderIndex;
  threads: ThreadIndex;
  media: MediaRegistry;
  selfRef?: UserRef;
  supportRef?: UserRef;
};
