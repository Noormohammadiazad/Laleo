import { DEBUG } from '../config';
import { type DetectLanguage, getEngineHost } from '../api/engine/host';
import { IS_TRANSLATION_DETECTOR_SUPPORTED, IS_TRANSLATION_SUPPORTED } from './browser/windowEnvironment';

import Deferred from './Deferred';

const DETECTOR_INIT_DELAY = 4000;

const DEFAULT_THRESHOLD = 0.2;

const UNDEFINED_LANGUAGE = 'und';

let detectWithPack: DetectLanguage | undefined;
let languageDetector: LanguageDetector | undefined;
const initializationDeferred = new Deferred();

if (IS_TRANSLATION_SUPPORTED) {
  setTimeout(initLanguageDetection, DETECTOR_INIT_DELAY);
}

async function initLanguageDetection() {
  if (isInitialized()) return;
  if (IS_TRANSLATION_DETECTOR_SUPPORTED) {
    try {
      languageDetector = await LanguageDetector.create();
      initializationDeferred.resolve();
      return;
    } catch (error) {
      // eslint-disable-next-line no-console
      if (DEBUG) console.error('Failed to initialize language detector: ', error);
    }
  }

  detectWithPack = getEngineHost().createLanguageDetector?.();
  initializationDeferred.resolve();
}

function isInitialized() {
  return Boolean(languageDetector || detectWithPack);
}

// Resolves to `undefined` when the language is not recognized, and rejects when detection fails
export async function detectLanguage(text: string, threshold = DEFAULT_THRESHOLD): Promise<string | undefined> {
  if (!isInitialized()) await initializationDeferred.promise;

  if (languageDetector) {
    const results = await languageDetector.detect(text);
    const first = results[0];
    if (
      !first
      || first.detectedLanguage === UNDEFINED_LANGUAGE
      || !first.confidence
      || first.confidence < threshold
    ) return undefined;

    return first.detectedLanguage;
  }

  return detectWithPack?.(text, threshold);
}
