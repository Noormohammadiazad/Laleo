# Upstream

Laleo started as a single import of Telegram Web A, keeps following it, and uses Telegram Web K as a visual reference. [NOTICE.md](NOTICE.md) has the copyright, license and modification log; [BLUEPRINT.md](BLUEPRINT.md) has the plan.

## Pins

| Project | Repository | Commit | Committed | Role |
| --- | --- | --- | --- | --- |
| Telegram Web A | `Ajaxy/telegram-tt` | `5ccf8da8192c3013ef64609d4624dc94b33a3c6a` | 2026-12-28 | Foundation |
| Telegram Web K | `morethanwords/tweb` | `1ae8c3d000d58329e23e92a64edfe5a7ca48c83e` | 2026-12-28 | CSS craft reference; its details are in `packages/engine/src/styles/webk/` |

## Reference clones

Read-only clones live in `upstream/` at the repository root. Git ignores that folder, and so do ESLint, Stylelint and the dev server's file watcher. To recreate them at the pinned commits:

```sh
git init -q upstream/telegram-tt
git -C upstream/telegram-tt fetch -q --depth 1 https://github.com/Ajaxy/telegram-tt.git 5ccf8da8192c3013ef64609d4624dc94b33a3c6a
git -C upstream/telegram-tt checkout -q FETCH_HEAD
```

```sh
git init -q upstream/tweb
git -C upstream/tweb fetch -q --depth 1 https://github.com/morethanwords/tweb.git 1ae8c3d000d58329e23e92a64edfe5a7ca48c83e
git -C upstream/tweb checkout -q FETCH_HEAD
```

## Staying in sync

Laleo is a long-lived derivative that keeps taking Web A's features, performance work and fixes. The repository holds a single rolling commit, so there is no shared history to merge from. A sync compares Web A at the pin with Web A at a newer commit and ports the difference. Two rules keep that difference easy to apply:

- **Low drift.** Upstream files change only at narrow seams (see "Low drift from upstream" in [AGENTS.md](AGENTS.md)). `npm run sync:upstream` reports how many files still match the pin; `-- --list` names the changed ones.
- **Same paths.** A file keeps its upstream path. When a file has to move or go, the path map below gets a row in the same change; the report fails on an upstream file that is missing without one. The engine lives in `packages/engine/` with upstream's layout inside, so the last rows of the map send `src/**` to `packages/engine/src/**` and `public/**` to `packages/engine/public/**`. Laleo's own entries, packages and apps lie outside those two folders.

### Path map

`npm run sync:upstream` reads this table. The first matching row wins, and a path without a row has the same path here. Symbolic links are left out.

| Upstream path | Status | Laleo path | Notes |
| --- | --- | --- | --- |
| `src/styles/icons.css` | Generated | — | `npm run icons:build` |
| `src/styles/icons.scss` | Generated | — | `npm run icons:build` |
| `src/styles/icons.woff2` | Generated | — | `npm run icons:build` |
| `src/styles/icons/preview.html` | Generated | — | `npm run icons:build` |
| `src/types/icons/font.ts` | Generated | — | `npm run icons:build` |
| `src/types/language.d.ts` | Generated | — | `npm run lang:ts` |
| `package-lock.json` | Generated | — | `npm install`, after `package.json` is merged |
| `tauri/Cargo.lock` | Generated | — | `cargo update --workspace` in `apps/desktop`, after `Cargo.toml` is merged |
| `src/lib/gramjs/**` | Excised | — | MTProto client; an adapter brings its own |
| `src/api/gramjs/worker/connector.ts` | Moved | `packages/engine/src/api/engine/connector.ts` | Main-thread side of the worker RPC |
| `src/api/gramjs/worker/worker.ts` | Moved | `packages/engine/src/runtime/serve.ts` | Worker side of the RPC; a host adds its adapter, as `apps/web/worker.ts` does |
| `src/api/gramjs/**` | Excised | — | Protocol methods; look here for behavior to mirror in `packages/engine/src/runtime/` |
| `src/lib/ton/bip39Wordlist.ts` | Moved | `packages/engine/src/util/mnemonic/bip39Wordlist.ts` | Recovery phrase words |
| `src/lib/ton/**` | Excised | — | TON addresses, cells, signing and TON Connect; adapter code |
| `src/util/tonAddress.ts` | Moved | `packages/engine/src/util/walletTarget.ts` | Payment targets are parsed by the adapter |
| `src/util/tonConnectLink.ts` | Excised | — | TON Connect |
| `src/util/widgetWalletCalls.ts` | Excised | — | TON Connect calls from widgets |
| `src/global/actions/api/tonConnect.ts` | Moved | `packages/engine/src/global/actions/api/walletConnections.ts` | Connected apps of any protocol |
| `src/components/middle/message/actions/WalletTonConnectRequest.module.scss` | Moved | `packages/engine/src/components/middle/message/actions/WalletAppRequest.module.scss` | Requests of any connection protocol |
| `src/components/middle/message/actions/WalletTonConnectRequest.tsx` | Moved | `packages/engine/src/components/middle/message/actions/WalletAppRequest.tsx` | Requests of any connection protocol |
| `src/components/modals/wallet/WalletTonConnectLoginScreen.module.scss` | Excised | — | TON Connect |
| `src/components/modals/wallet/WalletTonConnectLoginScreen.tsx` | Excised | — | TON Connect |
| `src/components/modals/wallet/WalletTonConnectScreen.module.scss` | Moved | `packages/engine/src/components/modals/wallet/WalletConnectionScreen.module.scss` | Proposals and requests of any connection protocol |
| `src/components/modals/wallet/WalletTonConnectScreen.tsx` | Moved | `packages/engine/src/components/modals/wallet/WalletConnectionScreen.tsx` | Proposals and requests of any connection protocol |
| `src/components/modals/wallet/ExpandableTonAmount.module.scss` | Moved | `packages/engine/src/components/modals/wallet/ExpandableAssetAmount.module.scss` | Any asset and precision |
| `src/components/modals/wallet/ExpandableTonAmount.tsx` | Moved | `packages/engine/src/components/modals/wallet/ExpandableAssetAmount.tsx` | Any asset and precision |
| `src/components/modals/wallet/helpers/loadCurrentUserAddress.ts` | Moved | `packages/engine/src/components/modals/wallet/helpers/loadUserRequest.ts` | Address or invoice |
| `src/components/common/TonAddressLink.module.scss` | Moved | `packages/engine/src/components/common/PaymentTargetLink.module.scss` | Any URI scheme or name the adapter declares |
| `src/components/common/TonAddressLink.tsx` | Moved | `packages/engine/src/components/common/PaymentTargetLink.tsx` | Any URI scheme or name the adapter declares |
| `src/global/helpers/getEmojiOnlyCountForMessage.ts` | Moved | `packages/engine/src/util/emoji/getEmojiOnlyCountForMessage.ts` | Shared with the runtime |
| `src/components/middle/message/hooks/useMessageReadMetrics.ts` | Excised | — | Telegram analytics |
| `src/hooks/useMusicListenReporting.ts` | Excised | — | Telegram analytics |
| `src/components/middle/message/actions/StarGiftOnchainOffer.tsx` | Excised | — | Trading of gifts through a TON sale contract; see the log of Phase 8 in `BLUEPRINT.md` |
| `src/components/modals/gift/info/GiftPurchaseComposer*` | Excised | — | Trading of gifts through a TON sale contract; see the log of Phase 8 in `BLUEPRINT.md` |
| `src/components/modals/gift/offer/GiftOnchainOffer*` | Excised | — | Trading of gifts through a TON sale contract; see the log of Phase 8 in `BLUEPRINT.md` |
| `src/components/modals/gift/wallet/**` | Excised | — | Trading of gifts through a TON sale contract; see the log of Phase 8 in `BLUEPRINT.md` |
| `src/components/modals/wallet/WalletGiftMenuItems.tsx` | Excised | — | Trading of gifts through a TON sale contract; see the log of Phase 8 in `BLUEPRINT.md` |
| `src/components/modals/wallet/helpers/onchainGiftActions.ts` | Excised | — | Trading of gifts through a TON sale contract; see the log of Phase 8 in `BLUEPRINT.md` |
| `src/util/walletTransferCost.ts` | Excised | — | Trading of gifts through a TON sale contract; see the log of Phase 8 in `BLUEPRINT.md` |
| `src/lib/calls/signaling/**` | Excised | — | Telegram's encrypted signaling between two callers; `CallsPort.signal` carries the messages |
| `src/util/encoding/crc32c.ts` | Excised | — | Used only by that signaling |
| `src/util/payments/stripe.ts` | Excised | — | Card tokenization belongs to the adapter |
| `src/util/phoneCallEmojiConstants.ts` | Excised | — | Telegram call handshake |
| `src/util/dcBandwithManager.ts` | Excised | — | Telegram data centers |
| `src/util/webLogin.ts` | Excised | — | Telegram web login |
| `src/util/webLoginHandoff.ts` | Excised | — | Telegram web login |
| `src/util/websync.ts` | Excised | — | Telegram web login |
| `src/util/permanentWebVersion.ts` | Excised | — | Switching between Telegram's web versions |
| `public/get/**` | Excised | — | Telegram's download page |
| `public/redirect.js` | Excised | — | Redirects between Telegram's hosts |
| `public/statoscope-report.html` | Excised | — | An empty upstream file |
| `CHANGELOG.md` | Excised | — | Upstream's release notes; `NOTICE.md` is the change history here |
| `dev/telegraphChangelog.js` | Excised | — | Publishes upstream's release notes |
| `src/assets/font-icons/gram-filled.svg` | Excised | — | Unused here |
| `src/assets/fonts/Vazirmatn-NL-*.woff2` | Excised | — | The variable font from npm, with Persian digits; `packages/engine/src/assets/fonts/arabicScript.css` |
| `src/lib/fasttext/**` | Moved | `packages/language-detector-fasttext/src/**` | An optional pack outside the default build, because of its model's license |
| `src/assets/craft-progress.svg` | Excised | — | Unused upstream too |
| `src/assets/tgs/calls/Voip*.tgs` | Excised | — | Original artwork nothing plays |
| `src/assets/tgs/calls/CallSchedule.tgs` | Excised | — | Original artwork nothing plays |
| `src/assets/tgs/monkeys/TwoFactorSetupMonkeyCloseAndPeek*.tgs` | Excised | — | Original artwork nothing plays |
| `deploy/**` | Excised | — | Upstream's release scripts |
| `docs/TAURI.md` | Moved | `apps/desktop/README.md` | Desktop template |
| `tauri/images/**` | Excised | — | Upstream's installer background |
| `tauri/**` | Moved | `apps/desktop/**` | Desktop template, without updater and signing |
| `dev/tlHash.js` | Excised | — | TL schema tooling |
| `dev/createSession.ts` | Excised | — | Signs a script in to Telegram |
| `dist/**` | Excised | — | Upstream's committed build |
| `.github/**` | Excised | — | Laleo has its own workflow |
| `index.html` | Moved | `apps/web/index.html` | The page of the standalone app |
| `src/**` | Moved | `packages/engine/src/**` | The engine, with the same layout inside |
| `public/**` | Moved | `packages/engine/public/**` | Files the page loads by name |

### Renamed identifiers

Some of Web A's identifiers contain somebody's brand. `dev/upstreamNames.ts` lists each with the neutral name Laleo gives it (`TelegramX` becomes `AppX`, `Cocoon` becomes `AiProvider`, `BotFather` becomes `BotManager`, the `tg-` elements of copied HTML become `msg-`, and so on). The renaming is mechanical: `npm run sync:upstream` applies it to upstream's side, in file names, code and the keys of language packs, before it compares or merges, so a renamed line is not a conflict. Never rename an identifier by hand. Add a rule there instead, and only for a name that carries a brand.

Links to a source keep their address, and the texts in `fallback.strings` are Laleo's own: `%APP_NAME%` and the other placeholders stand for the brand (`packages/engine/src/util/localization/brandStrings.ts`). A new upstream text that names Telegram gets a placeholder or a neutral wording; `npm run check:brand` finds the ones that were missed.

Artwork is replaced in place, under upstream's file names. Do not take over upstream's version of a file that [docs/ASSETS.md](docs/ASSETS.md) lists as Laleo's; when upstream adds an animation or a picture, draw one in `dev/artwork/`.

### Concept map

Vocabulary to translate while porting. Component names keep Web A's words (`PremiumMainModal`, `StarsBalanceModal`), so upstream changes to them still apply; the adapter contract uses the neutral ones. Paths on Laleo's side are inside `packages/engine/`.

| Web A | Laleo | Where |
| --- | --- | --- |
| `callApi(...)` from `src/api/gramjs` | `callApi(...)` from `src/api/engine` | Declared in `EngineMethods`, answered in `src/runtime/methods/` |
| GramJS builders (`buildApi*FromMtp*`) | `src/runtime/normalize/` | Protocol entities to `Api*` objects |
| Premium | Tiers | `capabilities.tiers`, `TiersPort`, `tierId` |
| Stars | Credits | `capabilities.credits`, `CreditsPort` |
| Gifts, unique gifts | Gifts, collectibles | `GiftsPort`, `wallet.collectibles` |
| TON, Gram, nanotons | Assets with `bigint` minor units | `Asset`, `Amount`, `ApiAssetAmount` |
| TON Connect sessions and requests | Connected apps, `wallet.connections` | `WalletConnectionsPort` |
| TON address, `ton://` link | Payment target, `wallet.uriSchemes` | `WalletPort.parse`, `PaymentTargetLink` |
| `telegramGift`, `gramTransfer` | `gifts`, `walletPayment` | Wallet transaction and message action types |
| Fragment username or number | Collectible handle | `Handle.isCollectible`, `PeersPort.collectible` |
| `t.me`, `TME_LINK_PREFIX` | `links.prefix` | `getLinkPrefix()`, `src/util/links.ts` |
| `appConfig`, `DEFAULT_LIMITS` | `manifest.limits`, `capabilities` | Built by `src/runtime/capabilities.ts`; components read `global.appConfig` as upstream does |
| `isPremium` of the current user | The user's tier | `selectIsCurrentUserPremium`, true when the backend has no tiers |
| Forums, `isForum` | Topics | `capabilities.topics`, `TopicsPort` |
| Discussion groups, comments | Comments | `CommentsPort` |
| Quick replies, business hours, greetings, chatbots | Business | `BusinessPort` |
| Bot Web Apps, attachment menu bots | Mini apps | `MiniAppsPort`; the bridge is in `docs/MINI_APPS.md` |
| Instant View, rich messages | Articles | `ArticlesPort` |
| Group calls, SFU parameters | Group calls with neutral `RtcConnection`s | `GroupCallsPort` |
| AI compose, tones | Assistant | `AssistantPort` |
| Checklists | To-do lists | `TodosPort` |
| `serviceWorker` asset patterns, `./<file>` of `public/` | The build's list of files, `getPublicUrl()` | `virtual:asset-manifest`, `src/api/engine/host.ts` |
| `accessHash`, data centers | Nothing | The adapter resolves its own references |
| `migrateCache` steps | `GLOBAL_STATE_MIGRATIONS`, `SHARED_STATE_MIGRATIONS` | `src/global/cacheMigrations.ts`, with version numbers of its own; port a step of upstream as the step to the next version here |
| Staking of Gram | Staking of any asset | `wallet.staking`, `WalletStakingPort` |
| News Feed | Feed | `capabilities.feed`, `FeedPort` |

### Sync playbook

1. **Pick a commit** on Web A's `master` and copy its full hash.
2. **Inspect.** `npm run sync:upstream -- <commit>` fetches it into `upstream/telegram-tt` and sorts every file changed since the pin: excised, generated, clean, merged, conflicting, or to do by hand. Lists of imports are merged name by name, so an import added on either side is no conflict. It writes nothing. Read the upstream diff of the last two groups, and skim the excised protocol changes for behavior the runtime or the protocol should offer:
   ```sh
   git -C upstream/telegram-tt diff <pin> <commit> -- <path>
   ```
3. **Apply.** Start from a clean working tree. `npm run sync:upstream -- <commit> --apply` writes the clean files, three-way merges the others and leaves conflict markers (Laleo, pin, upstream) where both sides changed the same lines.
4. **Resolve** conflicts and the files listed under "By hand". New calls to `callApi` need an `EngineMethods` signature, and a runtime method or a graceful `undefined`. New surfaces need a capability gate, with on and off tests. New strings go into `fallback.strings` and, translated, into `fa.strings` and `ar.strings`; raise `LANG_PACK_VERSION`. Then:
   - Rebuild the files listed as generated: `npm install`, `npm run icons:build`, `npm run lang:ts`, and `cargo update --workspace` in `apps/desktop/`.
   - Run `npm run check:ts`. It names every method that upstream calls and `EngineMethods` lacks, and `npx eslint --fix <file>` orders the merged imports.
   - Gate a `Row` with its `isHidden` prop, and extend an existing condition elsewhere. Wrapping upstream's markup in a new condition indents it, and every later change to it becomes a conflict.
5. **Verify** with `npm run verify`, `npm run test:goldens`, `npm run test:perf` and a production build with `npm run check:size`, `npm run check:brand -- dist` and `npm run check:legal -- dist`. Goldens change only where upstream changed the design, and every one is reviewed.
6. **Record.** Move the pin above and check out the new commit in `upstream/telegram-tt`. Add a line with the commit range to the modification log of [NOTICE.md](NOTICE.md), and drop entries of [UPSTREAM_CONTRIBUTIONS.md](UPSTREAM_CONTRIBUTIONS.md) that upstream has fixed.

A single fix can be ported ahead of a full sync: apply its diff by hand, record its commit in `NOTICE.md` and leave the pin alone. If a subsystem ever follows a different commit than the rest, it gets its own row under "Pins".

### What a sync costs

The first full sync took Web A from `4566a14` to `5ccf8da`: 181 commits that change 1,253 files Laleo has, with about 80,000 lines added and 25,000 removed. Run again from the same starting point, the current tool sorts them in four seconds:

| Group | Files |
| --- | --- |
| Clean: upstream's file is taken as it is | 1,006 |
| Merged without a conflict | 127 |
| With conflict markers | 117 |
| By hand | 3 |

So 1,133 files, nine of ten, needed no work by hand. Eight more are generated and rebuilt by their scripts. Most conflicts were a capability gate next to a line that upstream had changed too, which is why the gates belong into existing conditions. To repeat the measurement, or to see what the next sync would cost, run step 2 with any commit; it writes nothing.

### Web K

Only CSS craft and tactile micro-details are ported, never its imperative or SolidJS architecture. Every port lives in `packages/engine/src/styles/webk/` and names the stylesheet it comes from, so that Web A's stylesheet updates keep applying. To follow a newer Web K, compare those stylesheets between the two commits and review the ported values. Ported files carry `SPDX-License-Identifier: GPL-3.0-only` and an attribution comment naming Web K and the reference commit.

## Contributions back

[UPSTREAM_CONTRIBUTIONS.md](UPSTREAM_CONTRIBUTIONS.md) lists defects and optimizations found in Web A's own code, each written up so it can become an upstream issue or pull request.
