# Hosting

Laleo is a folder of static files. It works on any web server and below any path.

## GitHub Pages

Every push to `main` of this repository publishes the production build as the [live demo](https://mammadali.ir/Laleo/), once every check in `.github/workflows/` has passed.

A fork publishes nothing until you turn it on, so its checks pass without Pages:

1. In the settings of your repository, choose "GitHub Actions" as the source under "Pages".
2. Add a variable `LALEO_DEPLOY_PAGES` with the value `true` under "Secrets and variables", "Actions".

If your Pages have a domain of their own, put it into `BASE_URL` of the workflow's build step. The app runs on any address; only the page's canonical link and its previews name one.

## Any other server

`npm run build:standalone` writes a folder to `dist-standalone/`. Put your worker there as `adapter.js`. With a bundler, use [`@laleo/vite`](../packages/vite-plugin/README.md).

## What runs where

- **Page policy.** The page allows scripts, workers and styles only from its own address, and no `eval`. Connections and frames are open to any host, because a backend, a mini app or an embedded player can be on any. If yours are known, name them in `csp.connect` and `csp.frame` of the brand config.
- **Adapter.** It runs in a worker with no access to the page. Everything it sends passes through the runtime, and the interface builds its elements from data. HTML is used only for formulas, which come from a renderer that allows no links or scripts.
- **Mini apps and embeds** run in sandboxed frames, and the app accepts messages only from the frame it opened.
- **Widgets** run in an interpreter inside a worker of its own, with no network access, and the page checks what they draw before it shows it.
- **Service worker.** It keeps the files of the current build and the page itself for offline starts, never answers of the backend. Media has caches of its own, which are cleared at sign-out.

The page carries its policy itself, so it holds on any web server. A worker follows the headers of its own file instead: to limit where the adapter may connect, send a `Content-Security-Policy` with it. An adapter keeps its secrets in `ctx.storage`, which is the browser's storage for your address, so serve nothing you don't trust from the same one.

## Your own privacy policy

If you run an app built with Laleo, publish your own policy and put its address into `links.privacy` of the brand config.
