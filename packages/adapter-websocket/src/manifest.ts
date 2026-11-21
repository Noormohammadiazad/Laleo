// SPDX-License-Identifier: GPL-3.0-only

import type { AdapterManifest } from '@laleo/protocol';
import { PROTOCOL_VERSION } from '@laleo/protocol';

import {
  CODE_LENGTH, HANDLE_PATTERN, MAX_GROUP_MEMBERS, MAX_HANDLE_LENGTH, MAX_REACTIONS, MAX_TEXT_LENGTH, MAX_UPLOAD_BYTES,
  MIN_HANDLE_LENGTH, REACTIONS,
} from './limits';

export { CODE_LENGTH };

// What the server can do. The engine hides the screens of everything else.
export function buildManifest(webPrefix: string): AdapterManifest {
  return {
    protocol: 'websocket',
    protocolVersion: PROTOCOL_VERSION,
    // The server numbers the messages of each chat
    ordering: 'sequence',
    capabilities: {
      auth: {
        methods: ['phone'],
        phone: { codeChannels: ['sms'] },
        registration: { fields: ['firstName', 'lastName'] },
      },
      messaging: {
        maxLength: MAX_TEXT_LENGTH,
        edits: {},
        deletion: { scopes: ['everyone'] },
      },
      selfChat: true,
      groups: { maxMembers: MAX_GROUP_MEMBERS },
      presence: true,
      typing: true,
      search: { global: true },
      reactions: { defaultEmoji: REACTIONS[0] },
      contacts: {},
      sessions: { termination: true },
    },
    limits: { uploadBytes: MAX_UPLOAD_BYTES, reactionsPerMessage: MAX_REACTIONS, captionLength: MAX_TEXT_LENGTH },
    links: { webPrefix },
    handles: { pattern: HANDLE_PATTERN, minLength: MIN_HANDLE_LENGTH, maxLength: MAX_HANDLE_LENGTH },
  };
}
