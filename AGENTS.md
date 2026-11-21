# Project instructions

Laleo is a messaging interface for any backend, built from Telegram Web A in TypeScript and Teact, a custom React-like UI library. Code, comments and docs follow @CODESTYLE.md. The rules below cover the workflow and project-specific subsystems.

The engine lives in `packages/engine/`, which keeps Web A's layout. Paths below that start with `src/`, `public/` or `brand/` are inside it; all others start at the repository root.

## Scope and workflow

- Keep changes directly related to the request. Search for existing types, functions, components, and hooks before adding them.
- Use existing dependencies only. If the task requires a new library, stop and explain why.
- Make routine implementation decisions from the code and task context. Ask when ambiguity materially changes the work; continue independent, authorized work meanwhile.
- Only write tests when directly prompted to do so.
- Review the change for the smallest coherent design that satisfies the requirements. Fix substantive findings and repeat until none remain; avoid speculative abstractions, unused exports, and unrelated cleanup.
- Before finishing a change, reread every comment you added and delete each one that fails the comment rules in @CODESTYLE.md.
- Keep responses concise: summarize the result, verification, and any unresolved issue. If deeper debugging needs user involvement, provide concrete steps. Remove temporary debug code when resolved.
- Before adding complexity for a speculative or vanishingly unlikely race or security edge case, explain the concrete failure mode, likelihood, and complexity cost to the user and get their buy-in. Do not silently expand scope for theoretical robustness.

## Friction log

- Record concrete inefficiencies in code patterns, contributor practices, or tooling in [FRICTION_LOG.md](FRICTION_LOG.md) when resolving them exceeds the current task's scope. Keep the current task focused. Do not report issues with agent-specific setup like sandbox or skills.
- Read existing entries first and extend a matching entry instead of adding a duplicate.
- Use a descriptive heading and one or two paragraphs explaining the current behavior, its impact, and representative code paths or reproduction details. Distinguish verified observations from reported symptoms and suspected causes. Resolution preferences or suggestions are optional; estimates and proposed fixes are not required.
- Keep a flat list of open problems. Contributors with available time can pick an entry, recheck the relevant code, and work on it. Remove resolved entries in the same change, or update an entry to describe what remains.
- A bug, race, leak, accessibility or performance problem that also exists in unmodified Web A at the pinned commit gets an entry in [UPSTREAM_CONTRIBUTIONS.md](UPSTREAM_CONTRIBUTIONS.md), in the same change that finds or fixes it. Check it against `upstream/telegram-tt` first; write the fix against Web A's own code, without Laleo abstractions.

## Verification

- After TypeScript changes, run `npm run check:ts`; after SCSS changes, run `npm run check:css`. After changing tests (`tests/`, `*.test.ts(x)`) or scripts listed in `tsconfig.test.json`, also run `npm run check:tests`.
- `npm run verify` runs type-checks, ESLint, Stylelint, the module-boundary check (`check:graph`), the capability coverage check (`check:capabilities`), the language pack, brand and license checks (`check:lang`, `check:brand`, `check:legal`), the check that the protocol reference is up to date (`check:docs`), unit tests and the workflow-file check; it must pass before every push. After a production build, `npm run check:size` compares the initial bundle with `baselines/bundle-size.json`, and `npm run check:brand -- dist` and `npm run check:legal -- dist` check what the build ships.
- Reference clones in `upstream/` are read-only and excluded from every tool; `UPSTREAM.md` explains how to recreate them.
- `npm run test:e2e` drives the app against the memory adapter (`packages/adapter-memory`) in four layouts, `npm run test:goldens` does the same in a container and compares screenshots, and `npm run test:perf` checks the budgets for scrolling and startup; see `tests/e2e/README.md`. After UI changes, run the last two. Only the container draws goldens, so never add one from another browser. A changed golden is a regression unless the change was intended, and every re-recorded golden is reviewed before commit.
- `npm run test:package` packs the published packages, installs them into copies of `examples/` and uses those in a browser, over the WebSocket adapter and its server. Run it after changes to `packages/*/package.json`, `packages/engine/entries/`, `packages/vite-plugin/`, `packages/adapter-websocket/`, the service worker or the build scripts in `dev/`.
- `npm run test:site` visits the production build in `dist` below a path, as GitHub Pages serves it. Run it after changes to `apps/web/`, the service worker or how files are addressed. `npm run assets:showcase` draws the pictures of the README from the same build.
- Use `npm run dev:fixture` for browser checks; it serves the memory adapter's deterministic world.
- For import-order errors, try `npx eslint --fix <filename>`. If it fails, make one manual attempt, then report the remaining error. Suggest that command for unresolved auto-fixable ESLint errors.
- Keep additional verification proportional to the change. Once relevant checks pass, repeat or broaden them only for new changes, failures, or unresolved concerns.
- For browser verification, reuse `localhost:1234` if running; otherwise run `npm run dev`. If a sandboxed check fails, confirm through the browser or an approved check outside the sandbox before starting another server.
- Do not modify account state (send messages, change settings, etc.) unless directly prompted.

## Rendering and animation

Teact and Fasterdom separate DOM measurement from mutation. The frame order is effects, requested measures, JSX rendering, layout effects, requested mutations, then forced reflow measures/mutations.

| Context | Measure DOM | Mutate DOM |
| --- | --- | --- |
| `useLayoutEffect` | No | Yes |
| `useLayout` (deprecated) | Yes | No |
| Event handlers | Yes | Schedule with `requestMutation` |
| `requestMeasure` | Yes | No |
| `requestMutation` | No | Yes |

- For a measurement-dependent write, read inside `requestMeasure` and schedule the write with `requestMutation`. Use `requestForcedReflow` only as a last resort for synchronous measure/mutate work. See `src/lib/fasterdom/fasterdom.ts`.
- Prefer signals for frequent updates that do not need component renders, such as typing, caret position, and animation state. Signal setters notify subscribers without rendering; `useDerivedState` turns signal values into render state. Use `useStateRef` to read current state without adding dependencies.
- Reuse existing signal and scheduling hooks. `useSyncEffect` runs during render; `useLayoutEffectWithPrevDeps` runs in the layout-effect phase. Respect the corresponding DOM phase rules.
- Components rendered through `Portal` can move into Document Picture-in-Picture. Use `useWindow()` in portable components for the current rendering window and its `document`, and rebind window and document listeners when it changes. In plain DOM utilities, derive `ownerDocument` and `ownerDocument.defaultView` from the element for queries, focus/`activeElement`, viewport measurements, and drag/menu listeners, or accept an explicit document. Prefer the element's owner when adoption timing matters. Global `document`/`window` remain appropriate for code intentionally managing the main app, its history, or shared playback.
- Protect animation performance, especially in `Message`, `Chat`, and `Sticker`. Use `beginHeavyAnimation` to pause non-critical updates during heavy animations and `onFullyIdle` for work that can wait until animations and browser activity are idle.

## Nested controls

- A nested control is an element inside a clickable host (a row, list item, pane, card, or embed) that has its own action instead of the host's. Mark it with `data-nested-control`, or with `isNestedControl` on `Button`, `BadgeButton`, `Icon`, and `SafeLink`. When its action is conditional, set the attribute under the same condition, such as `onClick ? true : undefined`. Do not mark an element whose press runs the host's action, and do not detect controls by `role="button"`: `FullNameTitle` renders every chat name with it.
- `RippleEffect` skips presses on nested controls and on any nested `<button>`. Its native `mousedown` listener runs before delegated Teact handlers, so `stopPropagation` in the control cannot stop the host ripple.
- Host hover and pressed fills skip the host while the pointer is over a nested control: `&:hover:where(:not(:has([data-nested-control]:hover)))`, and the same with `:active`. Keep `:has()` inside `:where()` so the selector keeps its specificity. Apply the same condition to styles that follow the host state, such as chips or cut-out outlines colored for a hovered row.
- A `<label>` without `for` passes `:hover` to the first labelable element inside it, so keep the input before nested buttons in a label host.

## Design variable documentation

- Update [DESIGN.md](DESIGN.md) in the same change whenever CSS custom properties are added, removed, renamed, or changed, including runtime assignments and component overrides. Only document global and message list specific theming properties.
- Keep each variable's purpose, light/dark defaults, aliases, derived relationships, inheritance, and scope/overrides accurate. Distinguish live `var(...)` references from copied or computed values.
- Remove obsolete entries and update affected links and related descriptions when variables are removed or renamed.

## Brand and assets

- `brand/brand.config.ts` is the only place for the product's name, colors, links, storage names, link scheme and Content Security Policy sources. Read `BRAND` in code and use the placeholders of `src/util/localization/brandStrings.ts` (`%APP_NAME%`) in language packs. Files that cannot import it get a copy from `npm run brand:apply`; add such a file to `dev/brandFiles.ts`, never edit the copy.
- `npm run check:brand` finds names of other products in the source, asset metadata, the build and its source maps. An exception goes into the allowlist of `dev/checkBrand.ts` with its reason.
- The app contacts only the address it is served from and the backend. Anything else needs an action of the user or an opt-in setting in the brand config.
- A new picture, animation, sound or font needs a row in [docs/ASSETS.md](docs/ASSETS.md) with its origin and license. Never add one whose license is unknown. Default artwork is drawn by the code in `dev/artwork/`; packs replace it through `brand/assets.config.ts`.
- A new dependency of the app needs a row in the tables of [NOTICE.md](NOTICE.md). New files start with `SPDX-License-Identifier: GPL-3.0-only`.

## Settings search

- Settings are searchable only through `src/components/left/settings/search/registry.ts`. When adding, removing, renaming, or moving a settings screen or row, update the registry in the same change.
- A registry entry is located on its screen by the visible text of its `titleKey`, so use the lang key the screen renders. For a row whose text depends on state, add `data-settings-anchor="<titleKey>"` to its element.
- `tg://settings/<path>` links are mapped in `src/util/settingsLinks.ts`. Add a path only when native clients support it and it targets an existing screen or registry entry.

## Keyboard shortcuts

- Declare every shortcut once in `KEYBOARD_SHORTCUTS` (`src/util/keyboardShortcuts/registry.ts`) and add its id to `KeyboardShortcutId`. The settings screen, conflict checks, button hints, settings search, and handlers read it; entry order is the row order within its `section`.
- Set `scope` to where the shortcut works, since conflicts are checked only between overlapping scopes, and `titleKey` to the action name. Add `isEditable: true` only when users may rebind the shortcut.
- Write defaults as modifiers and a key joined with `+` (`Mod+Shift+F`): `Mod` is ⌘ on macOS and Ctrl elsewhere, named keys follow `KeyboardEvent.key` plus `Space`, and digits and punctuation use the unshifted key. Narrow a default with `platform`, `environment`, `condition`, or `sendKeyCombo`, and keep literal `Meta` behind `platform: 'mac'`. Use `displayKeys` to show a key range as one row.
- Defaults must not conflict in any environment: with no custom shortcuts, the screen shows no "Also used by" warnings.
- Handle app shortcuts with `useKeyboardShortcuts` and a memoized `{ [id]: handler }` map. The hook calls `preventDefault` unless the handler returns `false`, so a handler that decides not to act returns `false` and the browser keeps its default. In `input`, `textarea`, and `select` the hook runs only Ctrl/⌘ combos other than text editing and caret movement ones; the contenteditable composer is not filtered. Handle composer formatting through `EDITOR_COMMANDS` in `richEditorKeyboardShortcuts.ts`; it also consumes the registry defaults, so make a Tiptap extension's `addKeyboardShortcuts` return `{}` only when its built-in combos differ from them. Headings, undo, and redo stay on Tiptap keymaps. Other listeners match with `getIsKeyboardShortcut(e, id)` so that combos with extra modifiers reach their own handlers; only keys that users cannot rebind (Enter, Tab, Escape, Backspace, Delete) may be matched by `e.key`. A composer handler that consumes a shortcut calls `markKeyboardShortcutHandled(e)`.
- Add current combos to button hints with `useKeyboardShortcutHint(label, id)`.
- `SharedSettings.keyboardShortcuts` stores only overrides, so changed defaults need no new cache version; renaming or removing an id does.

## Low drift from upstream

Laleo keeps syncing with Telegram Web A ([UPSTREAM.md](UPSTREAM.md) has the maps and the playbook), so every line changed in an upstream file can become a future conflict.

- Put Laleo's own code in its own modules (`src/runtime`, `src/api/engine`, `packages/engine/entries/`, the other packages, `brand/`, new files next to upstream ones). Change an upstream file only at a narrow seam: a `selectCapability` gate, a neutral prop, a value or string from the adapter or the brand config.
- Do not rename, move, reorder, reformat or refactor upstream code for taste. Keep upstream's component and state names even where the adapter contract uses neutral ones, and keep reading limits through `global.appConfig`, `selectCurrentLimit` and `selectPremiumLimit`, which the runtime fills from the manifest.
- Never delete a reusable screen because its backend is gone. Remove the proprietary binding, gate the screen by a capability and let the adapter supply the data. A removal needs a row with its reason in the change log of `BLUEPRINT.md`.
- When an upstream file has to move or go, add its row to the path map in `UPSTREAM.md` in the same change. `npm run sync:upstream` reports drift and fails on an unmapped missing file.
- Keep ported Web K styles in `src/styles/webk/`, with their source and commit in a comment. They override Web A's rules by specificity and never edit them; hooks in upstream markup are limited to a class name.

## Engine runtime and adapters

- The UI and store reach the runtime worker only through `callApi` from `src/api/engine`. `EngineMethods` (`src/api/engine/methods.ts`) is that contract: arguments are structured-clone-safe, a progress callback comes last, and full `ApiPeer`, `ApiChat` or `ApiUser` objects cross it rather than bare ids. Check results for `undefined`, which also answers methods the runtime does not implement.
- The runtime (`src/runtime`) answers methods in `src/runtime/methods/` by calling adapter ports, and converts protocol entities to `Api*` objects in `src/runtime/normalize/`. It never imports `src/global` or `src/components`; `npm run check:graph` enforces the boundaries.
- Backends implement `@laleo/protocol` (`packages/protocol`); `@laleo/adapter-memory` is the reference implementation, and `@laleo/adapter-websocket` proves the contract over a network. A new port or capability changes the protocol, the memory adapter, its conformance test and the tagged end-to-end tests together. Run `npm run docs:protocol` after a change of the protocol, and follow the version rules of [docs/PROTOCOL.md](docs/PROTOCOL.md).
- Describe a new family in neutral terms first, and only then fit Web A's screens to it. An optional member of a port belongs to a part of its capability and has a row in `CAPABILITY_MEMBERS`.
- Adapters throw `ProtocolError`; recognize it with `isProtocolError`, never with `instanceof`, because an adapter may carry its own copy of the class.
- Adapter updates become `ApiUpdate`s in `src/runtime/updates.ts` and merge through `src/global/actions/apiUpdaters/`; update types live in `src/api/types/updates.ts`.
- A surface whose capability the backend may lack shows its entry points only when `selectCapability(global, key)` is true (`src/global/selectors/capabilities.ts`); its `@cap-off:<key>` test checks they are gone. Extend an existing `canX` line of `withGlobal`, or else call `useCapability(key)`. A key of `API_RESERVED_CAPABILITY_KEYS` has no port yet: its surface stays in the code and hidden. Ask `selectHasTierFeature(global, feature)` before locking something behind a tier. Build shareable links with `getLinkPrefix()` and recognize in-app links with `src/util/links.ts`, never with a hardcoded host.
- Message ids inside the engine are ordinals. The runtime's order index (`src/runtime/ordering.ts`) assigns them and may renumber a chat with one `remapMessageIds` update; state that stores message ids handles it in `src/global/reducers/messageIdsRemap.ts`.
- Amounts are `bigint` minor units with an asset that names its decimals and symbol. Never assume a currency or a precision, and leave parsing addresses, invoices, tokens and names to the adapter. Check handles with `src/util/entities/username.ts`, never with a pattern of your own.
- Core stays open to every protocol and free of all of them. Proprietary protocol code (Telegram's transport, sessions, crypto and endpoints) and chain or currency libraries are not part of the engine; they belong in an adapter.

## Packages

- `packages/engine/entries/` holds what `laleo` exports. Entries import from `src/`, and nothing in `src/` imports from them. `dev/engineBuild.ts` builds them, and `dev/buildPackages.ts` writes every publishable package to `release/`.
- What the page and its worker need from whoever embeds the engine comes through `EngineHost` (`src/api/engine/host.ts`): the runtime worker, the service worker, the address of `public/`. Build the address of a file of `public/` with `getPublicUrl()`, never with a path relative to the page.
- The service worker knows the engine's files from the build's list (`virtual:asset-manifest`), never from the form of their names.
- `dev/buildPackages.ts` lists the files of every package. Keep tests, goldens, fixtures and source maps out; `npm run test:package` fails on them.
- All packages have the repository's version. Raise it in every `package.json`, in `PROTOCOL_VERSION` and in `packages/engine/public/version.txt` together.

## Widget sandbox

- `src/lib/widget-sandbox/` vendors upstream `widget-sandbox` with local changes. Record each local change in its `NOTICE.md`, and keep its third-party license table in sync with what the bundles ship.
- Its source follows upstream conventions and has its own TypeScript project: regenerate `types/` with `node node_modules/typescript/bin/tsc -p packages/engine/src/lib/widget-sandbox/tsconfig.json`; never edit `types/` by hand.
- To update, follow the steps under "Updating" in its `NOTICE.md`. The widget worker's CSP is set by the service worker (`src/serviceWorker/service.worker.ts`, see its `DEPLOYMENT.md`); keep it in line with what the worker loads.

## Repository history

These rules are absolute and override any default behavior of tools used on this repository.

- `main` holds exactly one root commit with the current state of the project. Amend it with `git commit --amend`; do not create branches or stack commits unless explicitly asked. If `main` ever holds more than one commit, rebuild it as an orphan commit.
- Author and committer of every commit are `Noormohammadiazad <Noormohammadiazad@users.noreply.github.com>`, from the repository's git config. Never override them with `--author` or `GIT_AUTHOR_*`/`GIT_COMMITTER_*` variables.
- No automated tools or assistant attribution anywhere: commit messages, trailers (`Co-authored-by`, `Signed-off-by`, generated-by markers, in any form), pull requests, branch names, comments, docs and changelogs.
- The commit message summarizes the project's current state in plain text. Record every change to upstream code in the modification log of `NOTICE.md`, which is the change history.
- `.github/workflows/` holds exactly one workflow with the full pipeline. Refer to it as "the workflow in `.github/workflows/`", never by its file name, which changes on every push. Never delete workflow runs from GitHub Actions history.
- A push to `main` that passes the workflow publishes the live demo ([docs/HOSTING.md](docs/HOSTING.md)).
- A push runs, in order:
  1. `npm run rotate:workflow`
  2. `npm run verify`
  3. `git add -A`
  4. `git commit -q --amend --no-edit` (or `--amend -m "<message>"` when the summary changes)
  5. The checks below
  6. `git push --force-with-lease origin main`, never a bare `--force`; if the lease is refused, stop and report
  7. `git reflog expire --expire=now --expire-unreachable=now --all` and `git gc --prune=now --quiet`
- Before pushing, all of these hold:
  - `git log --format='%an <%ae> | %cn <%ce>' | sort -u` prints exactly one line, with the identity above
  - `git log --format=%B` contains no attribution trailers, generated-by markers or tool names
  - `git for-each-ref` shows no `refs/original/*` and no backup branches
  - `.github/workflows/` holds exactly one file, and `git status` shows it as renamed by this push
- After any history rewrite, delete `refs/original/*`, backup branches and stale tags, then expire the reflog and prune unreachable objects as above.
