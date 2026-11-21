// SPDX-License-Identifier: GPL-3.0-only

// The page's side is `index.ts`

import type { DetectionRequest, DetectionResponse } from './types';

interface FastTextExports {
  memory: WebAssembly.Memory;
  ft_input_ptr: () => number;
  ft_input_capacity: () => number;
  ft_detect: (length: number, threshold: number) => number;
  ft_label_ptr: () => number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// Resolves to `undefined` on failure so that requests return no language instead of rejecting
const fastTextPromise = loadFastText().catch((err) => {
  // eslint-disable-next-line no-console
  console.warn('[FASTTEXT] Failed to load', err);
  return undefined;
});

self.addEventListener('message', async ({ data: { id, text, threshold } }: MessageEvent<DetectionRequest>) => {
  const response: DetectionResponse = { id, language: await detectLanguage(text, threshold) };
  self.postMessage(response);
});

async function detectLanguage(text: string, threshold: number) {
  const fastText = await fastTextPromise;
  if (!fastText) return undefined;

  const { exports, input } = fastText;
  // Text past the capacity is ignored. `encodeInto` stops at a whole character.
  const labelLength = exports.ft_detect(encoder.encodeInto(text, input).written, threshold);
  if (!labelLength) return undefined;

  return decoder.decode(new Uint8Array(exports.memory.buffer, exports.ft_label_ptr(), labelLength));
}

async function loadFastText() {
  const url = new URL('./fasttext.wasm', import.meta.url);
  let result: WebAssembly.WebAssemblyInstantiatedSource;
  try {
    result = await WebAssembly.instantiateStreaming(fetch(url), {});
  } catch {
    // Fallback for servers not serving `application/wasm`
    const response = await fetch(url);
    result = await WebAssembly.instantiate(await response.arrayBuffer(), {});
  }

  const exports = result.instance.exports as unknown as FastTextExports;

  return {
    exports,
    // The engine has no allocator, so memory never grows and this view is never detached
    input: new Uint8Array(exports.memory.buffer, exports.ft_input_ptr(), exports.ft_input_capacity()),
  };
}
