# laleo

A complete messaging interface that works with any backend: chats, groups and channels, media, stories, calls, folders, search, settings, tiers, gifts and a wallet, in light and dark, on phones and desktops, in left-to-right and right-to-left languages.

You bring an adapter, which connects it to your server or protocol. [`@laleo/adapter-memory`](https://www.npmjs.com/package/@laleo/adapter-memory) is one without a server, for trying things out.

## Start

With [Vite](https://vite.dev), and [`@laleo/vite`](https://www.npmjs.com/package/@laleo/vite) for the page, the service worker and the brand:

```sh
npm install laleo @laleo/adapter-memory
npm install --save-dev vite @laleo/vite
```

```js
// vite.config.js
import laleo from '@laleo/vite';

export default { plugins: [laleo({ brand: { name: 'Harbor', slug: 'harbor' } })] };
```

```html
<!-- index.html -->
<!DOCTYPE html>
<html lang="en">
<body>
  <script type="module" src="./main.js"></script>
</body>
</html>
```

```js
// main.js
import { mount } from 'laleo';

void mount({
  createRuntimeWorker: (name) => new Worker(new URL('./backend.js', import.meta.url), { name, type: 'module' }),
});
```

```js
// backend.js, the worker
import { createMemoryAdapter } from '@laleo/adapter-memory';
import { serveRuntime } from 'laleo/runtime';

serveRuntime(() => createMemoryAdapter());
```

The engine takes over the whole document. To show it inside another page, or twice, put it into an `<iframe>`; [the examples](https://github.com/Noormohammadiazad/Laleo/tree/main/examples) have both.

## Entries

| Import | What it is |
| --- | --- |
| `laleo` | `mount(options)`, for the page |
| `laleo/runtime` | `serveRuntime(createAdapter)`, for the worker that holds the adapter |
| `laleo/service-worker` | Streams media, keeps the app for offline starts and shows push notifications. `@laleo/vite` writes it for you |
| `laleo/styles.css` | The styles `mount` adds by itself; link them in the page to have them earlier |
| `laleo/brand` | The brand the engine was built with, and its type |
| `laleo/asset-manifest.json` | The files of the engine, for a build tool of your own |

`mount` takes `createRuntimeWorker`, and optionally `serviceWorkerUrl` and `createLanguageDetector`. It resolves once the engine has loaded, and rejects in a document that already has one.

## Without a bundler

`dist/` is also a finished static site. Serve it together with the `emoji` folder of [`@laleo/emoji-noto`](https://www.npmjs.com/package/@laleo/emoji-noto) and an `adapter.js`, the worker, next to its `index.html`. `<meta name="laleo-adapter" content="…">` names another worker. In the repository, `npm run build:standalone` makes such a folder.

## Browsers and security

Laleo needs a browser with module workers and a page served over HTTPS or from `localhost`. The page of `@laleo/vite` has a Content Security Policy that allows no code from other sites.

## License

GPL-3.0-only. An app that includes Laleo and is given to others, which covers serving it to their browsers, has to be available under the same license, with its source. `NOTICE.md` has the copyright holders, Telegram Web A among them, and the licenses of what the build contains.
