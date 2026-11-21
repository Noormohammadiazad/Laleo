// SPDX-License-Identifier: GPL-3.0-only

import type { FixtureControlRequest, FixtureControlResponse } from './controlChannel';

import { FIXTURE_CONTROL_CHANNEL_NAME } from './controlChannel';

type ControlTarget = {
  getUnimplementedMethods: () => string[];
  eventNames: string[];
  runEvent: (name: string) => boolean;
};

let channel: BroadcastChannel | undefined;

// Tests and the dev console talk to the fixture world over a same-origin channel: they read which methods the UI
// called without an implementation, and trigger scripted events such as an incoming message or call
export function startControlChannel(target: ControlTarget) {
  if (channel) return;

  channel = new BroadcastChannel(FIXTURE_CONTROL_CHANNEL_NAME);
  channel.addEventListener('message', ({ data }: MessageEvent<FixtureControlRequest>) => {
    switch (data.type) {
      case 'getReport':
        respond({
          type: 'report',
          requestId: data.requestId,
          unimplementedMethods: target.getUnimplementedMethods(),
          eventNames: target.eventNames,
        });
        break;
      case 'runEvent':
        respond({ type: 'eventDone', requestId: data.requestId, isFound: target.runEvent(data.name) });
        break;
    }
  });
}

function respond(response: FixtureControlResponse) {
  channel?.postMessage(response);
}
