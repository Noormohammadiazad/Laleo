// SPDX-License-Identifier: GPL-3.0-only

// The adapter contract follows semantic versioning. Only a major version breaks adapters.
export const PROTOCOL_VERSION = '1.0.0';

const RE_VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

// Whether an adapter written against `version` works with this contract
export function isCompatibleProtocolVersion(version: string) {
  const ownParts = RE_VERSION.exec(PROTOCOL_VERSION)!;
  const parts = RE_VERSION.exec(version);
  return parts?.[1] === ownParts[1];
}
