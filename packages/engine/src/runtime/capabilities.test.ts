// SPDX-License-Identifier: GPL-3.0-only

import type { AdapterManifest } from '@laleo/protocol';
import { describe, expect, it } from 'vitest';

import { DEFAULT_LIMITS } from '../limits';
import { buildApiAppConfig, buildApiCapabilities } from './capabilities';

const MANIFEST: AdapterManifest = {
  protocol: 'test',
  protocolVersion: '0.4.0',
  ordering: 'sequence',
  capabilities: { auth: { methods: ['phone'] }, messaging: { maxLength: 1000 }, tiers: {} },
  links: { webPrefix: 'https://example.test/' },
  handles: { pattern: '[a-z]+', minLength: 1, maxLength: 9 },
};

describe('limits of a manifest', () => {
  it('reach the UI as the base limit, the highest one and the one of each tier', () => {
    const manifest: AdapterManifest = {
      ...MANIFEST,
      limits: { folders: { base: 3, tiers: { bronze: 5, gold: 30 } }, uploadBytes: 1024 * 1024, pollAnswers: 7 },
    };
    const { limits, pollMaxAnswers } = buildApiAppConfig(manifest);
    expect(limits.dialogFilters).toEqual([3, 30]);
    expect(limits.uploadMaxFileparts).toEqual([2, 2]);
    expect(limits.messageLength).toEqual([1000, 1000]);
    expect(limits.savedGifs).toEqual(DEFAULT_LIMITS.savedGifs);
    expect(pollMaxAnswers).toBe(7);
    expect(buildApiCapabilities(manifest).tierLimits).toEqual({ dialogFilters: { bronze: 5, gold: 30 } });
  });

  it('are the highest defaults for everyone without tiers', () => {
    const { tiers, ...capabilities } = MANIFEST.capabilities;
    const [, highest] = DEFAULT_LIMITS.savedGifs;
    expect(tiers).toBeDefined();
    expect(buildApiAppConfig({ ...MANIFEST, capabilities }).limits.savedGifs).toEqual([highest, highest]);
  });

  it('come with no backend names unless the manifest gives them', () => {
    expect(JSON.stringify(buildApiAppConfig(MANIFEST), (_, value) => (
      typeof value === 'bigint' ? value.toString() : value
    ))).not.toMatch(/telegram|t\.me|fragment/i);
    const links = { webPrefix: 'https://example.test/', trustedHosts: ['Help.Example.test'] };
    expect(buildApiAppConfig({ ...MANIFEST, links }).whitelistedDomains).toEqual(['help.example.test']);
  });
});
