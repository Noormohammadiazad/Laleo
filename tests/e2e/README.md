# End-to-end tests and the memory adapter

These tests drive the real application, engine runtime included, against `@laleo/adapter-memory`, the deterministic in-memory backend in `packages/adapter-memory`. No connection to a backend, credentials or network access is involved: the test fixture blocks every request that leaves the machine and attaches the list to the report.

## How fixture builds differ

Every build runs the UI on the runtime worker (`apps/web/worker.ts`) with the memory adapter. `LALEO_FIXTURE=1` (set by `npm run dev:fixture`, `build:fixture` and `preview:fixture`) pins it for tests:

- The worker builds the world at the fixture instant (2026-11-20 12:00 UTC) and its `Date` advances from there in real time. `apps/web/fixture/vitePlugin.ts` loads `fixture-clock.js` before any other script, so the page's `Date` follows the same timeline and times and expiries render the same on every run.
- The worker opens the control channel described below.
- `?laleo-disable=<capability>,…` in the page URL starts the adapter without those capabilities, for tests of disabled surfaces. Parts of the wallet are named `wallet.<part>`.
- `?laleo-ordering=timestamp` or `timeline` gives messages opaque ids, for tests of the engine's own ordering.

Production builds compile all of this out.

The world holds:
- Persian, Arabic and English conversations with mixed bidirectional text.
- A 5,000-message history and about 200 chats.
- Groups, channels, a bot, stories, calls, sticker sets and reactions.
- Credits, tiers and gifts, and a wallet with several assets and collectibles.

Photos, avatars and stickers are drawn at runtime; video and audio come from `packages/adapter-memory/src/assets` (see its README).

## Test values

- **Auth:** code `22222`, password `laleo-demo`. A phone number ending in `0` logs in directly, `1` asks for the password, and `2` asks to register. They are exported by `@laleo/adapter-memory` (`MEMORY_AUTH_CODE` and the others).
- **Logged-in tests:** start from a seeded session, so they skip the auth screens.

## Commands

| Command | What it does |
| --- | --- |
| `npm run test:e2e` | Behavior in four layouts (desktop and mobile, light and dark), in a local browser and without screenshots |
| `npm run test:goldens` | The same tests in the browser of Playwright's container image, compared with the goldens; needs Docker |
| `npm run test:goldens:update` | Re-records goldens; review every changed image before committing |
| `npm run test:perf` | Scrolling and the fastest of three cold starts on the production fixture build, on one worker, within the budgets |
| `npm run test:perf:update` | Re-records `baselines/perf.json`; run it on an idle machine |
| `npm run dev:fixture` | The app on the pinned memory adapter with hot reload |
| `npm run test:package` | Packs the published packages, installs them into copies of `examples/` and uses those in a browser, over the WebSocket adapter and its server (gate G-PKG; `tests/package/`) |
| `npm run test:site` | The production build below a path, visited like the public demo |
| `npm run check:capabilities` | Capability coverage of the specs (gate G-CAP); part of `npm run verify` |

Playwright builds the fixture bundle and serves it on port 4173, or reuses a running `npm run preview:fixture`.

## Layouts

`tests/layouts.ts` describes the desktop and the phone. The app decides by `navigator.platform` and the user agent whether it runs on a phone, and Playwright emulates only the second. The phone layouts therefore report the platform of an Android phone too, on every machine. On it Enter adds a line and a tap on a text opens its menu, so tests use `submitComposer()` and `openMessageMenu()` of the driver.

Items move while a menu opens, and a click that starts on one and ends on another selects neither. Click them with `clickMenuItem()` from `tests/e2e/support/menu.ts`, which waits for the menu to stand still.

## The deployed site

`npm run test:site` (`tests/site/`) needs a production build in `dist`. It serves it below `/Laleo/`, without headers of its own, like GitHub Pages does, and visits the demo as somebody who has never been there.

## Goldens

Fonts render differently per system, so only one browser draws goldens: Chromium of Playwright's container image. `dev/testGoldens.ts` starts the image in the version of the installed Playwright, connects the tests to it and stops it at the end. The app itself is served from your machine. There is one set of goldens for macOS, Linux, Windows and the workflow in `.github/workflows/`.

Arguments go to Playwright, so one layout or one test can be compared or recorded alone:

```sh
npm run test:goldens -- --project=mobile-dark --grep "privacy"
```

A golden may differ in at most 100 pixels, less than one small icon. The container draws the same pixels on every run, so the limit is only a reserve for other processors.

Masks cover only surfaces that animate on their own (Lottie canvases, videos, scripted modal headers). `snap` fails if masks cover more than a third of the screen, so a golden can never be mostly mask.

## Speed budgets

`npm run test:perf` scrolls back through a long chat and starts the app from cold, and compares both with `baselines/perf.json`. It uses two kinds of budgets:

- **Counted work:** function calls, layouts and the most layers at a time. The numbers hardly depend on the machine: with the processor slowed down four times, or with other programs on every core, calls and layers stay within 5 %, and layouts grow by less than half. Between systems they do differ (Linux needs 31 % fewer layers than macOS), so each system has its own numbers in the file. A component that lost its `memo`, a layout forced in a scroll handler and a layer for every element each exceed one of them, also where the time hardly changes.
- **Times:** processor time of the main thread, frame times, the longest task and the first chat list. They catch what the counts leave out. The test first times a fixed piece of scripting, style and layout work, and the budgets grow by as much as this machine is slower than the one of the baseline; a faster machine keeps them as they are. The processor time is compared with the system's own numbers, and the others with those of `darwin-arm64`, because times of the clock jitter on shared runners. Other programs only add to a time, so a scroll over its budgets is timed again, up to three times.

`npm run test:perf:update` records the numbers of the system it runs on. Those of `linux-x64` come from the step "Performance measurements" of the workflow; copy them from there when a change moves them on purpose. A system without numbers uses those of `darwin-arm64`.

The test records no trace. Playwright's recorder takes a snapshot of the whole page around every action, on the thread that is measured, and its cost grows faster than a machine gets slower.

## Scripted events and coverage

Tests reach the runtime worker over a `BroadcastChannel` (`apps/web/fixture/controlChannel.ts`):
- `runEvent(name)` plays a live update at a known moment: `typing`, `incomingMessage`, `lateMessages`, `incomingCall`, `incomingPayment`, `walletSettle`, `walletTopUp`, `stakingRound` or `checkoutSettle`.
- `getUnimplementedMethods()` lists engine methods the UI called that the runtime does not answer yet. The interactions suite attaches the list to its report.

Tests carry tags for the capabilities they exercise: `@cap:<key>` runs with the capability on, `@cap-off:<key>` checks that its entry points are gone without it. `npm run check:capabilities` fails when a declared capability or part of the wallet lacks either.

## Known gaps

- On mobile, the outgoing-call test is skipped because the call action sits in the header menu.
- The sticker picker never holds two identical frames, so it is checked by behavior instead of a golden.
- Calls render their UI states with Chromium's synthetic camera and microphone. No second party answers, so a connected remote stream is not covered.
