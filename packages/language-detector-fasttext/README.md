# Language detection with fastText

Detects the language of a message in browsers that have no `LanguageDetector` of their own, so that the app can offer to translate it. The default build leaves it out, because the model's license is not the engine's.

To turn it on, hand the detector to the engine:

```js
import { createLanguageDetector } from '@laleo/language-detector-fasttext';
import { mount } from 'laleo';

void mount({ createRuntimeWorker, createLanguageDetector });
```

It adds a worker and a 600 KB WebAssembly file, both loaded when the app first needs a language.

## Licenses

| Part | License |
|---|---|
| The code in `src/*.ts` | GPL-3.0-only, partly from Telegram Web A |
| fastText, compiled into `src/fasttext.wasm` | [MIT](https://github.com/facebookresearch/fastText/blob/main/LICENSE), © Facebook, Inc. |
| The language identification model, embedded in `src/fasttext.wasm` | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), by the [fastText authors](https://fasttext.cc/docs/en/language-identification.html) |

CC BY-SA 3.0 asks for attribution and for the same license on changes to the model, and it is not compatible with the GPL. An app that ships this pack shows the attribution and keeps the model a separate file, as here. Whether that is enough for your distribution is a question for your own legal review.
