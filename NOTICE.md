# Notice

Laleo is a derivative of free software. This file records where its code comes from, who holds copyright in it, what Laleo has changed, and the license Laleo is distributed under. The repository keeps a single rolling commit, so the modification log below is the authoritative record of changes. Defects found in upstream's own code are written up for contribution back in [UPSTREAM_CONTRIBUTIONS.md](UPSTREAM_CONTRIBUTIONS.md).

## License

Laleo is distributed under the GNU General Public License, version 3 only (SPDX: `GPL-3.0-only`). [LICENSE](LICENSE) holds the license text, unmodified as the license requires.

```
Laleo
Copyright (C) 2026 Laleo contributors
Copyright (C) Alexander Zinchuk and the Telegram Web A contributors

This program is free software: you can redistribute it and/or modify it under
the terms of the GNU General Public License as published by the Free Software
Foundation, version 3.

This program is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
PARTICULAR PURPOSE. See the GNU General Public License for more details.

You should have received a copy of the GNU General Public License along with
this program. If not, see <https://www.gnu.org/licenses/>.
```

## Upstream works

### Telegram Web A

- Source: <https://github.com/Ajaxy/telegram-tt>
- Imported at `4566a14adb6287867f21ed6c51449292581c8653` (version 13.0.2, committed 2026-11-20)
- Synced to `5ccf8da8192c3013ef64609d4624dc94b33a3c6a` (version 13.0.9, committed 2026-12-28)
- Copyright: Alexander Zinchuk and the Telegram Web A contributors
- License as received: GNU GPL version 3 or, at your option, any later version (`GPL-3.0-or-later`). Laleo exercises that option and distributes under version 3 only, which keeps it compatible with the Telegram Web K material described below.

Everything in this repository is upstream's work unless the modification log says otherwise.

### Telegram Web K

- Source: <https://github.com/morethanwords/tweb>
- Reference commit: `1ae8c3d000d58329e23e92a64edfe5a7ca48c83e` (committed 2026-12-28)
- Copyright: Eduard Kuzmenko and the Telegram Web K contributors
- License: `GPL-3.0-only`
- Status: values and short rules of its stylesheets are ported in `packages/engine/src/styles/webk/`. Each file there carries an SPDX header and names the source files.

## Modification log (GPLv3 section 5(a))

| Date | Change |
| --- | --- |
| 2026-11-21 | Imported Telegram Web A at `4566a14` without its committed build output (`dist/`) |
| 2026-11-21 | Phase 1 foundation: declared `GPL-3.0-only`; added this notice, `UPSTREAM.md` and `BLUEPRINT.md`; replaced the upstream release workflow with a single verify-and-deploy workflow; added verification, workflow-rotation and bundle-size scripts, a unit-test setup file and a bundle-size baseline; added the brand module and the `packages/` workspace scaffolding; excluded `upstream/` reference clones from tooling; removed the script that commits and pushes builds. No application source under `src/` changed |
| 2026-11-21 | Phase 2 fixture world and golden baseline: added `src/api/fixture` (a deterministic in-memory backend behind the existing API worker seam, with original Persian, Arabic and English content and generated media), `plugins/fixtureApi.ts` (fixture-only dispatcher swap and page clock), the Playwright suite in `tests/e2e` with macOS goldens and a perf baseline, and fixture build scripts. Existing UI and store code under `src/` is unchanged |
| 2026-11-22 | Phase 3 engine runtime: added the adapter contract (`packages/protocol`) with its conformance kit and the memory adapter (`packages/adapter-memory`, the Phase 2 fixture world as protocol data); added the runtime worker (`src/runtime`) and the main-thread engine facade with the explicit `EngineMethods` contract (`src/api/engine`, connector moved from `src/api/gramjs/worker`); UI and store modules import the engine facade instead of `src/api/gramjs`; moved `buildLocalMessage` and related builders into the runtime, `getEmojiOnlyCountForMessage` into `src/util/emoji`, `ApiNotification` into `src/global/types` and the payment states into `src/types`; fixed the folder-manager hooks so a result published before they subscribe is not missed; removed `src/api/fixture`; added dependency-boundary and capability-coverage checks, property tests and new goldens; GramJS remains in the tree but no build reaches it |
| 2026-11-23 | Phase 4 protocol excision (4a): removed `src/lib/gramjs`, `src/api/gramjs`, the TL tooling, the MTProto crypto dependencies, the `lib/ton` modules only they used, the data-center session format (sessions now store the adapter's token), the web-login handoff, websync, the read-metrics and music-listen reports, the MTProto transport settings, the API-credential requirement and Telegram hosts in the CSP; removed `accessHash` everywhere and `isMin` from users and chats |
| 2026-11-23 | Phase 4 identity and access (W1): added the UI capability state (`updateCapabilities`, `global.capabilities`, `selectCapability`) and gated the Saved Messages and Active Sessions entry points; passkey sign-in as an adapter offer; the QR screen renders the adapter's payload; duplicate-account detection in the runtime; removed test-server switching; special peers pinned from the manifest; shareable links and in-app link hosts from the manifest (`src/util/links.ts`) instead of `t.me` |
| 2026-11-23 | Phase 4 social gating (W2): the new-chat menu, the Contacts menu entry and the sticker and GIF tabs follow the `groups`, `channels`, `contacts`, `stickers` and `gifs` capabilities; full chat info reports enabled reactions, which makes the reaction picker reachable in groups |
| 2026-11-23 | Phase 4 real-time (W3): one-to-one call signaling through the adapter (`CallsPort.accept`/`signal`, `call.signal` updates) and ICE servers instead of relay connections; removed the Diffie-Hellman exchange, key fingerprints and emoji table, encoded signaling, SCTP switching and the protocol-layer check; call entry points follow the `calls` capability; named the call window's buttons |
| 2026-11-23 | Phase 4 monetization (W4, first pass): the credits settings row follows the `credits` capability; card checkout tokenizes through the engine instead of calling Stripe or SmartGlocal from the page; removed TON Connect (links, screens, request messages, widget wallet calls, URL-auth wallet login, state, methods, store and CSP schemes), Fragment marketplace links and the dead `lib/ton` modules; moved the BIP-39 word list and phrase generation to `src/util/mnemonic` |
| 2026-12-28 | Phase 4 money (W4, second pass): replaced the TON wallet model with assets of any precision and three payment rails behind `WalletPort`, `PaymentsPort`, `TiersPort`, `CreditsPort` and `GiftsPort`; generalized the wallet's screens, among them collectibles, backup, key rotation, saved wallets, recovery phrases, the profile card and balance, behind optional capabilities; replaced `TonAddressLink` with `PaymentTargetLink`; added the checkout screens; removed the rest of `lib/ton` and the wallet's on-device phrase vault |
| 2026-12-28 | Phase 4 handles: handles are plain or domain-based with verification state and rules from the manifest; collectible handle and number screens read the adapter and link to its market |
| 2026-12-28 | Phase 4 server config (W5): app config, limits, tiers and trusted hosts come from the manifest; language packs are bundled assets; the global cache starts at version 1 and upstream's migrations are removed; removed unused language keys, icons and engine methods |
| 2026-12-28 | Phase 4 ordering and search (W5): message ordinals from an order index with atomic renumbering for `timestamp` and `timeline` backends; the message list follows renumbered messages and no longer shifts when a message arrives while a short chat is scrolled up; in-chat search and the profile's media tabs behind the `search` capability |
| 2026-12-28 | Wallet connections: restored the connected-apps list, the connection and request screens and the request messages behind the optional `wallet.connections` part, for any connection protocol; added spending allowances and connection links made by the wallet |
| 2026-12-28 | Phase 5 brand: the product's name, colors, links, storage names, link scheme and Content Security Policy come from `brand/brand.config.ts`; brand names in identifiers, language keys and texts replaced with neutral ones; the desktop shell moved from `tauri/` to the `apps/desktop` template without its updater, signing and installer art; removed Telegram's download page, the switch between its web versions and its release notes |
| 2026-12-28 | Phase 5 assets: replaced Apple's emoji with Noto Color Emoji, and the logos, mascot and other animations, previews, illustrations, wallpaper, 3D gem, sounds and card logos with Laleo's own under the same file names; added asset packs (`brand/assets.config.ts`, `plugins/assetPacks.ts`) |
| 2026-12-28 | Phase 5 languages: added complete Persian and Arabic packs with their digits, calendars and fonts, and layout rules for right-to-left dialogs and settings (`src/styles/rtl.scss`); the calendar and numeric fields work with Persian and Arabic digits; language detection with fastText moved to an optional package |
| 2026-12-28 | Phase 5 fixes: a component that renders nothing at first keeps its place among its neighbors (`src/lib/teact/teact-dom.ts`); the wallet's app screen no longer closes right after it opens; keys wrap earlier in the list of keyboard shortcuts |
| 2026-12-28 | Phase 5 checks: `check:brand`, `check:legal` and `check:lang`; builds carry the license texts of everything they contain |
| 2026-12-28 | Added the upstream sync tooling (`dev/syncUpstream.ts`) with the path and concept maps in `UPSTREAM.md`; application code is unaffected |
| 2026-12-28 | Phase 6 move: Web A's `src/` and `public/` are now `packages/engine/src/` and `packages/engine/public/`, with the same layout inside, and its page is `apps/web/index.html`; import paths of the build tools follow |
| 2026-12-28 | Phase 6 ports: editing, deletion, pins, drafts, scheduled messages, polls, to-do lists, topics, comments, managing groups and channels, profile, privacy, notifications, bots, mini apps, widgets, group calls, articles, statistics, business, translation, summaries, transcription and writing help reach the backend through ports of `@laleo/protocol`; their entry points follow capabilities. Telegram-only branches of these flows are gone, and surfaces without a port stay hidden |
| 2026-12-28 | Phase 6 packaging: the engine gets its workers and the address of its files from the page that embeds it (`packages/engine/src/api/engine/host.ts`); the service worker reads a list of files written by the build; sounds, emoji and snapshots are addressed through `getPublicUrl` |
| 2026-12-28 | Phase 6 fixes: saving an edit keeps the last typed characters (`useEditing.ts`), topic names load in a forum shown as messages (`TopicSeparator.tsx`), a message list that a sync replaced keeps loading (`useScrollHooks.ts`), a late message no longer counts as the last one (`apiUpdaters/messages.ts`), code highlighting finds its languages from the engine's new place (`highlightCode.ts`), and the transcribe button and the send button of the attachment dialog have names (`TrackRow.tsx`, `AttachmentModal.tsx`) |
| 2026-12-29 | Phase 7 styles: details of Telegram Web K's message bubbles, service messages, links and press effects layered over Web A's styles (`packages/engine/src/styles/webk/`); single-line service messages have the class `service-pill` (`ActionMessage.tsx`) |
| 2026-12-29 | Phase 7 fixes: signing out waits for the end of the state reset before it connects again (`initial.ts`), the service worker keeps the scripts and styles the page loads by a fixed name (`service.worker.ts`), and the first unread message opens below the floating header (`MessageList.tsx`) |
| 2026-12-29 | Phase 8 sync: ported Web A `4566a14..5ccf8da` (versions 13.0.3 to 13.0.9) by the playbook in `UPSTREAM.md`, with its brand names, protocol code and artwork replaced as before; its trading of gifts through a TON sale contract, call signaling and read metrics were left out |
| 2026-12-29 | Phase 8 ports: staking, posting and keeping stories, weather on stories, the feed, close friends, chat styles and the controls that had no answer before (message dates and timers, sending as another peer, protected chats, titles of members, public posts, profile parts, folder tags, notes, web sessions, account deletion, stealth mode, wallpapers and others) answer through adapter ports; what a paid plan locks follows the features the backend lists (`selectHasTierFeature`); the screens of Web A that no port answers yet are hidden behind reserved capabilities |
| 2026-12-29 | Phase 8 fixes: the first chat list no longer waits for a throttle (`folderManager.ts`), the Links tab finds links behind text (`messageMedia.ts`, `messages.ts`), a list that scrolls itself while it opens no longer counts as scrolled and a short chat keeps its place when many messages arrive at once (`MessageList.tsx`), the first load leaves out the drawing code of the media editor (`videoProcessingQueue.ts`), signing in after a log-out starts on the chat list (`src/util/init.ts`, `actions/api/initial.ts`), the account menu shows a picture that arrives late (`useMultiaccountInfo.ts`), a password that is filled in at once counts (`PasswordForm.tsx`), a chat is offered for translation by its own setting (`Message.tsx`), and the call window fills the screen of a phone with all of its buttons (`PhoneCall.module.scss`) |
| 2026-12-29 | Phase 8 accessibility: dialogs, icon buttons, pictures and form fields have names for screen readers; dialogs keep Tab inside and give the focus back (`trapFocus.ts`, both `Modal.tsx`); with a chat open, Tab, Enter and Space work outside the message field (`MessageInput.tsx`); buttons, rows, tabs, folders and menus answer the keyboard and assistive technology (`Button.tsx`, `ListItem.tsx`, `Menu.tsx`, `TabList.tsx`, `useFastClick.ts` and others); hidden controls take no focus (`ScrollDownButton.tsx`, `MiddleSearch.tsx`); and the focus is visible while someone moves with Tab (`packages/engine/src/styles/focus.scss`) |
| 2026-12-29 | Phase 8 hardening: the address of links in widgets comes from the brand (`packages/engine/src/lib/widget-sandbox/`), and an update of the service worker keeps the page it starts offline with (`service.worker.ts`, `assetCache.ts`) |

## Trademarks

"Telegram" and the Telegram logo are trademarks of their owner. Laleo is not affiliated with or endorsed by Telegram. The name appears only to attribute the upstream works, in links to the code a part is ported from, and in the vendored widget sandbox, whose interface existing widgets are written against. The interface, the build and the package metadata do not use it; `npm run check:brand` enforces this and lists every exception with its reason.

The Apple, Android, Windows, Ubuntu, Linux and browser marks in `packages/engine/src/assets/font-icons/device/` and the Bitcoin mark belong to their owners. They only tell a person which device a session runs on or which asset an amount is in, and they imply no endorsement.

## Third-party components

`npm run check:legal` compares this table with `package.json` and checks the license of every locked package. [`docs/ASSETS.md`](docs/ASSETS.md) has the origin and license of every picture, animation, sound and font. A build carries the full license texts next to `index.html`: `third-party-licenses.md` for the app, `worker-licenses.md` for its workers, `widget-sandbox-notices.txt` for the widget sandbox and `asset-licenses.txt` for fonts and emoji.

### Packages in the app

| Package | License | Notes |
| --- | --- | --- |
| `@tauri-apps/*` | MIT OR Apache-2.0 | Used only inside the desktop template |
| `@tiptap/*` | MIT | |
| `colorjs.io` | MIT | |
| `css-tree`, `parse5` | MIT | Widget sandbox |
| `linkedom` | ISC | Widget sandbox |
| `fflate` | MIT | |
| `idb-keyval` | Apache-2.0 | |
| `lovely-chart` | MIT | |
| `lowlight`, with `highlight.js` | MIT, BSD-3-Clause | |
| `marked` | MIT | |
| `mediabunny` | MPL-2.0 | Used unmodified; its source is on [npm](https://www.npmjs.com/package/mediabunny) |
| `music-metadata` | MIT | |
| `opus-recorder` | MIT | Contains Opus and Speex, both BSD-3-Clause |
| `qr-code-styling` | MIT | |
| `temml` | MIT | |
| `@fontsource-variable/noto-sans-arabic`, `@fontsource-variable/vazirmatn` | OFL-1.1 | Font files |
| `@iconify-json/noto`, `emoji-datasource-google` | Apache-2.0, MIT | Noto Color Emoji images and emoji metadata, through `packages/emoji-noto` |

### Code and binaries in this tree

| Component | Where | License |
| --- | --- | --- |
| [widget-sandbox](packages/engine/src/lib/widget-sandbox/NOTICE.md) | `packages/engine/src/lib/widget-sandbox` | MIT |
| [Nova](https://github.com/trynova/nova), the JavaScript engine of the widget sandbox, and the crates in it | `packages/engine/src/lib/widget-sandbox/nova`; the source of the build and every license text are listed there | MPL-2.0, MIT, Apache-2.0 and others |
| [tlottie](https://github.com/dkaraush/tlottie) | `packages/engine/src/lib/tlottie` | MIT |
| [tinyasr](https://github.com/dkaraush/tinyasr) and [tinylid](https://github.com/dkaraush/tinylid), see their [README](packages/engine/src/lib/speech/README.md) | `packages/engine/src/lib/speech` | GPL-3.0-or-later |
| [Superfast Blur](http://www.quasimondo.com/BoxBlurForCanvas), © 2011 Mario Klingemann | `packages/engine/src/lib/fastBlur.js` | MIT |
| [twemoji-parser](https://github.com/jdecked/twemoji-parser), © Twitter Inc. and other contributors | `packages/engine/src/lib/twemojiRegex.js` | MIT |
| [lethargy](https://github.com/d4nyll/lethargy), © Daniel Li | `packages/engine/src/util/lethargy.ts` | MIT |
| [fastText](https://github.com/facebookresearch/fastText) and its language identification model | `packages/language-detector-fasttext`, not in the default build | MIT, CC-BY-SA-3.0 |
