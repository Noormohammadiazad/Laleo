// SPDX-License-Identifier: GPL-3.0-only

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import type { ApiMessage, ApiUpdate } from '../api/types';

import { Outbox } from './outbox';

const CHAT_ID = '201';

describe('Outbox', () => {
  it('settles every send exactly once, whichever confirmation comes first', () => {
    fc.assert(fc.property(fc.array(fc.constantFrom('ack', 'echo', 'fail'), { minLength: 1, maxLength: 6 }), fc.nat(20),
      (confirmations, sendCount) => {
        const updates: ApiUpdate[] = [];
        const outbox = new Outbox((update) => updates.push(update));
        const sends = Array.from({ length: sendCount + 1 }, (_, index) => {
          const localMessage = { id: 10 + (index + 1) / 1e6, chatId: CHAT_ID } as ApiMessage;
          return { localMessage, clientId: outbox.track(localMessage) };
        });

        sends.forEach(({ clientId }, index) => {
          confirmations.forEach((confirmation) => {
            const message = { id: 11 + index, chatId: CHAT_ID } as ApiMessage;
            if (confirmation === 'fail') {
              outbox.fail(clientId, 'NETWORK');
            } else {
              outbox.settle(clientId, message);
            }
          });
        });

        sends.forEach(({ localMessage }) => {
          const settled = updates.filter((update) => (
            (update['@type'] === 'updateMessageSendSucceeded' || update['@type'] === 'updateMessageSendFailed')
            && update.localId === localMessage.id
          ));
          expect(settled).toHaveLength(1);
        });
        expect(new Set(sends.map(({ clientId }) => clientId)).size).toBe(sends.length);
      }));
  });
});
