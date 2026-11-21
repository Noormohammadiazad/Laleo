// SPDX-License-Identifier: GPL-3.0-only

import type { DetectionRequest, DetectionResponse } from './types';

// Starts the fastText worker and returns a function that names the language of a text as an ISO 639 code, or returns
// `undefined` when the model is less sure than `threshold` (0 to 1)
export function createLanguageDetector() {
  const worker = new Worker(new URL('./fasttext.worker.ts', import.meta.url), { type: 'module' });
  const resolveById = new Map<number, (language?: string) => void>();
  let lastId = 0;

  worker.addEventListener('message', ({ data: { id, language } }: MessageEvent<DetectionResponse>) => {
    resolveById.get(id)?.(language);
    resolveById.delete(id);
  });

  return (text: string, threshold: number) => new Promise<string | undefined>((resolve) => {
    const request: DetectionRequest = { id: ++lastId, text, threshold };
    resolveById.set(request.id, resolve);
    worker.postMessage(request);
  });
}
