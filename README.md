<div align="center">

<a href="https://mammadali.ir/Laleo/"><img src="packages/engine/public/favicon.svg" width="96" height="96" alt="The Laleo logo"></a>

<h1>Laleo</h1>

<p><strong>The messaging interface for any backend.</strong><br>
You write one adapter. Laleo brings everything people see and touch.</p>

<p><a href="https://mammadali.ir/Laleo/"><img src="docs/showcase/open-demo.svg" height="56" alt="Open the live demo"></a></p>

<p><sub>No account needed. It runs inside your browser, and nothing you write leaves it.</sub></p>

<p>
<a href="https://github.com/Noormohammadiazad/Laleo/actions"><img src="https://img.shields.io/github/check-runs/Noormohammadiazad/Laleo/main?style=flat-square&label=checks" alt="Checks"></a>
<a href="docs/PROTOCOL.md"><img src="https://img.shields.io/github/package-json/v/Noormohammadiazad/Laleo?style=flat-square&label=version&color=3390ec" alt="Version"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--only-8774e1?style=flat-square" alt="License: GPL-3.0-only"></a>
<a href="packages/engine/src/assets/localization"><img src="https://img.shields.io/badge/languages-EN%20%C2%B7%20FA%20%C2%B7%20AR-3390ec?style=flat-square" alt="Languages: English, Persian, Arabic"></a>
</p>

<p>
<a href="#how-it-works">How it works</a> ·
<a href="#quick-start">Quick start</a> ·
<a href="#connect-your-backend">Connect your backend</a> ·
<a href="#make-it-yours">Make it yours</a> ·
<a href="docs/PROTOCOL.md">Protocol</a> ·
<a href="examples/README.md">Examples</a>
</p>

</div>

<a href="https://mammadali.ir/Laleo/"><img src="docs/showcase/hero.webp" alt="Laleo on a desktop, with a group chat in light colors, and on a phone, with an Arabic chat in dark colors"></a>

## Why Laleo

- **A whole messenger.** Groups, channels, topics, polls, reactions, stories, voice and video calls, stickers, folders, search, mini apps, gifts, plans and a wallet.
- **Any protocol.** The engine has no protocol of its own. Nostr, Matrix, XMPP, MTProto or your own WebSocket server: each is an adapter.
- **Only what your backend can do.** An adapter lists its features. Whatever it leaves out disappears, together with its buttons and settings.
- **Fast with a long history.** A chat draws only the part around the screen, and budgets for startup and scrolling guard every change.
- **At home in both directions.** English, Persian and Arabic are complete and bundled, and the layout turns around for right-to-left.
- **Private.** No analytics and no telemetry. The app talks to the address it is served from and to your backend.

<p align="center">
<img src="docs/showcase/phone-chats.webp" width="24%" alt="The chat list on a phone">
<img src="docs/showcase/phone-story.webp" width="24%" alt="A story on a phone">
<img src="docs/showcase/phone-wallet.webp" width="24%" alt="The wallet on a phone">
<img src="docs/showcase/phone-arabic.webp" width="24%" alt="An Arabic chat on a phone, in dark colors">
</p>

<p align="center">
<img src="docs/showcase/desktop-persian.webp" alt="The Persian interface on a desktop, in dark colors">
</p>

## How it works

<img src="docs/showcase/architecture.svg" alt="Your backend talks to an adapter that runs in a worker of the page. The runtime next to it turns what the adapter reports into the state of the interface.">

An **adapter** has two parts. Its manifest says what the backend can do: features, message order, limits, links and handle rules. Its ports do the work. Sign-in, account, peers, chats, messages and media are required; calls, stories, the wallet and the rest are optional.

The **runtime** keeps messages in order, also when they arrive late, and gives them ids the interface can use. Your protocol and crypto libraries stay inside the adapter, away from the page.

## Quick start

Run the demo on your machine with Node.js 26:

```sh
npm install
npm run dev
```

Open <http://localhost:1234>. It uses [`@laleo/adapter-memory`](packages/adapter-memory/README.md), a made-up world of about two hundred chats, and starts inside the app. To see how people sign in, log out: a card next to the sign-in screens has the values to use.

To put Laleo into a project of yours, mount it on a page and serve your adapter from a worker:

```js
// The page
import { mount } from 'laleo';

void mount({
  createRuntimeWorker: (name) => (
    new Worker(new URL('./backend.js', import.meta.url), { name, type: 'module' })
  ),
});
```

```js
// backend.js, the worker
import { serveRuntime } from 'laleo/runtime';
import { createMyAdapter } from './myAdapter.js';

serveRuntime(() => createMyAdapter());
```

[`examples/`](examples/README.md) has a complete project, and one that shows the messenger in a frame of another site.

> [!NOTE]
> The packages are built and tested, but not on npm yet. Until then, `npm run build:packages` writes them to `release/`, and `npm run build:standalone` makes a folder for any web server.

## Connect your backend

Start from the adapter that is closest to yours, and check your own with `runConformance` from `@laleo/protocol/testkit`.

| Package | What it is |
| --- | --- |
| [`laleo`](packages/engine/README.md) | The engine: interface, runtime and service worker |
| [`@laleo/protocol`](packages/protocol/README.md) | The contract of an adapter, and its conformance suite |
| [`@laleo/adapter-websocket`](packages/adapter-websocket/README.md) | A backend over a WebSocket, with a small Node server |
| [`@laleo/adapter-memory`](packages/adapter-memory/README.md) | Every port, without a server, for demos and tests |
| [`@laleo/vite`](packages/vite-plugin/README.md) | The Vite plugin: page, brand, asset packs, service worker |
| [`@laleo/emoji-noto`](packages/emoji-noto/README.md) | The emoji |
| [`@laleo/language-detector-fasttext`](packages/language-detector-fasttext/README.md) | Language detection for browsers without their own |

[docs/PROTOCOL.md](docs/PROTOCOL.md) explains the contract and names the few screens that still wait for a port. [docs/PROTOCOL_REFERENCE.md](docs/PROTOCOL_REFERENCE.md) lists every type. Since 1.0, only a new major version breaks an adapter.

## Make it yours

- **Name, colors, links and icons** come from one file, [`brand.config.ts`](packages/engine/brand/brand.config.ts), and one logo.
- **Emoji, sounds, animations and illustrations** are packs you can replace. [docs/ASSETS.md](docs/ASSETS.md) shows how.
- **Languages** are plain text files in [`localization/`](packages/engine/src/assets/localization).
- **Mini apps** talk to the app through the bridge in [docs/MINI_APPS.md](docs/MINI_APPS.md).
- **Desktop:** [apps/desktop](apps/desktop/README.md) is an optional Tauri shell.
- **Hosting:** [docs/HOSTING.md](docs/HOSTING.md) covers GitHub Pages, the page policy and what runs where.

## Develop

`npm run dev:fixture` starts the app with a fixed world for development, and `npm run verify` runs every static check and the unit tests. [AGENTS.md](AGENTS.md) has the coding rules, [DESIGN.md](DESIGN.md) the design variables, and [BLUEPRINT.md](BLUEPRINT.md) the plan and its decisions.

<details>
<summary>All commands</summary>

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with the live demo |
| `npm run dev:fixture` | Dev server with the memory adapter's fixed world |
| `npm run server` | The Node server of the WebSocket adapter |
| `npm run build:production` | Production build in `dist/` |
| `npm run build:packages` | The npm packages, in `release/` |
| `npm run build:standalone` | A folder for any static web server, in `dist-standalone/` |
| `npm run verify` | Types, lint, module boundaries, capability coverage, language packs, brand and license checks, unit tests |
| `npm run test:e2e` | The app in four layouts |
| `npm run test:goldens` | The same, compared with golden screenshots in a container; needs Docker |
| `npm run test:perf` | Startup and scrolling, within the budgets of `baselines/perf.json` |
| `npm run test:site` | The production build below a path, visited like the live demo |
| `npm run test:package` | The packed packages in a new project, in a browser and over a network |
| `npm run assets:showcase` | The pictures on this page, drawn from the production build |
| `npm run sync:upstream` | How far the code is from Web A, and what a newer version of it would change |

</details>

## Built on Telegram Web A

Laleo is made from [Telegram Web A](https://github.com/Ajaxy/telegram-tt) by Alexander Zinchuk and its contributors: its protocol is taken out, its interface is kept. Some details of the styles come from [Telegram Web K](https://github.com/morethanwords/tweb) by Eduard Kuzmenko and its contributors. Laleo keeps following Web A, and [UPSTREAM.md](UPSTREAM.md) describes how. Defects found on the way are written up in [UPSTREAM_CONTRIBUTIONS.md](UPSTREAM_CONTRIBUTIONS.md).

Laleo is not affiliated with Telegram and does not connect to it.

## Privacy

Laleo has no servers, no analytics and no telemetry. The app keeps its state, media cache and settings in your browser and talks to the backend its adapter connects to; what that backend stores is up to whoever runs it. Everything the app itself needs, including languages, fonts and emoji, comes from the address it is served from.

Other sites are contacted only when you use them: when you open a link or a map, or play a video or a mini app that another site hosts.

[docs/HOSTING.md](docs/HOSTING.md#what-runs-where) describes the page policy and how adapters, mini apps and widgets are kept apart.

## License

Laleo is free software under the [GNU General Public License, version 3](LICENSE) only (`GPL-3.0-only`). An app that includes it and is given to others, which covers serving it to their browsers, has to be available under the same license, with its source.

[NOTICE.md](NOTICE.md) has the copyright holders, every change to upstream code and the third-party components, and [docs/ASSETS.md](docs/ASSETS.md) the origin of every asset.
