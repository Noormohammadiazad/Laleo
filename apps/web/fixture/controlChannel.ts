// SPDX-License-Identifier: GPL-3.0-only

import { BRAND } from '../../../packages/engine/brand/brand.config.ts';

// Shared by the fixture worker and the end-to-end tests, so both sides agree on the protocol
export const FIXTURE_CONTROL_CHANNEL_NAME = `${BRAND.slug}-fixture-control`;

// The page query parameter that leaves capabilities out of the memory adapter, for tests of disabled surfaces
export const FIXTURE_DISABLE_PARAM = `${BRAND.slug}-disable`;

// The page query parameter that names the memory adapter's message ordering
export const FIXTURE_ORDERING_PARAM = `${BRAND.slug}-ordering`;

export type FixtureControlRequest =
  | { type: 'getReport'; requestId: string }
  | { type: 'runEvent'; requestId: string; name: string };

export type FixtureControlResponse =
  | { type: 'report'; requestId: string; unimplementedMethods: string[]; eventNames: string[] }
  | { type: 'eventDone'; requestId: string; isFound: boolean };
