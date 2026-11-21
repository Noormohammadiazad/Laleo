// SPDX-License-Identifier: GPL-3.0-only

import type { MediaRef } from '@laleo/protocol';

import type { RuntimeStorage } from './storage';

import { SurrogateIndex } from './surrogates';

const MEDIA_SPACE = 2n ** 52n;
const RE_ENGINE_MEDIA_ID = /^\d+$/;

// Engine media ids are numeric strings, like the document ids custom emoji and rich text parse as integers.
// Numeric refs keep their value; any other ref gets a stable hashed id.
export class MediaRegistry {
  private readonly index: SurrogateIndex;

  constructor(storage: RuntimeStorage) {
    this.index = new SurrogateIndex({
      directLimit: MEDIA_SPACE, hashBase: MEDIA_SPACE, hashSpan: MEDIA_SPACE, storageKey: 'media',
    }, storage);
  }

  toEngineId(ref: MediaRef) {
    return String(this.index.toRaw(ref));
  }

  toRef(engineId: string) {
    return RE_ENGINE_MEDIA_ID.test(engineId) ? this.index.toNative(BigInt(engineId)) : undefined;
  }
}
