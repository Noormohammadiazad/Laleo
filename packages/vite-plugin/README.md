# @laleo/vite

The [Vite](https://vite.dev) plugin for apps built with [`laleo`](https://www.npmjs.com/package/laleo). It serves the engine next to your app at `laleo/`, completes your page with its styles, icons and Content Security Policy, and writes the service worker and the web app manifests.

```sh
npm install laleo
npm install --save-dev vite @laleo/vite
```

```js
// vite.config.js
import laleo from '@laleo/vite';

export default {
  plugins: [laleo({
    brand: {
      name: 'Harbor',
      slug: 'harbor',
      storagePrefix: 'harbor',
      colors: { primary: ['#0F766E', '#2DD4BF'] },
    },
    assetPacks: ['./artwork'],
  })],
};
```

| Option | What it does |
| --- | --- |
| `brand` | Name, colors, links, storage names and Content Security Policy sources, over the engine's own. Objects merge; lists are replaced. `BrandConfig` of `laleo/brand` has every field |
| `assetPacks` | Folders that replace files of the engine. `assets/` holds files under their names in the engine's source, such as `assets/tgs/settings/Folders.tgs`, and `public/` the ones the page loads by name, such as `public/notification.mp3`. The last folder wins |
| `page` | The page of a project with several that the engine takes over, `index.html` by default |
| `contentSecurityPolicy` | `false` leaves the policy to the headers of your server |

The default policy lets the page connect to any `https:` and `wss:` address, because the plugin does not know your backend. Name it to allow nothing else, and to reach a local server without TLS:

```js
laleo({ brand: { csp: { connect: ['https://api.example.chat', 'wss://api.example.chat'] } } })
```

Change `storagePrefix` once, before you have users: it names the databases in their browsers.

License: GPL-3.0-only.
