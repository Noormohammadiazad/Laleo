# Laleo — Phase 0: Audit & Master Plan

**Status:** Revision 3, 2026-12-29. Decisions locked (§8). Phases 1–8 complete: the UI runs on the engine runtime with `@laleo/adapter-memory` or, over a network, `@laleo/adapter-websocket`, GramJS and `lib/ton` are gone, capabilities, limits, tiers, money and message ordering come from the adapter (see P4 as built), brand, assets and languages are Laleo's own and replaceable (see P5 as built), and the engine is a set of npm packages (see P6 as built). The built app is a public demo that needs no sign-in, and details of Web K are layered over Web A's styles (see P7 as built). The interface follows Web A 13.0.9, answers the keyboard and screen readers, and is compared with one set of goldens on every system (see P8 as built).
**Upstream pins:** Web A `Ajaxy/telegram-tt@5ccf8da` (v13.0.9, 2026-12-28) · Web K `morethanwords/tweb@1ae8c3d` (2026-12-28)
**Reference clones:** `upstream/telegram-tt`, `upstream/tweb` (shallow, read-only, gitignored).
In §2–§5, paths are relative to the Web A tree, which is also the Laleo repo root after the P1 import. Every number was measured on the pinned commit.

**Revision 3 changes:**
- **Open to every protocol.** Nostr, Matrix, XMPP and custom WebSocket backends, Lightning, Cashu, Monero and Ethereum wallets, a TON wallet or an MTProto server are all equal guests: each brings its own protocol and crypto libraries in an adapter, and none needs a fork of the UI. Core stays free of all of them (G-GRAPH), and a surface is never deleted because the backend it came from is gone (§6.1).
- **Built for continuous upstream sync.** Laleo keeps taking Web A's features, performance work and fixes. Low drift from upstream is an architectural invariant of every phase (§6.1, R13); `UPSTREAM.md` holds the path map, the concept map and the sync playbook.

**Revision 2 changes (architecture review):**
- **Governing principle:** Laleo is a *maximalist* UI engine. No UI surface is deleted for being Telegram-shaped. Every screen and flow is kept, made protocol-neutral, gated by the adapter's capability manifest and lazy-loaded behind a bundle boundary (§6.1, §6.9, §6.15).
- **What P4 excises** is limited to proprietary transport, cryptography, vendor SDKs and lock-ins (GramJS, MTProto, TL, TON/TON Connect/Fragment bindings, Telegram endpoints and domains, telemetry) plus copyrighted brand assets. Telegram-specific concepts (Premium, Stars, Boosts, …) are generalized into neutral primitives (§6.9, P4).
- **Auth:** all Web A auth screens stay (phone, code, password/2FA, registration, QR, passkey), driven by an `auth` capability (§6.8).
- **Decisions:** D1 changed to a clean import baseline; D5, D11 and D12 revised; D4 and D8 clarified; the rest approved as recommended (§8).
- **Coverage:** the memory adapter implements every capability, and a capability-coverage gate (G-CAP) keeps every retained surface exercised (R14).

---

## 1. Executive summary

Five findings shape the whole plan.

1. **Import coupling is shallow, semantic coupling is deep.** No main-thread code imports GramJS. Outside `src/api`, 63 files reach the protocol layer, nearly all through one function, `callApi`. But the contract behind `callApi` is `typeof` the GramJS methods module (`src/api/gramjs/methods/types.ts`): 605 exported functions, 539 of them called from 721 sites, and 150 update variants. Every name and payload is Telegram vocabulary.
2. **The seam already exists, in the right place.** Web A runs the entire protocol in a dedicated worker behind a typed RPC. That RPC already does tick-end batching, transferables, progress callbacks, cancellation and multitab proxying. We keep that mechanism and replace what sits on each side of it.
3. **Identity is the deepest trap.** Peer kind is encoded in the sign and magnitude of numeric string IDs. Message IDs are per-chat integers, and their numeric order is the display order. Pending messages get fractional IDs (`last + n/1e6`), which only stays precise below about 2^32. Scroll anchoring builds DOM ids from those numbers. A naive switch to opaque string IDs would break virtualization, anchoring or optimistic sends in subtle ways.
4. **Some "protocol" code is really engine logic.** Optimistic sends (`buildLocalMessage`, `sendMessageLocal`), local ID allocation and media-reference repair live inside `src/api/gramjs`. If they stay there, every adapter has to re-implement them and drift apart. They have to be lifted into the engine.
5. **The legal traps are in the assets, not just the brand.** Emoji are Apple's images (via `emoji-data-ios`). Every non-English language pack, fa/ar included, is fetched at runtime from Telegram's servers, so it is not in the repo at all. Mascot animations (`.tgs` ducks and monkeys) are Telegram artwork. And Web K is `GPL-3.0-only`, while Web A is `GPL-3.0-or-later`.

**Sequencing consequence.** Before anything is changed, the untouched Web A UI must run on deterministic fixtures, and we record a golden baseline from it: screenshots, interaction scripts and performance traces. Every later phase is then gated against real Web A behavior, so "zero degradation" is something we measure rather than hope for. Because every surface is kept, the fixtures have to reach every surface too, logged-out auth flows and monetization modals included.

---

## 2. Repository facts (measured)

| Item | Value |
| --- | --- |
| TS/TSX/SCSS in `src/` (excl. vendored widget sandbox) | ~521k lines |
| `src/components` | ~293k lines (middle 75k, modals 66k, common 44k, left 29k, ui 25k) |
| `src/global` (teactn store: actions, reducers, selectors, cache) | ~63k lines; `types/actions.ts` alone 3,826 lines |
| `src/lib/gramjs` (MTProto, TL, crypto) | ~52k lines, 68 files |
| `src/api/gramjs` (methods, builders, updates, worker) | ~34k lines |
| `src/api/types` (domain model) | ~6.4k lines; **imports nothing from GramJS** |
| Worker method surface | 605 exported fns; 539 distinct names called; 721 `callApi(` sites outside `src/api` |
| Update variants (`ApiUpdate`) | 150 |
| Workers | GramJS API worker, shared-state SharedWorker, media, video processing, fastText, LaTeX, GPU canvas, widget sandbox, ogg/wav, service worker |
| Tests | 9 unit test files. `vitest.config.ts` needs `tests/init.ts`, but `tests/` is gitignored, so `npm test` can't run from a clean clone |
| Committed build output | `dist/` tracked: 11,518 files (`web:release:production` commits builds) |
| Build | Vite 8 / Rolldown, TS 6, Node ^24.15. `vite.config.ts` throws without `TELEGRAM_API_ID/HASH` unless `APP_ENV=test` |
| Licensing | Web A `GPL-3.0-or-later` (no per-file headers); Web K `GPL-3.0-only` |

Brand and Telegram-only token density (`src/`, excluding TL schema):

| Token | Files | Hits |
| --- | --- | --- |
| `Telegram` / `telegram` | 120 / 63 | 609 / 185 |
| `t.me` | 81 | 203 |
| `telegram.org` | 18 | 82 |
| `Premium` | 219 | 2,063 |
| `Stars` | 211 | 1,933 |
| `TON` | 120 | 456 |
| `Fragment` | 40 | 194 |
| `tt-` storage prefixes | 13 | 32 |
| `fallback.strings` lines mentioning Telegram | — | 204 of 4,742 |

Rough feature volume by filename (overlapping): Wallet/TON ~31k lines, widgets ~22k, gifts ~19k, stories ~13k, calls ~11k, bots/web apps ~10k, payments ~8k, Stars ~7k, Premium ~5.6k, statistics/boosts ~4.3k.

---

## 3. Current architecture

```
MAIN THREAD (every tab)                                  API WORKER (master tab only)
┌───────────────────────────────────────────┐            ┌────────────────────────────────────────┐
│ components/**  Teact, withGlobal          │            │ worker/worker.ts   RPC server           │
│ global/**      teactn module singleton    │  postMsg   │ methods/**         605 fns, TG vocab    │
│   actions/api  → callApi(name, ...args) ──┼──────────▶ │ apiBuilders        TL → Api*            │
│   apiUpdaters  ◀── actions.apiUpdate ◀────┼─────────── │ gramjsBuilders     Api* → TL            │
│ util/mediaLoader  memory + Cache API      │  batched   │ updates/           pts/qts/seq, gaps    │
│ util/browser/multitab                     │            │ localDb            GramJS objects       │
└────────────────┬──────────────────────────┘            │ lib/gramjs         MTProto, AES, TL     │
                 │ BroadcastChannel: callApi proxy from  └────────────────────────────────────────┘
                 │ other tabs, global diffs, localDb mirror
 SERVICE WORKER  asset cache · /progressive/ & /download/ → requestPart → page → callApi('downloadMedia')
 SHARED WORKER   shared state (multi-account) · IDB: global cache · Cache API: tt-media, tt-media-avatars …
```

**Already clean (protect these):** `src/api/types` is GramJS-free. The UI never imports `lib/gramjs`. Also protocol-neutral in mechanism: the RPC layer, Teact + fasterdom measure/mutate scheduling, heavy-animation gating, teactn selectors, the media pipeline (memory cache, Cache API, service worker range streaming), tlottie/RLottie workers, the Tiptap composer, the theme engine with its `DESIGN.md` token documentation, and Vazirmatn for Persian.

---

## 4. Coupling map

| # | Coupling point | Where | Nature | Disposition |
| --- | --- | --- | --- | --- |
| C1 | Contract = implementation: `Methods = typeof methods` | `api/gramjs/methods/types.ts`, `worker/connector.ts` | Type-level | Engine-owned `EngineMethods` interface (P3) |
| C2 | Peer kind in the ID: `isUserId` = `!id.startsWith('-')`; `isChannelId`/`getRawPeerId` parse with `BigInt` (throws on non-numeric input) | `util/entities/ids.ts`; ~95 `isUserId` call sites | Semantic, hot path | Runtime-allocated surrogate IDs (§6.6) |
| C3 | Message IDs are ordered integers; local IDs `last + n/1e6` (`LOCAL_MESSAGES_LIMIT`); `isLocalMessageId` = `!Number.isInteger` (29 sites); `parseMessageKey` matches `^msg(-?\d+)-(\d+)` | `util/keys/messageKey.ts`, `api/gramjs/apiBuilders/messages.ts` | Semantic, load-bearing for virtualization | `MessageOrderIndex` (§6.6) |
| C4 | Scroll anchor = `querySelector('#message-<id>')` via `getMessageHtmlId` | `components/middle/MessageList.tsx`, `global/helpers/messages.ts` | DOM, needs numeric IDs | Preserved by C3 design |
| C5 | Optimistic lifecycle inside the protocol layer | `api/gramjs/methods/messages.ts` (`sendMessageLocal`), `apiBuilders/messages.ts` | Misplaced engine logic | Lift into runtime `Outbox` (P3) |
| C6 | Protocol data on domain entities: `accessHash`, `isMin`, `migratedTo.accessHash`, file references | `api/types/chats.ts`, `users.ts` | Leaky model | Replace with `nativeId`; adapter-private data stays in the adapter |
| C7 | `localDb` holds GramJS objects for media, mirrored to the main thread so a re-elected master can re-init | `api/gramjs/localDb.ts`, `util/browser/multitab.ts` | Cross-thread state | Shrinks to runtime index snapshots |
| C8 | Media addressed by Telegram-grammar hashes (`photo{id}?size=x`, `document{id}`, `avatar{peer}?{photo}`, `story{chat}-{id}`), built in selectors and resolved in the worker; `FILE_REFERENCE` repair | `global/helpers/messageMedia.ts`, `chats.ts`, `media.ts`; `api/gramjs/methods/media.ts`, `client.ts` | Semantic | Opaque `MediaRef` + engine hash codec (§6.7) |
| C9 | SW progressive streaming round-trips SW → page → worker `downloadMedia({url,start,end})` | `serviceWorker/progressive.ts`, `download.ts`, `util/mediaLoader.ts` | Mechanism neutral, payload TG | Keep mechanism; route parts to `media.fetch` with range |
| C10 | Auth bootstrap: `App.tsx` switches on `authorizationStateWait{PhoneNumber,Code,Password,Registration,QrCode}`; `initApi` takes DC keys, `webAuthToken`, `dcId`, test DC; web-login handoff runs before any startup module | `components/App.tsx`, `global/actions/api/initial.ts`, `util/sessions.ts`, `util/webLogin*.ts`, `index.tsx` | Semantic | Keep every screen; `auth` capability + `AuthPort` drive them; DC sessions and web-login handoff excised (§6.8) |
| C11 | Server-driven config: `appConfig.*` (150 refs), `DEFAULT_LIMITS` as free/premium tuples, `isPremium` (289 refs) | `limits.ts`, `global/**`, `components/**` | Product policy | Capability manifest (§6.9) |
| C12 | Language packs fetched through the protocol: `callApi('fetchLangPack' / 'fetchLanguage')`; only English ships | `util/localization/index.ts` | Semantic and legal | Bundled locale assets (§6.10) |
| C13 | Worker imports app code: `apiBuilders` import `global/helpers/{buttons,getEmojiOnlyCountForMessage,buildPageAudioById}`; `api/types` imports `global/types` (`TabState`, `CallbackAction`) | `api/gramjs/apiBuilders/*`, `api/types/updates.ts`, `misc.ts` | Bundle-boundary leak, type cycle | Shared pure modules; dependency-graph gate |
| C14 | Multitab: only the master tab has a worker; other tabs proxy `callApi` through BroadcastChannel. The progress callback is detected only as `typeof args[1] === 'function'` | `worker/connector.ts`, `util/browser/multitab.ts` | Mechanism constraint | Keep; `EngineMethods` stay `(payload, onProgress?)` |
| C15 | Store is a module singleton. The UI owns document-level concerns: CSS `@layer` order, `#root`/`#portals`, `html` classes, Document PiP, SW scope | `lib/teact/teactn.tsx`, `index.html`, `index.tsx` | Packaging constraint | One engine per document; iframe for multi-instance (§6.12) |
| C16 | Cache persistence: `global/cache.ts` (1,258 lines) with years of TG migrations; `tt-*` keys; per-account slots; passcode DEK vault | `global/cache.ts`, `util/multiaccount.ts`, `util/passcode/*` | Persistence | Reset at P4, rebrand keys at P5 (D9) |
| C17 | Build and deploy: CSP hardcodes `wss://*.web.telegram.org`, `t.me/_websync_` scripts, TON wallet schemes; `TG_` env prefix; `PRODUCTION_URL`; Tauri updater driven by gist secrets; committed `dist/` | `vite.config.ts`, `plugins/webManifest.ts`, `tauri/`, `.github/workflows/` | Config | Rewrite (P1, P5) |
| C18 | Dev dependencies hosted on GitHub orgs: `eslint-plugin-tt-multitab` (telegram-air), `stylelint-whole-pixel` (mytonwallet-org), forks of `emoji-data-ios` and `opus-recorder` | `package.json` | Supply chain | Pinned by SHA already; vendor into `tools/` if needed |
| C19 | Feature subsystems written in Telegram vocabulary: Stars, Premium, Gifts, Wallet, Boosts, Payments, Statistics, Widgets (QuickJS), Instant View, Bots/Mini Apps, Business, Sponsored, Stories, Calls | many | Feature (UI) + binding (protocol) | Generalize the UI into capability-gated modules; excise only bindings: `lib/ton`, TON Connect, Fragment links, Telegram call signaling and e2e handshake, payment-provider calls (P4) |

---

## 5. Risk register

| ID | Risk | Failure mode if mishandled | Mitigation |
| --- | --- | --- | --- |
| R1 | **Local-ID precision** | With timestamp-derived ordinals (seconds ≈ 2^30.7 before any tiebreak bits), `last + n/1e6` rounds to an integer, so a pending message collides with a real one and `isLocalMessageId` returns false | Ordinals capped below 2^31 by `MessageOrderIndex`; property test asserts every local ID is non-integer and unique |
| R2 | **Out-of-order history** (Nostr late events, Matrix backfill) | Dense integers can't express "between" | Gap allocation, midpoint inserts, atomic `remapMessageIds` rebase; anchor remapped in the same frame |
| R3 | **Surrogate IDs vs persisted state** | The global cache persists peer IDs inside lists (folders, recents, `lastViewportIds`). If the reverse mapping isn't saved with them, references dangle after reload | Engine IDs are a deterministic hash of the native ID; the reverse map rides on entities (`nativeId`), saved atomically with the global cache; integrity pass at cache write |
| R4 | **Master re-election** | Adapter state living only in worker memory is lost when the master tab closes; duplicate connections if two masters start briefly | Adapter contract: `stop('reelection')` / `start` must be idempotent; adapter storage is the source of truth; runtime holds a Web Lock for the adapter session |
| R5 | **Optimistic dedupe** | Adapter echoes the sent message through updates *and* the `send()` ack, producing duplicates or flicker | `clientId` on every send; runtime reconciles both paths through `previousLocalId` exactly once |
| R6 | **Worker bundle bleed** | The runtime worker pulls in `global/` or UI code (C13), which bloats it and creates import cycles | Dependency-graph gate (G-GRAPH) from P3 |
| R7 | **DOM-only APIs** | `RTCPeerConnection`, WebAuthn, OAuth popups don't exist in a DedicatedWorker, so WebRTC/P2P adapters can't run there | `MainThreadBridge` in the adapter context (the pattern Web A already uses for passkeys and calls) |
| R8 | **SW asset regex** | `RE_CACHE_FIRST_ASSETS` assumes `/assets/…-[hash8]` and `worker-[hash]` names. Library builds or host bundlers rename chunks, and caching silently stops | SW reads a build-generated asset manifest instead of regexes (P6) |
| R9 | **Generalization inside shared components** | `Message.tsx` (~2k lines), composer and the chat list have inline Stars, paid, gift and premium branches. Renaming or gating by hand misses paths, leaving half-generalized branches that still assume Telegram semantics | Type-guided changes: rename or retype the field or action first and let `tsc` enumerate the usages; gate each branch on `selectCapability`; visual gate after each wave |
| R10 | **RTL verification without packs** | fa/ar UI strings don't exist in the repo, so the RTL invariant can't be tested | Persian, Arabic and mixed-BiDi *content* in fixtures, and complete `fa` and `ar` packs with their own goldens (P5) |
| R11 | **Licensing combination** | Porting Web K CSS (GPL-3.0-only) into an "or-later" codebase misstates the license | Declare the combined work GPL-3.0-only from P1 (D6) |
| R12 | **No behavioral test net** | 9 unit tests and no E2E: regressions invisible until manual review | P2 builds the oracle before any deletion |
| R13 | **Upstream trackability** | Web A keeps moving. Every gratuitous rewrite, rename or move turns a future upstream diff into a conflict, until syncing stops being practical | Low drift is an invariant (§6.1): additions live in their own modules, upstream files change only at narrow seams, paths stay 1:1 through P6, and Web K craft stays in its own layer (P7). `npm run sync:upstream` reports drift, fails on an unmapped missing file, and three-way merges a newer Web A commit; `UPSTREAM.md` has the pins, maps and playbook |
| R14 | **Breadth without coverage** | Keeping every surface means any capability the fixtures don't exercise rots silently: it still type-checks but no longer renders or works | The memory adapter implements every capability; G-CAP fails if a manifest capability lacks a visual state and an E2E script |
| R15 | **Leaky generalization** | Renaming Premium → tiers or Stars → credits while keeping Telegram-only assumptions (one currency, a fixed tier count, server-made promo videos) bakes them into the public contract | Generalize the data model first (plans list, currency descriptor, adapter media refs), then the vocabulary; review each port against two hypothetical backends before freezing it |

---

## 6. Target architecture

### 6.1 Principles

- **Keep Web A's mechanics; replace its vocabulary.** Scheduling, rendering, RPC, caching and media streaming survive unchanged. Names, payloads and policies change.
- **Two contracts, one anti-corruption layer.** An internal *Engine RPC* (UI ↔ runtime) that is free to evolve with the UI, and a public *Adapter Protocol* (runtime ↔ adapter) that is small, semver'd and conformance-tested. The *Engine Runtime* in the worker translates between them.
- **Maximalist and non-opinionated.** The engine never decides which features a downstream project may have. Every Web A surface stays, made protocol-neutral and gated by the manifest. UI code is removed only when it has no coherent protocol-agnostic meaning; when only its binding is proprietary, the binding goes and the screen stays behind a capability.
- **Low drift from upstream.** Laleo's own code (`src/runtime`, `packages/`, capability gates, brand config, asset packs) is isolated in its own modules. A file that came from Web A changes only at a narrow seam: a `selectCapability` gate, a neutral prop, an adapter-provided string or value. It is not reorganized, renamed or restyled for taste, keeps its upstream path, and keeps upstream's names even where the adapter contract uses neutral ones.
- **Protocol code never runs on the main thread** by default. DOM-only needs go through an explicit bridge. The one engine-owned exception is the WebRTC call engine (§6.9).
- **Capabilities, not flags.** The UI renders what the adapter's manifest declares. Nothing is gated on `isPremium` or `appConfig`. A capability that is off costs nothing at runtime: its bundle is never loaded (§6.15).
- **Ownership split.** The engine owns IDs, ordering, the optimistic lifecycle, caching, the media cache, i18n, theming and routing. The adapter owns transport, auth/crypto, protocol semantics, native IDs and media bytes.

### 6.2 Layering

```
MAIN THREAD                                         RUNTIME WORKER (master tab)
┌──────────────────────────────┐                    ┌─────────────────────────────────────────────┐
│ UI   components/** (pruned)  │   EngineMethods    │ RPC server (generalized worker.ts)           │
│ Store teactn GlobalState     │ ◀─── internal ───▶ │ ┌─ Engine Runtime ────────────────────────┐ │
│ actions → callApi()          │   EngineUpdate     │ │ PeerIdentityIndex   MessageOrderIndex    │ │
│ selectCapability/Limit       │                    │ │ Outbox              MediaRefRegistry     │ │
│ deep-link router (native ids)│                    │ │ Normalizer (Protocol* → Api*)  Sync      │ │
└──────────────▲───────────────┘                    │ │ Capabilities  Storage  MainThreadBridge  │ │
               │ bridge: WebAuthn, RTCPeerConnection│ └───────────────────┬─────────────────────┘ │
               └────────────────────────────────────│   @laleo/protocol   │  public, semver         │
                                                    │ ┌───────────────────▼─────────────────────┐ │
                                                    │ │ host adapter: memory | websocket | …     │ │
                                                    │ └─────────────────────────────────────────┘ │
                                                    └─────────────────────────────────────────────┘
SERVICE WORKER (laleo/service-worker): manifest-driven asset cache, range streaming via runtime
```

The update path is: adapter `ctx.emit()` → runtime normalizer (identity, ordering, dedupe, referential completeness) → `ApiUpdate`s batched at tick end → the existing `apiUpdaters`, unchanged.

### 6.3 The internal contract: `EngineMethods`

An explicit interface owned by the engine (`src/api/engine/methods.ts`). It starts as the signatures the retained features already call, so UI and store code don't change in P3. In P4 its Telegram-specific methods give way to neutral ones as surfaces are generalized. It is not public and carries no semver promise. Its shape is constrained by C14: `(payload, onProgress?)`, structured-clone-safe.

### 6.4 The public contract: `@laleo/protocol` (v0 sketch, names illustrative)

The sketch below is the original plan. `packages/protocol/src` is the contract itself (version 0.4.0); where they differ, the package is right.

```ts
export interface LaleoAdapter {
  readonly manifest: AdapterManifest;
  start(ctx: AdapterContext): Promise<void>;           // restore session, connect, begin emitting
  stop(reason: 'logout' | 'shutdown' | 'reelection'): Promise<void>; // idempotent
  auth: AuthPort;                                       // §6.8; headless adapters report 'ready' at once
  peers: PeersPort;
  chats: ChatsPort;
  messages: MessagesPort;
  media: MediaPort;
  // Optional ports; each must match a declared capability (§6.9)
  reactions?: ReactionsPort; typing?: TypingPort; search?: SearchPort; threads?: ThreadsPort;
  forums?: ForumsPort; folders?: FoldersPort; polls?: PollsPort; stickers?: StickersPort;
  contacts?: ContactsPort; push?: PushPort; stories?: StoriesPort; calls?: CallsPort;
  tiers?: TiersPort; credits?: CreditsPort; gifts?: GiftsPort; boosts?: BoostsPort;
  payments?: PaymentsPort; wallet?: WalletPort; miniApps?: MiniAppsPort; widgets?: WidgetsPort;
  articles?: ArticlesPort; statistics?: StatisticsPort; business?: BusinessPort;
  sponsored?: SponsoredPort; ai?: AiPort; translation?: TranslationPort;
}

export interface AdapterContext {
  emit(update: ProtocolUpdate | ProtocolUpdate[]): void; // runtime batches at tick end
  storage: NamespacedStore;          // worker IDB, encrypted by the passcode DEK when enabled
  bridge: MainThreadBridge;          // DOM-only APIs, explicit and typed
  clock: { setServerOffset(seconds: number): void }; // feeds getServerTime()
  log: Logger;
  signal: AbortSignal;               // aborted on stop()
}

export type PeerKind = 'user' | 'group' | 'channel';
export type PeerRef = { kind: PeerKind; id: string };   // protocol-native; adapters never see engine IDs
export type MessageRef = { chat: PeerRef; id: string };
export type MediaRef = string;                         // opaque, adapter-defined

export interface MessagesPort {
  history(q: {
    chat: PeerRef; thread?: MessageRef;
    anchor: 'latest' | MessageRef | { date: number };
    direction: 'older' | 'newer' | 'around';
    limit: number; signal: AbortSignal;
  }): Promise<Page<ProtocolMessage>>;                 // a Page carries the peers it references
  byIds(chat: PeerRef, ids: string[]): Promise<Page<ProtocolMessage>>;
  send(req: { chat: PeerRef; clientId: string; draft: Draft; replyTo?: MessageRef }): Promise<ProtocolMessage>;
  edit?(ref: MessageRef, draft: Draft): Promise<ProtocolMessage>;
  delete?(refs: MessageRef[], scope: 'self' | 'everyone'): Promise<void>;
  markRead(chat: PeerRef, upTo: MessageRef, thread?: MessageRef): Promise<void>;
}

export interface MediaPort {
  fetch(ref: MediaRef, opts: {
    variant?: string; range?: { start: number; end: number };
    onProgress?: (loaded: number, total?: number) => void; signal: AbortSignal;
  }): Promise<{ data: ArrayBuffer; mimeType: string; totalSize?: number }>;
  upload(file: Blob, opts: { onProgress?: (loaded: number, total: number) => void; signal: AbortSignal }): Promise<MediaRef>;
}

export type ProtocolUpdate =
  | { type: 'auth'; state: 'unauthorized' | 'authorizing' | 'ready' | 'loggedOut'; step?: AuthStep; error?: ProtocolError }
  | { type: 'connection'; state: 'connecting' | 'syncing' | 'ready' | 'offline' }
  | { type: 'message.upsert'; message: ProtocolMessage; clientId?: string }  // clientId acks an optimistic send
  | { type: 'message.delete'; refs: MessageRef[] }
  | { type: 'chat.upsert'; chat: ProtocolChat } | { type: 'chat.remove'; chat: PeerRef }
  | { type: 'chat.invalidate'; chat: PeerRef }        // gap detected: engine refetches the window
  | { type: 'user.upsert'; user: ProtocolUser }
  | { type: 'presence'; user: PeerRef; status: Presence }
  | { type: 'typing'; chat: PeerRef; user: PeerRef; action: TypingAction }
  | { type: 'read'; chat: PeerRef; box: 'inbox' | 'outbox'; upTo: MessageRef; unreadCount?: number }
  | { type: 'reactions'; message: MessageRef; reactions: ReactionSummary };

export interface AdapterManifest {
  protocol: string;                         // 'memory' | 'websocket' | 'matrix' | …
  protocolVersion: string;                  // Laleo protocol semver the adapter targets
  ordering: 'sequence' | 'timestamp' | 'timeline';
  capabilities: Capabilities;               // §6.9: auth, messaging, social, real-time, monetization …
  limits: Limits;                           // per tier when `tiers` is on: { messageLength: { base, [tierId] } }
  links?: LinkResolverSpec;                 // replaces RE_TME_LINK / tg:// handling
}
```

- **Rich text** reuses Web A's entity model (bold, italic, code, pre, link, mention, spoiler, blockquote, custom emoji). It is already protocol-neutral.
- **Errors** are normalized as `ProtocolError { code: 'NETWORK' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND' | 'RATE_LIMITED' | 'INVALID' | 'UNSUPPORTED' | 'INTERNAL'; retryAfter?; message }`. The engine maps codes to lang keys.
- **Versioning:** the runtime negotiates `protocolVersion`, and `@laleo/protocol/testkit` runs a conformance suite against any adapter.

### 6.5 Engine Runtime services (worker)

| Service | Responsibility | Origin |
| --- | --- | --- |
| RPC server | Batching, transferables, progress callbacks, cancellation, ping/health check | Generalized `worker/worker.ts` + `connector.ts` |
| `PeerIdentityIndex` | `PeerRef` ↔ engine peer ID | New (§6.6) |
| `MessageOrderIndex` | Native message ID ↔ engine ordinal, per chat | New (§6.6) |
| `Outbox` | Optimistic local messages, local IDs, retries, `clientId` reconciliation, send succeeded/failed | Lifted from `api/gramjs` |
| `MediaRefRegistry` | Engine media hash ↔ (`MediaRef`, variant); range parts for the SW; dedupe and abort | Replaces `localDb` + `downloadMedia` |
| Normalizer | `Protocol*` → `Api*`; guarantees every referenced peer is present | Generic heir of `apiBuilders` |
| Capabilities | Manifest → `global.capabilities` and limits | Replaces `appConfig`, premium limits |
| Sync | Connection state, `chat.invalidate` → window refetch, reconnect policy | Replaces `updateManager` (pts/qts) |
| Auth | Adapter `AuthStep` ↔ Web A's auth state machine and screens | Replaces `api/gramjs/methods/auth.ts` |
| Storage | Namespaced IDB for adapter and runtime, DEK-encrypted under passcode | Replaces DC-key `sessions.ts` |
| Bridge | Typed main-thread calls (WebAuthn, popups, call-engine signaling relay) | Pattern from passkeys/calls |

### 6.6 Identity and ordering (the crux)

**Peers: surrogate numeric IDs, allocated by the runtime.** The engine keeps Web A's peer-ID algebra as an internal surrogate key: users > 0, basic groups < 0, channels < −10^12 (`CHANNEL_ID_BASE`). The runtime derives each engine ID from a hash of the native ID within the kind's range, probes on collision, and persists the small collision table. Engine IDs are therefore deterministic across reloads, tabs and (barring collisions) devices, and adapters never see them.

Why not opaque strings:
- `isUserId` (~95 sites) is a prefix test.
- `isChannelId` and `getRawPeerId` call `BigInt()` and throw on non-numeric input.
- `parseMessageKey` matches digits only.
- Avatar colors come from `getPeerIdDividend`.

Surrogate keys keep all of that correct with zero UI churn. The reverse map is stored on the entity (`nativeId`), so it is persisted atomically with the global cache (R3). URL routes and deep links use native IDs, translated on the main thread, so links stay portable.

**Messages: per-chat ordinals below 2^31.** `ApiMessage.id: number` stays. `MessageOrderIndex` assigns ordinals by `manifest.ordering`:
- `sequence`: the adapter supplies a native per-chat monotonic integer below 2^31, and ordinal = seq. Zero cost, and identical to Web A's own model (custom WebSocket backends).
- `timestamp` (e.g., Nostr): order is `(date, nativeId)`. Allocation uses gaps: a stride at the edges, midpoints for inserts, and time-interpolated placement for disjoint windows such as jump-to-date and search hits.
- `timeline` (e.g., Matrix): order comes from page relations (before/after an anchor), with the same allocator.

When a gap runs out, the index rebases the affected window and emits one atomic `remapMessageIds` update. It rewrites IDs in viewport, listed, pinned and read-cursor state in the same tick, and the MessageList anchor is remapped in the same frame.

The ceiling exists because of R1 (local-ID precision) and C4 (anchor selectors). Fractional local IDs and every bit of viewport math then keep working unchanged. Property tests cover random insert and backfill sequences: order preserved, ordinals unique, local IDs precise.

*Rejected alternative:* opaque string message IDs with a separate sort key. It is cleaner on paper, but it rewrites the most perf-sensitive, least-tested code in the app (MessageList, viewport, anchoring, cache) for no user-visible gain. The surrogate approach puts the complexity into a pure, property-testable worker module instead.

### 6.7 Media

Entities carry a `MediaRef` plus variant hints. The hash builders (today's `getMediaHash` family) emit `m:<encodedRef>[?v=<variant>]`, and that hash keeps keying the memory cache, the Cache API and the `/progressive/` SW route. File-reference repair and the GramJS `localDb` disappear; refreshing a stale ref is the adapter's concern. Cache names are account-scoped and brand-prefixed.

### 6.8 Auth and session

Every Web A auth screen stays, with identical layout and motion: phone number (with country picker), verification code, password/2FA, registration, QR login and passkey. They lose their Telegram branding, domains and MTProto logic and are driven by the `auth` capability.

```ts
interface AuthCapability {
  methods: Array<'phone' | 'qr' | 'passkey' | 'username' | 'email'>;  // entry points on the first screen
  phone?: { countries: 'bundled' | 'adapter'; codeChannels: Array<'sms' | 'app' | 'call' | 'email'> };
  password?: { hint?: true; recovery?: 'email' };                   // the 2FA step
  registration?: { fields: Array<'firstName' | 'lastName' | 'photo'>; termsUrl?: string };
  qr?: { refreshSeconds: number };                                  // the payload is any string the adapter emits
  passkey?: true;                                                   // WebAuthn ceremony runs on the main thread
  headless?: true;                                                  // host authenticates; no screens are shown
}

type AuthStep =
  | { kind: 'phone' }
  | { kind: 'code'; channel: 'sms' | 'app' | 'call' | 'email'; length?: number; resendAfter?: number }
  | { kind: 'password'; hint?: string }
  | { kind: 'registration'; terms?: FormattedText }
  | { kind: 'qr'; payload: string; expiresAt: number }
  | { kind: 'passkey'; options: PublicKeyCredentialRequestOptionsJSON };

interface AuthPort {
  start(method: AuthMethod): Promise<void>;
  submitPhone(phone: string): Promise<void>;
  submitCode(code: string): Promise<void>;
  submitPassword(password: string): Promise<void>;   // KDF and SRP-style proofs are the adapter's concern
  submitRegistration(profile: { firstName: string; lastName?: string; photo?: Blob }): Promise<void>;
  submitPasskey(credential: AuthenticationResponseJSON): Promise<void>;
  logOut(): Promise<void>;
}
```

The runtime maps `AuthStep` onto Web A's existing auth state machine (`authorizationStateWait*`), so `App.tsx` and the `Auth*` screens keep their structure. Changes inside them:
- The QR screen renders whatever payload string the adapter gives it; the centre logo comes from the brand pack.
- The country list is bundled data by default, or adapter-provided.
- The passkey screen gets its credential through the bridge.

Headless mode skips the screens entirely. Session secrets live in the adapter's `ctx.storage`. Excised: DC auth keys, web-login handoff, websync, test-DC switching. The passcode lock and DEK vault stay as engine features and encrypt both the global cache and adapter storage.

### 6.9 Capability manifest: every surface kept and gated

The manifest is the only source of capabilities, limits and tiers. `selectCapability(global, key)` gates entry points. Limits reach the UI as a projection: the runtime builds the app config and the per-tier limits from `manifest.limits` (`src/runtime/capabilities.ts`), and components keep reading `global.appConfig`, `selectCurrentLimit` and `selectIsCurrentUserPremium` as Web A does, which keeps more than two hundred upstream call sites unchanged. Without `tiers` nothing is locked behind one. A capability that is absent hides its entry points, never loads its bundle (§6.15) and makes the runtime reject calls to its port.

| Surface family | Capability key → port | Generalization (what changes, what stays) |
| --- | --- | --- |
| Auth | `auth` → `AuthPort` | §6.8 |
| Handles | `manifest.handles` (`pattern`, lengths, `hasDomainHandles`, `marketUrl`) | A peer has any number of plain (`@name`) and domain (`name@example.org`, `example.org`) handles. A domain handle carries its verification state, method and domain. The backend's pattern replaces Telegram's username rule; collectible handles and numbers show what `PeersPort.collectible` knows |
| Core messaging | `edit`, `delete`, `replies`, `forwards`, `pins`, `scheduled`, `drafts`, `readReceipts`, `typing`, `presence`, `search`, `media` | Already neutral; limits move to the manifest |
| Peer kinds | `groups`, `channels` (signatures, discussions, join requests), `forums` (topics, tabs) | Admin rights and banned-rights models stay; the adapter maps its own roles onto them |
| Social | `reactions`, `polls`, `stickers`, `customEmoji`, `folders`, `contacts`, `business` (quick replies, hours, greetings) | Sticker and emoji sets become adapter-provided packs |
| Stories | `stories` → `StoriesPort` (`posting`, `privacy`, `reactions`, `albums`, `stealthMode`, `maxDurationSec`) | Viewer, ribbon, composer and stats stay; story IDs use the same ordinal scheme as messages |
| Calls | `calls` → `CallsPort` (`oneToOne{video}`, `group{maxParticipants, video, screenShare, streams}`) | The WebRTC call engine stays on the main thread as engine code (today's `lib/vibecalls` placement). The adapter carries only signaling: offers, answers, ICE, participants. Telegram's signaling and e2e key exchange are excised |
| Tiers (ex-Premium) | `tiers` → `TiersPort` (plans, features, badge, per-tier limits) | Upsell modals, feature carousel and badges stay; plan list, feature copy and promo media come from the adapter instead of hardcoded `PREMIUM_*` sections |
| Credits (ex-Stars) | `credits` → `CreditsPort` (currency descriptor, balance, top-up, transactions, paid media/messages/reactions) | One generic in-app currency with an adapter-defined code, symbol and icon; no XTR or ⭐ assumptions |
| Gifts and collectibles | `gifts` → `GiftsPort` (catalog, send, upgrade, resale, collections) | Fragment marketplace links excised; collectible usernames fold in here |
| Boosts | `boosts` → `BoostsPort` (supporter levels, perks, giveaways) | Neutral "supporter level" vocabulary |
| Payments | `payments` → `PaymentsPort` (checkout of a plan, credits, a gift or a message; card tokenization) | A checkout offers any mix of settlement options: a balance, a payment request from any wallet, a card, or the provider's own page |
| Wallet | `wallet` → `WalletPort` (assets, balances, history, parse, quote, send, receive), with optional parts: `hasRecoveryPhrase`, `backup`, `keyRotation`, `multiWallet`, `collectibles`, `profileCard`, `profileBalance`, `topUp`, `privateMemos`, `fiatCurrencies`, `uriSchemes` | Any asset with `bigint` minor units and its own precision, on three rails: addresses, invoices and bearer tokens. A simple adapter implements balances and payments; one with self-custody adds the key parts and gets every screen. Derivation, signing and address formats stay in the adapter |
| Bots and Mini Apps | `bots`, `miniApps` → `MiniAppsPort` | The iframe host UI stays; the bridge becomes a Laleo-defined postMessage protocol (no `Telegram.WebApp` global) |
| Widgets | `widgets` → `WidgetsPort` | The QuickJS sandbox stays (vendored, MIT; see its `NOTICE.md`) |
| Articles (ex-Instant View) | `articles` → `ArticlesPort` | The page-block model is already neutral |
| Statistics | `statistics` → `StatisticsPort` | Chart data comes from the adapter; `lovely-chart` stays |
| Sponsored | `sponsored` → `SponsoredPort` | Promoted-content slot, off by default; view reporting is the adapter's concern |
| AI and translation | `ai`, `translation` | Compose tones and summaries come from the adapter; the fastText detector becomes an optional asset pack (§6.14) |
| Account state | `restrictions` (frozen account, age gate) | Moderation surfaces stay, driven by adapter flags |
| Special chats | `selfChat`, `systemNotifications` | Replace hardcoded Telegram peer IDs (`SERVICE_NOTIFICATIONS_USER_ID`, …) |
| Links | `links` → resolver spec | Internal-link UX stays (open by handle, invite links, message links); `t.me`/`tg://` patterns become adapter-declared |

Removed outright is only UI with no protocol-neutral meaning, such as Fragment purchase links and the Telegram web-version switcher. Each removal is listed in its P4 wave's change log.

### 6.10 Localization and assets

Language packs become engine assets: `.strings` per locale, lazy-loaded, cached, with **zero network calls to any third-party server**. `fetchLangPack` and `fetchLanguage` leave the protocol; an adapter sends texts of its own, such as plan names, in the user's language. English, Persian and Arabic are first-class from P5:
- Each locale pack declares `dir: 'rtl' | 'ltr'`, plural rules (Arabic needs zero/one/two/few/many/other; Persian one/other) and digit preference (Persian ۰–۹, Arabic ٠–٩, or Latin), so `lang.number` and dates format natively.
- Web A's existing RTL machinery (direction switching, mirrored layout, BiDi isolation in message text) is kept and covered by G-VIS in both `fa` and `ar`.
- Font fallback stays per script: Vazirmatn for Persian, plus a bundled open Arabic face (license-checked in G-LEGAL).

Upstream `fallback.strings` (English) is the only redistributable string source, so the `fa` and `ar` packs are Laleo's own translations of it. `npm run check:lang` keeps them complete. The layout as a whole stays left-to-right, as in Web A: the chat list is on the left in every language, while rows, menus, settings and dialogs mirror.

### 6.11 Multitab and persistence

The master-tab election model stays; it is already protocol-agnostic. The adapter runs only in the master's worker, under a Web Lock, and its persistent truth lives in `ctx.storage` (R4). The `localDb` mirror shrinks to runtime index snapshots. Cached state is migrated from version to version since 1.0 (D9). Backends whose ordinals can move (`timestamp`, `timeline`) keep the order index in the runtime's own IndexedDB store, next to the cached messages that use its ordinals.

### 6.12 Packaging and distribution

```
packages/                       npm workspaces
  engine/                       laleo: interface, store, runtime and service worker
    src/, public/               Web A's folders, with its layout inside
    brand/                      names, colors, icons, storage prefixes, link schemes, asset packs
    entries/                    what the package exports; imports from `src/`, never the other way around
  protocol/                     @laleo/protocol: the contract and its conformance suite; no DOM, no dependencies
  vite-plugin/                  @laleo/vite: page, brand, asset packs and service worker of a host project
  adapter-memory/               @laleo/adapter-memory: a deterministic backend with every port
  adapter-websocket/            @laleo/adapter-websocket: the common ports over a network, with a Node server
  emoji-noto/                   @laleo/emoji-noto
  language-detector-fasttext/   @laleo/language-detector-fasttext
apps/web/                       the app of this repository: its page, its worker and the test fixture
apps/standalone/                the worker of the static build
apps/desktop/                   the Tauri template
examples/                       host projects, which the package test installs the tarballs into
```

```js
// The page
import { mount } from 'laleo';

void mount({
  createRuntimeWorker: (name) => new Worker(new URL('./backend.js', import.meta.url), { name, type: 'module' }),
  serviceWorkerUrl: '/laleo-sw.js', // `@laleo/vite` fills it in
});

// backend.js: a worker of the host, so that the host bundles its own protocol code
import { serveRuntime } from 'laleo/runtime';
import { createMyAdapter } from './myAdapter.js';

serveRuntime(() => createMyAdapter({ url: 'wss://…' }));
```

A worker that belongs to the host is the only way under a strict Content Security Policy to bring the host's protocol code into the runtime: no remote imports, no `eval`.

The engine is published already built. Its chunks, workers, fonts and media stay the files they are, `@laleo/vite` serves them from `laleo/` of the host's site, and the host bundles only its own worker. That keeps the host's build fast, and the host's bundler cannot break what the end-to-end tests have checked. Brand and artwork are applied without building the engine again, because the brand is a module of its own and artwork is replaced file by file.

Embedding is stated honestly (C15): one engine per document. "A widget inside someone else's page" or multiple instances means an iframe, as in `examples/embed`. Shadow-DOM embedding is not a v1 goal. `npm run build:standalone` writes a static folder for users without a bundler, whose adapter is a worker script named in the page.

### 6.13 Brand centralization

`packages/engine/brand/brand.config.ts` is the single source for: product name and title, PWA manifest, theme colors, icon set, storage/cache/IDB/BroadcastChannel prefixes, deep-link scheme, CSP fragments and package scope. Vite plugins and the runtime read it. `npm run brand:apply` writes the name, colors and icons into the files that cannot, such as the desktop template and the app icons, and `npm run check:brand` fails when a copy is out of step. A host project overrides the brand through `@laleo/vite`.

### 6.15 Bundle boundaries and tree-shaking

Web A already splits code with `loadBundle(Bundles.*)` (Auth, Main, Extra, Calls, Stars, Editor, Wallet). Laleo turns that into one lazy bundle per capability family (auth, calls, stories, monetization, wallet, mini apps, widgets, statistics, articles, …), keyed by manifest capability. A capability absent from the manifest never loads its bundle. A second, compile-time opt-out (`features: { wallet: false }`) was planned and is superseded: the engine ships built, so a host cannot eliminate code from it, and a family that is off costs disk space and no download.

G-SIZE tracks each family's chunk separately, so the cost of every surface stays visible (P4 as built has the recorded sizes).

### 6.14 Licensing and attribution

These are engineering recommendations, not legal advice. Get a legal review before the first public release (gate G-LEGAL).

- **License of the combined work:** declare `GPL-3.0-only`. Web A's "or later" lets recipients elect v3, and the Web K material requires v3-only. Put an SPDX header in every new or ported file.
- **NOTICE:** attribution to Web A (Alexander Zinchuk and contributors) and Web K (Eduard Kuzmenko and contributors) with pinned SHAs. Add a GPLv3 §5(a) statement of modification with dates, and a third-party table (from Web A's README plus replaced assets).
- **Trademarks:** "Telegram" may appear only as nominative attribution ("derived from Telegram Web A") in NOTICE/README/UPSTREAM. Never in UI, package names, metadata or icons.
- **Replace, don't rename:**
  - Apple emoji images
  - Telegram mascot and branded animations: `src/assets/tgs/**`, `tgs-previews`, `monkey.svg`
  - Premium art in `src/assets/premium/**`
  - Logos, favicons and PWA icons; payment-network logos
  - `cocoon.avif` and `nojs.mp4`
  - Sounds of unverified provenance
- **Kept, with care:**
  - The fastText language-ID model (CC BY-SA 3.0) becomes an optional asset pack for the `translation` capability, with attribution. Its compatibility with distributing a GPL bundle is flagged for the legal review, so it stays out of the default bundle until cleared.
  - The vendored widget sandbox (`telegram-air/widget-sandbox` plus the TelegramMessenger QuickJS fork, both MIT) keeps its `NOTICE.md` and license table.
- **Pluggable asset packs:** emoji, sticker previews, mascot animations, sounds and icons load through an asset-pack interface. Laleo ships cleanly licensed defaults, and hosts can swap in their own.

---

## 7. Phased execution plan

### 7.1 Gate catalogue

| Gate | What | Active from |
| --- | --- | --- |
| G-TS | `tsc` (app + workspaces) + ESLint, zero errors | P1 |
| G-CSS | Stylelint, zero errors | P1 |
| G-BUILD | Production build; preview boots with no console errors | P1 |
| G-UNIT | Vitest (with `tests/init.ts` restored) | P1 |
| G-SIZE | Bundle stats vs committed baseline; initial chunk must not grow | P1 |
| G-VIS | Playwright screenshots vs golden: ~40 states × light/dark × desktop/mobile × LTR/RTL; zero unexpected diffs | P2 |
| G-E2E | Scripts: scroll 1,000 messages up/down with anchor stability, jump to reply/date, optimistic send/edit/delete, album send, media viewer + progressive video seek, composer formatting/mentions/emoji, spoiler reveal, sticker playback, RTL/BiDi rendering, multitab master hand-off, passcode lock | P2 |
| G-PERF | CDP traces on the fixed fixture: p95 frame time during scroll ≤ baseline + 5%; long tasks ≤ baseline; time to first chat list; heap after scroll | P2 |
| G-GRAPH | Dependency rules: runtime ↛ `global/` or `components/`; UI ↛ runtime internals; nothing → `lib/gramjs` or `lib/ton` (P4+) | P3 |
| G-CONF | `@laleo/protocol` conformance suite against every shipped adapter | P3 |
| G-CAP | Capability coverage: every manifest capability has at least one G-VIS state and one G-E2E script running with it on, plus a check that its entry points vanish when it is off | P3 |
| G-BRAND | Denylist scan over source, asset metadata, built output and source maps, with an explicit allowlist (NOTICE, UPSTREAM.md) | P5 |
| G-LEGAL | Dependency and asset license inventory; NOTICE complete; SPDX headers present | P5 |
| G-PKG | `npm pack` → install into a clean example host → mount → E2E smoke. `npm run test:package` runs it and fails when a tarball holds a test, golden, fixture, source or source map | P6 |

Every phase ends green on every gate active by then. Intended visual changes (P4 removals, P5 brand, P7 craft) are re-baselined only through a reviewed diff list.

### 7.2 Phases

**P1 — Foundation and baseline (no product change)**
- *Scope:*
  - Bootstrap the Laleo repo as the single rolling root commit on `main`, starting from a clean import of Web A `4566a14` without `dist/` (D1, §9). Drop the scripts and workflow that commit or publish builds. Declare `GPL-3.0-only` (D6).
  - Restore `tests/init.ts`; build with placeholder API credentials.
  - Commit the bundle-size baseline and the single workflow in `.github/workflows/`: a verify job, then a deploy job gated on `main`. Add `npm run verify` and `npm run rotate:workflow` (§9).
  - Add `UPSTREAM.md` (pins, porting policy), an initial `NOTICE` and the `brand/` module (used only by new code).
  - Scaffold empty workspaces for `packages/protocol` and `packages/adapter-memory`.
- *Invariants:* zero changes under `src/`.
- *Exit:* G-TS, G-CSS, G-BUILD, G-UNIT green; G-SIZE baseline recorded; `npm run verify`, the build and `npm run check:size` green on a clean clone; the history checks of §9 pass.

**P2 — Fixture-driven UI at the existing seam, plus the golden oracle**
- *Scope:*
  - Add a `fixture` worker entry that implements the ~60 core-path methods with today's signatures, returning `Api*` objects from a seeded world. Methods covered: init/ready, chats, messages, users, media with ranges, send/edit/delete, read, reactions, typing, sticker sets and custom emoji for rendering coverage.
  - Drive updates from a scripted timeline. Unimplemented methods resolve `undefined` (a path the UI already handles) and are logged.
  - Select it with `APP_ENV=fixture` through a build alias.
  - Fixture world: 200 chats; a 5,000-message chat with albums, replies, forwards, long text, code and spoilers; Persian, Arabic and mixed-BiDi chats; Lottie and WebM stickers; voice; streaming video.
  - Because every surface is kept, the fixtures also reach:
    - The logged-out path through each auth screen (phone, code, password, registration, QR, passkey).
    - Groups, channels and forum topics.
    - Stories.
    - 1:1 and group call UI, with synthetic `MediaStream`s from canvas or oscillator.
    - Premium, Stars, gifts and boosts modals, payments checkout and the wallet.
    - Mini-app host and widgets.
    - Statistics and articles.
  - Then capture the golden G-VIS, G-E2E and G-PERF baselines.
- *Invariants:* UI and store code untouched; only the worker entry and build alias are new.
- *Exit:* the app reaches the main screen without Telegram. Two consecutive baseline runs agree within thresholds (a flake budget).
- *Risk:* fixture media must be synthesized (ffmpeg, our own Lottie), never Telegram stickers.
- *As built (2026-11-21):*
  - **Seam:** `plugins/fixtureApi.ts` redirects only the worker's `../methods/init` import to `src/api/fixture/init.ts`. Fixture builds also load a page clock (`fixture-clock.js`) that starts at the fixture instant and advances in real time, matching the worker's timeline. Fixture mode is the build flag `LALEO_FIXTURE=1`, not an `APP_ENV`, so goldens and perf use genuine production behavior.
  - **Control:** tests use a `BroadcastChannel` to trigger scripted events (typing, incoming message, incoming call) and to read the list of UI-called methods the fixture lacks; that list is the coverage gap for P3's memory adapter.
  - **Goldens:** goldens are labelled with the renderer's platform because fonts differ per OS. The committed set is macOS (81 images across four layouts). CI asserts behavior with `--ignore-snapshots` until Linux goldens are recorded through Playwright's container image (`tests/e2e/README.md`).
  - **Masks:** only self-animating surfaces (Lottie, video, scripted modal headers) are masked, and a guard fails any golden that is more than a third mask.
  - **Perf:** p95 frame time, long tasks and time to the first chat list, against a per-machine baseline (`baselines/perf-<platform>-<arch>.json`), run in isolation.
  - **Known gaps:**
    - Cold-start URL-hash chat links don't select the chat.
    - The mobile outgoing-call path is untested.
    - The sticker picker has no golden; it never holds a stable frame.
    - Calls stop at UI states with synthetic local media, with no remote stream.
  - **Hermetic runs:** they show the UI still calls Telegram websync endpoints (`t.me`, `telegram.me`, `telegram.dog`) after login, which P4 removes.

**P3 — Adapter protocol and engine runtime (seam inversion)**
- *Scope:*
  - `@laleo/protocol` v0 and the `EngineMethods` interface; `callApi` is retyped against it.
  - The Engine Runtime (§6.5). Lift the Outbox and local IDs out of `api/gramjs`.
  - Fix C13: worker imports of `global/helpers` move into shared pure modules, and the `api/types` → `global/types` cycle is broken.
  - Port the fixture world onto `@laleo/adapter-memory`, implementing every capability in §6.9, and route the app through runtime + memory adapter.
  - Property tests for the identity, order and outbox modules; conformance testkit v0.
- *Invariants:* G-VIS shows zero unexpected diffs vs P2; G-PERF within budget.
- *Exit:* all gates through G-CAP. GramJS is still in the tree but unreachable from the build graph (verified by bundle analysis).
- *Risks:* R2, R4, R5, C14.

- *As built (2026-11-22):*
  - **Contract:** `@laleo/protocol` 0.1.0 defines the adapter (manifest, required auth/account/peers/chats/messages/media ports, ten capability ports), protocol entities with native ids, the update union, `ProtocolError` and a conformance kit (`@laleo/protocol/testkit`). History is read in `older`/`newer` windows; the runtime builds the UI's offset windows from one or two of them. `EngineMethods` (`src/api/engine/methods.ts`) is the explicit internal contract: the 543 methods the UI calls, generated once from the old signatures with GramJS types replaced, and maintained by hand from now on.
  - **Runtime:** `src/runtime` holds the worker entry, RPC server, identity index (numeric native ids map to themselves, others hash into a reserved range, persisted in the worker's IndexedDB), media registry, ordinal index, outbox (`buildLocalMessage` lifted from `api/gramjs`; a send settles exactly once on the `send` result or its echo), normalizers, capability-derived config, auth bridge and update translator. A capability the manifest leaves out hides its data (stories, plans, presence, typing, reactions) and its port is never called.
  - **Ordering (D3):** the runtime accepts `sequence` adapters. `OrdinalTimeline` implements the gap allocator for `timestamp` and `timeline` ordering with property tests, but the runtime refuses those modes until protocol references carry what it needs to place unseen messages, together with the first adapter that uses them.
  - **Memory adapter:** the Phase 2 fixture world now lives in `packages/adapter-memory` as protocol data. A temporary equivalence test compared every fixture method with the runtime path before `src/api/fixture` was removed; the results matched except for the intended changes below and the ids of two chat avatars, which now hash (their images are unchanged). All builds use it; `LALEO_FIXTURE=1` only pins its clock and world and opens the test control channel.
  - **C13:** worker code no longer imports `global/`; `getEmojiOnlyCountForMessage` moved to `util/emoji`, and `ApiNotification` and the payment states left `api/types`, which breaks the `api/types` → `global/types` cycle.
  - **Gates:** G-GRAPH (`npm run check:graph`, dependency-cruiser) enforces the module boundaries and that no build entry reaches GramJS. G-CONF runs the conformance kit against the memory adapter. G-CAP (`npm run check:capabilities`) requires an on test for each of the 17 declared capabilities and an off test for stories, folders, tiers, presence and typing; ten capabilities wait for their P4 wave to tie their entry points to the manifest. Bundle analysis: no GramJS in any production chunk; the runtime worker is 808 KB (218 KB gzipped) smaller; the initial payload is within the size tolerance (+298 gzip bytes, re-baselined).
  - **Reviewed visual changes:** messages are forwardable unless the backend says otherwise and emoji-only messages get their large rendering, as Web A does with a real server; the Phase 2 fixture had omitted both. Six goldens changed (`chat-long` in all layouts, `chat-channel` on mobile). New goldens: a basic group chat, contacts and active sessions.
  - **Fixes found on the way:** the folder-manager hooks missed a result published between render and subscription, leaving the chat list on its spinner about once in ten cold starts; streaming media requests carry the full `/progressive/<hash>` URL, which the Phase 2 fixture never matched, so story videos did not stream.
  - **Perf:** p95 frame time and long tasks equal Phase 2. Startup is now the fastest of three cold starts (816 ms against Phase 2's single 834 ms sample), because the folder manager's 500 ms throttle makes single samples bimodal (`FRICTION_LOG.md`).
  - **Left for P4:** method coverage beyond the 86 the runtime answers (the rest resolve `undefined`, as before), the main-thread bridge (passkeys, calls), `remapMessageIds`, websync, and the API-credential check in `vite.config.ts`.

**P4 — Protocol excision and capability generalization**

Nothing user-facing is deleted for being Telegram-shaped (§6.1). P4 removes proprietary bindings and turns every surface into a neutral, capability-gated module.

- *4a, excise the protocol layer:*
  - Delete `src/lib/gramjs`, `src/api/gramjs`, the TL tooling (`gramjs:tl`, `tl:rehash`, `hljs-tl`) and the MTProto crypto deps.
  - Delete DC/session code, websync, the web-login handoff, `TEST_SESSION`, beacon/telemetry plumbing and Telegram endpoints and domains.
  - Remove the `accessHash` and `isMin` fields and the API-credential requirement in `vite.config.ts`.
- *4b, generalization waves.* Each wave:
  1. Generalizes the data model first (R15), then renames the vocabulary.
  2. Adds the protocol port and manifest key, and moves the family behind its lazy bundle (§6.15).
  3. Implements the capability in `@laleo/adapter-memory`, then passes all gates, G-CAP included.

  The waves:
  - **W1 identity and access:** all auth flows on `AuthPort` (§6.8), passkeys via the bridge, multi-account, special peers → `selfChat`/`systemNotifications`, `t.me`/`tg://` → adapter-declared link resolvers.
  - **W2 social:** groups, channels, forums/topics, stories, polls, reactions, stickers/custom-emoji packs, business, bots and mini apps (Laleo bridge protocol), widgets, articles, statistics, AI and translation.
  - **W3 real-time:** the call engine stays on the main thread; signaling moves to `CallsPort`; Telegram's signaling (`sctpSignaling`, `phoneCallState`) and e2e handshake are excised.
  - **W4 monetization primitives:**
    - Premium → `tiers`; Stars → `credits`; boosts → supporter levels; paid reactions, messages and media → `credits`.
    - Gifts and collectibles; payments checkout, with provider calls moved behind `PaymentsPort`.
    - Wallet on a neutral asset model, excising `lib/ton`, TON Connect and wallet schemes; sponsored content.
    - Fragment links removed.
  - **W5 server config:** `appConfig`/limits/`isPremium` → manifest; fetched langpacks → bundled assets.
  - Then reset the cache version and drop the upstream migrations (D9).
- *Invariants:* every surface stays reachable with its capability on; pixel-identical except for vocabulary in copy, and every such diff is reviewed; low drift (§6.1): `npm run sync:upstream` reports no unmapped missing file.
- *Exit:*
  - All gates; G-GRAPH forbids GramJS and `lib/ton`.
  - A scripted check finds no orphan lang keys or icons.
  - Per-family chunk sizes are recorded.
  - A change log lists every UI removal with its reason.
- *Risks:* R9, R14, R15.

- *As built (2026-12-28):*
  - **4a, protocol excision:**
    - Removed `src/lib/gramjs`, `src/api/gramjs`, the `gramjs:tl` and `tl:rehash` scripts, and the MTProto crypto dependencies (`@cryptography/aes`, `async-mutex`, `@noble/ciphers`).
    - Removed the `lib/ton` modules that only GramJS used: TON Connect, signing, wallet contracts and the activity stream. The address, mnemonic and cell helpers the wallet UI uses remain for W4.
    - Sessions store the adapter's opaque token per account slot (`ApiSessionData = { token, isTest? }`), replacing data-center keys, temporary auth keys and the legacy `user_auth`/`dcN_auth_key` layout. The push registration of other accounts carries the same token.
    - Removed the web-login handoff (`#tgWebAuth…` links and their shared-worker relay), websync, the TEST_SESSION import, `statisticsDcId` and `streamDcId`, and the API-credential requirement in `vite.config.ts`. The CSP no longer lists Telegram hosts.
    - Removed the read-metrics and music-listen reports, which only fed Telegram's analytics; the message bubble no longer observes its own visibility for them.
    - Removed `accessHash` from every type and call, and `isMin` from users and chats. Poll results, topics and call participants keep `isMin`, which there means a partial update. Picker-assembled sticker sets (recent, favorite, top and similar) are recognized by id (`getIsLocalSymbolSet`) instead of by an empty access hash.
    - `EngineMethods`: 543 → 536 methods.
    - Kept, against the original 4a list: `hljs-tl`, the TL syntax highlighting for code blocks, which is a UI feature rather than protocol tooling.
  - **W1, identity and access:**
    - **Capabilities in the UI:** the runtime sends `updateCapabilities` before sign-in. `global.capabilities` (cached) holds a flag per capability, the auth methods and the link space; `selectCapability` and `selectIsAuthMethodAvailable` gate entry points. Off-gated in W1: the Saved Messages menu entry and shortcut (`selfChat`), and the Active Sessions row, its search entries and `tg://settings/devices` links (`sessions`). Without `selfChat` the memory adapter has no chat with the current user.
    - **Auth:** the QR code encodes the adapter's payload as is. The phone and QR screens offer each other only when the adapter lists both methods. A passkey is an offer on the first screen, not a step: the adapter answers `auth.start('passkey')` with `passkey` options on an `auth` update, the UI runs the ceremony and `submitPasskey` completes it. The memory adapter offers a passkey, and the end-to-end suite signs in with Chromium's virtual authenticator.
    - **Account slots:** a fresh sign-in as a user already signed in on another slot raises `updateUserAlreadyAuthorized`, and the UI returns to that slot without storing the new session (tested through a passkey sign-in in slot 2). Test-server switching is gone: account records, push registrations, slot URLs and the auth screen no longer carry an `isTest` flag.
    - **Special peers:** `manifest.specialPeers` names the backend's system-notifications, replies, verification-codes and anonymous-forwards accounts. The identity index pins them to the engine ids the UI already treats specially and never gives those ids to any other user (property-tested).
    - **Links:** `manifest.links` declares the shareable link prefix and the hosts that open in place; every `t.me` link builder and parser reads them through `src/util/links.ts`. The memory adapter uses `https://laleo.test/`. The engine's internal `tg:` scheme (composer markup, settings links, in-app deep links) stays until the brand pass names it (P5).
    - **Protocol 0.2.0:** passkey offers, `specialPeers`, required `links`; the conformance kit checks the links and special peers.
  - **W2, social (capability gating):**
    - New Group and New Channel in the new-chat menu follow `groups` and `channels` (through `getCapabilitySelector` and `useSelector`); the Contacts menu entry follows `contacts`; the Stickers and GIFs tabs of the symbol menu follow `stickers` and `gifs`. Each has an off test next to its on test.
    - Full chat info reports `enabledReactions` when the backend has `reactions`. Without it the reaction picker of the message context menu never showed in groups or channels; it now does, and an on test and an off test cover it.
  - **W3, real-time (one-to-one calls):**
    - The WebRTC engine (`src/lib/vibecalls`) stays on the main thread. `CallsPort` gains `accept` and `signal`; the engine's signaling messages cross the runtime as JSON strings, and the other party's arrive as `call.signal` updates. Encrypting signaling and media keys is the backend's concern.
    - A call carries `iceServers` (`RTCIceServer` shape) instead of Telegram's relay `connections`, and `isPeerToPeerAllowed`; without peer-to-peer the engine uses TURN URLs only. Verification emoji come from the backend (`verificationEmojis`) when it has them.
    - Excised: the Diffie-Hellman exchange (`fetchDhConfig`, `requestPhoneCall`, `acceptPhoneCall`, `confirmPhoneCall`, `confirmCall`), key fingerprints and the emoji table, the worker-side call state with its encoded and drained signaling, the SCTP switch and call config, and the protocol-layer check. `EngineMethods`: 536 → 523.
    - Call buttons in the chat header, the voice-chat entries and the call-back button of call messages follow `calls`; an off test covers the header button. A new on test accepts an incoming call, which starts the engine and its signaling against the memory adapter.
    - The call window's round buttons are named after their captions, which also fixes an upstream accessibility gap (`UPSTREAM_CONTRIBUTIONS.md`).
    - Group calls keep Web A's model; their signaling to an SFU is not generalized yet (see the open list at the end of this section).
  - **W4, monetization primitives (first pass):**
    - The credits row in settings, its search entry and `tg://settings/stars` follow `credits`; with its off test, every capability the memory adapter declares now has an on test and an off test (G-CAP's pending list is empty).
    - Card checkout no longer calls a payment provider from the page: the card goes to the engine's `tokenizePaymentCard`, and the backend tokenizes it with its own provider. The Stripe and SmartGlocal requests, their error tables and the per-provider card state are gone (one `cardToken` remains). No protocol port carries payments yet, so the runtime does not answer `tokenizePaymentCard`.
    - TON Connect is excised: its link and deep-link handling, connection and request screens, connected-apps list, request messages, the URL-auth wallet login, widget wallet calls (refused), its contract methods, state, updates and IndexedDB store, and the wallet-app schemes in the CSP.
    - Fragment links are excised: the username auction link, the "for sale on Fragment" buttons of gifts, the `+888` collectible-number lookup and the unused top-up URL. A wallet collectible's sale link is the backend's `marketUrl`.
    - `lib/ton` keeps only `address.ts`, the TON address codec the wallet uses; GramJS and TON Connect were its other users. The generic BIP-39 word list and phrase generation moved to `src/util/mnemonic`.
    - `EngineMethods`: 523 → 513.
  - **W4, monetization primitives (second pass), protocol 0.4.0 and 0.5.0:**
    - **Assets:** an amount is a `bigint` of minor units with an `AssetDescriptor` (id, symbol, decimals, optional unit, network, issuer or mint, fiat flag). Nothing assumes nine decimals or one currency. Fiat values are the adapter's.
    - **Wallet:** `WalletPort` covers addresses, invoices (fixed or any amount, with expiry) and bearer tokens. The adapter parses every pasted, scanned or clicked target, including names such as `name.eth`, quotes the fee, sends and claims. `manifest.capabilities.wallet.uriSchemes` declares the schemes whose links open the wallet.
    - **Optional wallet parts:** collectibles (any chain's items or the backend's own), moving items between the wallet and the gifts, recovery phrases, encrypted backup, key rotation, several wallets on one device, the profile card with its sticker editor, the profile balance, top-ups and private memos. All of Web A's screens for them are kept, the 3D emblem and the sticker-curl shaders included. The memory adapter plays each part, and each has an on test and an off test.
    - **Connected apps (protocol 0.5.0):** `wallet.connections` brings back Web A's connected-apps list, connection approval, request screens and request messages without any one protocol. The adapter opens the links its `uriSchemes` declare, reports the app and what it wants, and answers requests for payments (with the fee and a dry run) or signatures; a request may stay locked until the user enters the wallet's credentials. Two additions fit wallets such as Nostr Wallet Connect: a spending allowance the user approves once, and connection links the wallet makes itself.
    - **Checkout:** `PaymentsPort` settles plans, credit top-ups, gifts and paid messages through a balance, a payment request, a card or an external page.
    - **Handles:** plain and domain handles with verification state; `manifest.handles` holds their rules. The collectible handle and number screens are back, fed by `PeersPort.collectible`, with `marketUrl` where the backend sells handles.
    - `src/lib/ton` is gone and G-GRAPH forbids it. `EngineMethods` holds 513 methods.
  - **W5, server config, ordering and cache:**
    - **Config and limits** come from the manifest, projected into the app config (§6.9). Telegram's trusted hosts are gone; `manifest.links.trustedHosts` replaces them.
    - **Language packs** are bundled assets; nothing is fetched. `vite.config.ts` needs no credentials.
    - **Ordering:** `timestamp` and `timeline` backends work next to `sequence` ones. The runtime's order index places messages with gaps, and when a gap runs out it moves a chat's ordinals in one `remapMessageIds` update that rewrites every reference in the state; the message list keeps its anchor in the same frame. The order index is persisted per account. `tests/e2e/ordering.spec.ts` inserts late messages out of order, forces a renumbering, and checks the order, the scroll anchor, the elements' identity and a reload. Property tests cover the index.
    - **Search:** `search` → `SearchPort` finds a chat's messages by text and sender and lists its media, files, links, music, GIFs and voice messages. It feeds in-chat search and the profile tabs, which had been hidden since P3 because the runtime did not say whether a profile keeps stories.
    - **Cache (D9):** a global cache of any other version is discarded, and Web A's migrations are gone.
    - **Pruned:** four dead RPCs from `EngineMethods`, 155 lang keys and one icon that nothing uses. The orphan scan finds none left beyond the 59 keys and 8 icons that Web A does not use either, which stay for low drift.
  - **Per-family lazy chunks** (production build, bytes / gzip; `baselines/bundle-size.json` has every chunk). The initial load is 918,022 / 325,875, down from 941,506 / 332,614 before the second pass.

    | Chunk | Size | Loaded for |
    | --- | --- | --- |
    | main | 588,485 / 165,789 | The signed-in app |
    | auth | 3,826 / 1,737 | Sign-in screens |
    | extra | 1,246,380 / 372,260 | Settings, profiles, modals, stories and the media editor |
    | stars | 221,644 / 67,692 | Credits and gifts |
    | wallet | 264,355 / 97,041 | `wallet`, checkouts |
    | calls | 154,588 / 47,137 | `calls` |
    | editor | 20,198 / 7,840 | The rich text composer |
    | widget-sandbox, with its worker | 908,472 / 273,779 | Widgets |
    | LovelyChart | 52,753 / 17,338 | Statistics |
    | gpu | 57,181 / 17,506 | The wallet's emblem and card effects |
    | Engine runtime worker, with the memory adapter | 172,546 / 58,588 | Always, off the main thread |
  - **Known gaps, by the phase or wave that closes them:**
    - **Families without a port:** closed in P6, except the reserved surfaces listed there.
    - **Still Telegram's model:** channel earnings in TON, the resale and suggested-post prices with a TON option, and gift withdrawal, whose copy names Fragment. No capability turns them on. Gifts priced in anything but credits show no price in the gift catalog.
    - **Ordering limits:** only a chat's main thread is remapped. A crash between storing a remap and writing the UI cache reloads the chat from the backend.
  - **Change log (UI removed or changed):**

    | Wave | Change | Reason |
    | --- | --- | --- |
    | 4a | Experimental settings lose "Allow HTTP transport", "Force HTTP transport" and "Debug exported senders" | MTProto transport switches with no meaning for other backends |
    | 4a | The "invalid login link" notification is gone with the web-login handoff | Telegram's web-login links |
    | 4a | Mentions of a known user insert a mention entity in every case | The plain-text fallback depended on Telegram's access hash |
    | W1 | The QR code encodes the adapter's payload instead of `tg://login?token=…` (4 goldens re-recorded) | QR content belongs to the backend |
    | W1 | The QR and phone screens show "Log in with Passkey" when the backend offers it (8 goldens re-recorded) | Web A's passkey offer, now reachable |
    | W1 | Experimental settings lose "Login on test server"; the auth screen loses its test-server badge; the account menu loses its "T" marker; titles lose the `[T]` prefix | Telegram's test data centers |
    | W1 | Shareable links use the backend's prefix instead of `https://t.me/` | Adapter-declared link space |
    | W3 | Call verification emoji show only when the backend provides them | They came from Telegram's key exchange |
    | W3 | The "peer's app is incompatible" call notice no longer appears | It checked Telegram's call protocol layers |
    | W4 | The wallet's connected apps and requests name no protocol and list requests that wait for an answer; the wallet login step of site authorizations is gone and widget wallet calls are refused until their ports exist | TON Connect is a TON-specific protocol |
    | W4 | The gift "for sale on Fragment" buttons are gone; the note that a handle is for sale and the collectible handle and number screens link to the backend's own market | Fragment marketplace links |
    | W4 | Wallet screens say "address", "invoice" or "token" and show any asset with its own symbol and precision | One currency with nine decimals |
    | W4 | The wallet's per-device phrase vault, the "transactions under X are hidden" note and the pending-rotation warning at log-out are gone | Keys belong to the adapter; the rest was tied to TON's chain and dust rules |
    | W4 | Settings show a "Money" row when the backend has a wallet (4 goldens re-recorded) | The wallet is reachable |
    | W5 | Links to Telegram's own sites ask for confirmation like any other | The backend names its trusted hosts |
    | W5 | The media viewer's goldens show the Forward button (2 re-recorded) | Present since P3; the golden tolerance hid it |
    | W5 | Search buttons and the message-based profile tabs show only with `search` | New gate |

**P5 — Brand scrub and legal precision**
- *Scope:*
  - Brand config drives name, title, manifest, colors, icons, storage prefixes (`tt-*` → `laleo-*`), cache/IDB/channel names, link scheme and CSP.
  - Replace the assets listed in §6.14 through the asset-pack interface and swap the emoji set (D8), including the sprite pipeline.
  - Rewrite `fallback.strings`: remove brand mentions and dead keys, re-key `Telegram*` keys. Stand up the bundled i18n pipeline (§6.10) with first-class `en`, `fa` and `ar` packs, and G-VIS runs in all three.
  - Rebrand the Tauri shell as an optional `apps/desktop` template without Telegram's updater or signing (D11).
  - Remove `public/get`, `redirect.js`, `permanentWebVersion`, the Telegraph changelog and the old CHANGELOG.
  - Rewrite README, AGENTS.md and DESIGN.md for Laleo; finalize NOTICE.
- *Invariants:* layout and interaction identical; visual diffs limited to the reviewed brand-asset list; low drift: brand names come from the brand config and strings files, so components change only where they embed a name or asset, and visuals such as the wallet's 3D emblem swap through asset packs with their shaders intact.
- *Exit:* G-BRAND finds zero hits outside the allowlist, including in built output and source maps; G-LEGAL green.
- *As built:*
  - **Brand:** `brand/brand.config.ts` drives everything in §6.13, plus the addresses texts link to and the icons of venue types, which are off by default because they come from Foursquare. Texts hold placeholders (`%APP_NAME%`). Identifiers and language keys with a brand in them have neutral names, listed in `dev/upstreamNames.ts`, so that a sync renames upstream's side the same way.
  - **Assets:** Laleo's defaults replace the encumbered files in place, under upstream's names: Noto Color Emoji, and artwork drawn by code in `dev/artwork/` (mascot, animations, previews, illustrations, wallpaper, gem, digits font, sounds). Shaders, motion and layout code did not change. `brand/assets.config.ts` selects an emoji pack and overlays by path; `docs/ASSETS.md` has the inventory.
  - **Languages:** `en`, `fa` and `ar` are complete and load as separate chunks. Persian uses ۰–۹ and the Solar Hijri calendar, Arabic ٠–٩; Vazirmatn and Noto Sans Arabic are bundled. Numeric fields accept both kinds of digits. `src/styles/rtl.scss` holds the direction rules that Web A lacks for dialogs, settings texts and names in rows.
  - **fastText** is `packages/language-detector-fasttext`, outside the default build. A host connects it with the `createLanguageDetector` option of `mount`. Browsers with a `LanguageDetector` of their own detect languages without it.
  - **Desktop:** `apps/desktop` keeps the shell and drops the updater, signing, installer art and release workflow. Its README tells a product how to add them.
  - **G-BRAND** is `npm run check:brand`, over the source and, with directories as arguments, over a build and the sources inside its maps. The allowlist holds links to ported code, two dependencies kept by Web A's authors, the documents that credit upstream, and the vendored widget sandbox, whose interface (`openTelegramLink`, `t.me` hosts) existing widgets are written against.
  - **G-LEGAL** is `npm run check:legal`: licenses of all locked packages, `NOTICE.md` against `package.json`, `docs/ASSETS.md` against the files, and SPDX headers. For a build it checks that the license texts next to `index.html` cover every bundled package.
  - **G-VIS** runs in three languages: the states of `tests/e2e/rtl.spec.ts` in Persian and Arabic, in desktop light and mobile dark, next to the English goldens in all four layouts. It is a selection (chats, menus, profile, settings, sessions, wallet), not every English state.
  - **G-SIZE** measures gzip with `fflate`, so that every platform gets the same number; the baseline is recorded with it.
- *Known gaps:*
  - The calendar grid is Gregorian in every language. Its title names the same calendar, so the two agree, but Persian readers expect a Solar Hijri grid.
  - The widget sandbox opens links only on Telegram's hosts, because existing widgets are written against them; see the known gaps of P6.
- *Change log* (visible differences from P4):

    | What | Reason |
    | --- | --- |
    | Emoji, logo, icons, wallpaper, mascot, empty states, tier and credit art, gem and sounds look or sound different (goldens re-recorded) | Copyright or trademark of others |
    | Card fields show generic card pictures instead of the logos of payment networks | Trademarks |
    | Texts name the product of the brand config, or no product, where they named Telegram | Brand |
    | A venue on a map has a plain pin unless the brand config names an icon source | It loaded icons from Foursquare |
    | Folder badges, sliders, counters and calendar days use the digits of the language | Defect in Web A |
    | Keys wrap earlier in the list of keyboard shortcuts | Words broke in the middle |
    | The language list has English, Persian and Arabic | Only bundled packs |

**P6 — Remaining ports and library packaging**
- *Scope:*
  - Move the app into `packages/engine` as a pure move, so that the path map gains two rows and `npm run sync:upstream` keeps working. Nothing inside the upstream tree is reorganized for packaging.
  - Ports for the families P4 left without one, each with neutral data first, conformance checks, and on and off tests.
  - The packages, the standalone static distribution, example hosts, protocol documentation and a version policy.
  - A reference WebSocket adapter with a minimal Node server, proving a real network path: sign-in, live updates, reconnect, HTTP ranges.
- *Exit:* G-PKG; G-CONF for the memory and WebSocket adapters; every earlier gate.
- *As built (2026-12-28), protocol 0.6.0:*
  - **Move:** `src/` and `public/` of Web A are `packages/engine/src/` and `packages/engine/public/`, file for file. `apps/web` holds the page, the worker with the memory adapter and the test fixture, which used to sit inside the runtime.
  - **Host seam:** the engine no longer creates its own worker. `EngineHost` (`src/api/engine/host.ts`) gives it the runtime worker, the service worker's address, the address of its static files and an optional language detector. `apps/web`, `mount` and the static build are three hosts of the same engine.
  - **Ports:** the parts of `messaging` (edits, deletion, forwards, pins, drafts, scheduled messages, read receipts, links, previews), `management`, `topics`, `comments`, `polls`, `todos`, `chatList`, `profile`, `privacy`, `blocking`, `reporting`, `notifications`, `accountPassword`, `emojiStatus`, `bots`, `miniApps`, `widgets`, `groupCalls`, `articles`, `statistics`, `business`, `translation`, `summaries`, `transcription` and `assistant`, and more of `search`, `stickers`, `gifs`, `folders`, `contacts` and `sessions`. `CAPABILITY_MEMBERS` ties optional members of a port to parts of a capability, and the conformance suite and the runtime compare both directions.
  - **Coverage:** G-CAP counts 84 capabilities and parts, each with an on test and an off test. The runtime answers 327 of the 520 `EngineMethods`; the others belong to the reserved surfaces, or resolve `undefined` where the UI expects it.
  - **Plans:** a feature is locked behind a plan only when `tiers.features` names it (`selectHasTierFeature`); before, a backend with plans locked everything Web A sells.
  - **Reserved surfaces** stay in the code and hidden, with keys in `API_RESERVED_CAPABILITY_KEYS`: messages that delete themselves, sending as another peer, suggested posts, message effects, chats that forbid forwarding, public post search, contact notes, photos and birthdays, the profile's birthday, personal channel and main tab, folder tags and links, notices about contacts who joined, push notifications, per-session settings, paid messages and automatic archiving in privacy, account deletion, lists of passkeys and web sessions, wallpapers from the backend, boosts, giveaways, channel earnings, story albums and stealth mode, creating bots, bot previews and recommended channels. None is deleted; each needs a neutral port first.
  - **Packages:** `npm run build:packages` writes seven publishable packages to `release/`. `laleo` has the entries `.`, `./runtime`, `./service-worker`, `./brand` and `./styles.css`, and is published built (§6.12). The service worker caches by a list of files that the build writes, not by the form of their names (R8 closed).
  - **`@laleo/vite`** serves the engine, applies the host's brand to page and runtime, replaces artwork from asset packs, and writes the page's Content Security Policy, the service worker and the web app manifests.
  - **`@laleo/adapter-websocket`** and its server have no dependencies; the server implements WebSocket framing itself. The conformance suite runs against a live server. Further tests cover two people in a chat, a dropped connection with nothing lost or doubled, sessions, byte ranges and refused requests.
  - **G-PKG** is `npm run test:package`: it packs the seven packages, installs the tarballs into copies of `examples/` outside the repository, builds those, starts the installed `laleo-server` and drives two browsers through registration, messages, a photo, a streamed video, a lost connection and a reload. The workflow in `.github/workflows/` runs it.
  - **Documentation:** `docs/PROTOCOL.md` (guide and version policy), `docs/PROTOCOL_REFERENCE.md` and `docs/MINI_APPS.md`. The reference is written from the types by the TypeScript compiler, instead of TypeDoc, which would be a new dependency; `npm run check:docs` fails when it is out of date.
  - **Ordering by time, corrected:** opening a chat no longer renumbers it, because history before a known message takes full steps; a renumbering no longer overtakes answers of the worker that were built before it; and the list keeps loading after a sync that met a renumbering.
  - **Read marks:** a chat without unread messages counts as read up to its last one when the adapter gives no mark (`ReadState.lastReadInboxId` is optional). Before, such a chat showed "Unread Messages" above its first message and could open there.
  - **QR scanner:** the camera starts when the dialog has rendered its video element. Before, a camera that answered sooner was reported as missing.
  - **Lint memory:** ESLint loads the examples with the engine's TypeScript project, and `.npmrc` gives Node 6 GB. A lint without a cache needs between 3 and 4 GB, more than the default of Node on a small machine.
  - **Size:** the initial load is 312,759 bytes gzipped, 2,436 more than after P5. A comparison of the source maps shows 543 modules instead of 538. The five are new: the page's own script, the host, `useCapability`, `settingsCapabilities` and `protocolErrors`. No module that loaded on demand moved into it. The chunk that grew most is the runtime worker (+45,785), which answers more than twice as many methods.
  - **Not adopted:** changesets, because the repository keeps one rolling commit; a release raises the version everywhere, builds the packages and publishes them by hand.
- *Known gaps:*
  - Nothing is published on npm yet. That needs the owner's account.
  - Signing in to sites with the wallet from a chat, and wallet calls from widgets, stay refused; `wallet.connections` covers other ways to connect an app.
  - `AdapterContext.bridge` has no methods yet; passkey sign-in goes through the `auth` update instead.
  - The WebSocket adapter covers the common ports, not all; the memory adapter covers all. Its server is for development only.
- *Change log* (visible differences from P5):

    | What | Reason |
    | --- | --- |
    | Menus, buttons and settings of the new families show only with their capability | New gates |
    | The main menu, the attach menu and the message menu show more entries with the memory adapter | Their ports work now |
    | The transcribe button and the send button of the attachment dialog have names for screen readers | Defects in Web A |

**P7 — Web K craft pass**
- *Scope:* study-and-port, CSS only (plus minimal markup hooks):
  - Bubble geometry and tails, group radii, service-message pills, media corner radii.
  - Open and appear transitions; transform/opacity only, per `stylelint-high-performance-animation`.
  - Mobile-native touches: overscroll, tap highlight, ripples, safe areas.
- **Isolation:** Web K craft lives in its own stylesheets, or in blocks marked with their source and reference commit, layered over Web A's. Web A's rules are overridden, not rewritten, so its stylesheet updates keep applying.
- Each port is its own change, with before/after screenshots, a perf trace, `DESIGN.md` token updates and SPDX plus an attribution comment.
- *Exit:* each visual diff approved; G-PERF shows no regression; RTL mirroring verified (tails flip).
- *As built (2026-12-29), protocol 0.7.0:*
  - **Where it is:** `packages/engine/src/styles/webk/`, imported once after Web A's styles. Its rules win by specificity, because the styles of components load later. The one hook in upstream markup is the class `service-pill` on single-line service messages, whose own class is hashed.
  - **Bubbles:** 2 px between bubbles of one sender and 6 px after the last one, instead of 6 and 10 (7 on phones); inner corners of 5 px outside iOS; the band behind a chosen message ends halfway to its neighbors. A new bubble grows out of its own side.
  - **Service pills:** dates, the unread mark and service messages have Web K's wider padding, which gives the marks above and below Arabic letters room. A service text of several lines keeps Web A's shape, because its background is drawn line by line.
  - **Touch:** a pressed link lights up in its own color, with a plate around each of its lines. On touch screens the wave of a pressed button starts at the size of a fingertip and takes 400 ms instead of 700.
  - **Compared and left as in Web A,** because it is equal or better there: the tail (the same curve in both), corners of media, menus and their transitions, overscroll, safe areas and the tap highlight. The scale of a pressed album item needs new markup.
  - **Demo:** the production build is an interactive demo. A first visit starts inside the app, signed in to `@laleo/adapter-memory`, with a tour in three languages open or on top of the list. People in it answer. Whoever logs out finds the test values and a way back next to the sign-in screens (`apps/web/demo/`). The workflow in `.github/workflows/` publishes it to GitHub Pages from every push to `main` that passes.
  - **`npm run test:site`** serves `dist` below a path like GitHub Pages does, and visits it: first visit, chat with an answer, service worker scope, offline start, logging out and in, links to chats. It fails on any missing file, error, or request outside the path.
  - **Tests on Linux:** the phone layouts reported the platform of the machine that ran them, so the app took them for a Mac on macOS and for Android on Linux, where Enter adds a line and a tap opens the message menu. They now always report Android, like the phone they describe, and the tests send and open menus the way a phone does.
  - **Captions:** media sent without a caption carries no text, and an empty text from a backend counts as none. Such messages said that the app does not support them.
  - **Size:** the initial load is 313,223 bytes gzipped, 464 more than after P6: the styles above and the start of the demo. The sign-in card and the tour load on demand.
  - **Pictures:** `npm run assets:showcase` draws the pictures of the README from the demo into `docs/showcase/`. No package contains them.
- *Change log* (visible differences from P6):

    | What | Reason |
    | --- | --- |
    | Bubbles of one sender stand closer, with tighter inner corners; date labels and service messages are roomier | Web K craft |
    | A pressed link has a plate instead of only an underline | Web K craft |
    | Phone layouts of the goldens look as on Android (font, transitions) | They reported the platform of the test machine |
    | The first unread message opens below the header, not under it | Defect in Web A |
    | The memory adapter's world has a tour channel, friendlier names and new sample videos | Demo |

**P8 — 1.0 hardening**
- Accessibility audit: keyboard navigation and screen-reader labels.
- Perf budgets enforced in CI.
- Turn on the cache-migration policy.
- A full upstream sync by the playbook in `UPSTREAM.md`, as proof that it stays practical.
- Security review: CSP, SW, adapter isolation.
- Public docs.
- *As built (2026-12-29), protocol 1.0.0:*
  - **Sync:** Web A moved by 181 commits, `4566a14` (13.0.3) to `5ccf8da` (13.0.9): 1,285 files outside the excised paths, +80,660 and −24,915 lines, among them a new design, a news feed, new story tools and staking. The first run of the tool left 149 files with conflicts. It now renames upstream's side before it compares, merges lists of imports name by name and leaves generated files to their generators: the same sync has 1,133 of 1,253 files without hand work and takes 4 seconds instead of 2 minutes. `UPSTREAM.md` has the playbook as it was followed and what the sync cost.
  - **Web K:** of the 388 commits since the last pin, those that touch the three stylesheets P7 took details from change comments and drop unused rules, and none of the details; only the pin moved.
  - **Surfaces:** every control that reached a method without an answer was followed to its button. 26 parts got a port and tests with and without them: jumping to a date, auto-delete, sending as another peer, protected chats, titles of members, posts of public channels, removing reactions, folder tags, notes, a birthday, a channel and music on the profile, the order of handles, the recovery address of the password, web sessions, options of a session, account deletion, stealth mode, wallpapers, recommended channels, gifts to refuse and others. The rest is behind reserved keys (`API_RESERVED_CAPABILITY_KEYS`), so no button leads nowhere.
  - **Paid plans** lock what the backend lists in `tiers.features` and nothing else. About twenty places asked only whether the user has a plan, and so locked features on a backend that never sold them.
  - **Keyboard and screen readers:** buttons, rows, tabs, folders and menus answer Enter and Space; dialogs keep the focus and give it back; the focus is visible while someone moves with Tab (`packages/engine/src/styles/focus.scss`). Every test fails on a control without a name (`tests/e2e/support/accessibility.ts`), and `keyboard.spec.ts` runs in English, Persian and Arabic.
  - **Startup:** the first chat list no longer waits for a throttle. It shows after 0.16 to 0.18 seconds instead of 0.65 in most starts.
  - **Cache:** migrations are on. Both caches start at version 2, with the steps in `src/global/cacheMigrations.ts` (D9).
  - **Security:** the policy of the page, the service worker, the isolation of the adapter and of widgets were reviewed; `README.md` describes them. The hosts of links in widgets come from the brand. After an update the app starts offline from its second start on, like after the first installation.
  - **Size:** the initial load is 316,202 bytes gzipped, 2,979 more than after P7, for the previews of rich messages, the news feed, story drafts and the upload queue of stories. The sync first added 13,766 bytes: the queue brought the drawing code of the media editor along, which now loads when a video is exported.
  - **Goldens:** one set for all systems, drawn by the browser of Playwright's container image (`npm run test:goldens`), instead of one set per system. A golden may differ in 100 pixels, not 2,000.
  - **Speed budgets** run in the workflow. Counted work (function calls, layouts, layers) has strict budgets for each system, and the budgets for times grow with how slow the machine is (`tests/e2e/README.md`).
- *Change log* (visible differences from P7):

    | What | Reason |
    | --- | --- |
    | The design of Web A 13.0.9: floating panels, new headers, menus and settings | Upstream sync |
    | Collectible gifts cannot be sold or bought with an offer on a blockchain | Upstream's new screens for it settle only through Telegram's own TON contract. Trading belongs in `GiftsPort`; until it has a part for it, those screens (about 1,450 lines) are not taken over. They are the only new surface left out |
    | Buttons of features the backend lacks are gone | They did nothing |
    | Controls have names, a visible focus and keyboard access | Defects in Web A |
    | A chat in another language is offered for translation by default | Defect in Web A |
    | Signing in after a log-out from Settings starts on the chat list | Race in Web A |
    | The account menu shows the picture of an account also when it loads slowly | Race in Web A |
    | A password filled in right as its screen appears enables the button | Race in Web A |
    | The window of a call fills a phone's screen and shows all five buttons; "Decline" was outside | Defect in Web A |


---

## 8. Decisions (locked 2026-11-21)

| ID | Decision | Locked outcome | Status |
| --- | --- | --- | --- |
| D1 | Repo bootstrap and history | A clean import of Web A `4566a14` without `dist/` or build artifacts, kept as a single rolling root commit on `main` that every change amends (§9). Provenance, SHAs, copyright and the modification log live in `NOTICE.md` and `UPSTREAM.md`; `LICENSE` stays the verbatim GPLv3 text, as the license requires | **Changed** (was a full-history fork) |
| D2 | Peer identity | Runtime surrogate numeric IDs, hash-allocated (§6.6) | Approved |
| D3 | Message identity | `MessageOrderIndex` ordinals below 2^31 with three ordering modes (§6.6) | Approved |
| D4 | Adapter placement | Adapters run in the worker, with `MainThreadBridge` for DOM-only APIs. Clarified: the WebRTC call engine is engine code on the main thread, and adapters supply only signaling through `CallsPort` | **Clarified** (calls kept) |
| D5 | Feature scope | Maximalist: every Web A surface kept and capability-gated (§6.9), Stories and Calls included. Only proprietary bindings and brand assets are excised | **Changed** (was cut Stories/Calls) |
| D6 | License of the combined work | `GPL-3.0-only` from P1 | Approved |
| D7 | License of `@laleo/protocol` | GPL-3.0-only. Legal review before 1.0 may revisit for adoption | Approved |
| D8 | Emoji set | Noto Color Emoji (Apache-2.0) as the default pack, delivered through the pluggable asset-pack interface alongside mascot, sticker-preview and sound packs | **Clarified** (packs generalized) |
| D9 | Cache policy | Before 1.0: version bump = reset, no migrations. From 1.0 on: every incompatible change of a cached type comes with a migration step, and only a cache without a chain of steps to the current version is discarded (`src/global/cacheMigrations.ts`, rule in `CODESTYLE.md`) | Migrations on since P8 |
| D10 | New dev dependencies | Playwright, fast-check, dependency-cruiser | Approved |
| D11 | Tauri desktop shell | The desktop-shell integration (window controls, titlebar, notifications behind `IS_TAURI`) is a UI surface, so it stays. The Tauri app becomes an optional rebranded `apps/desktop` template without Telegram's updater or signing (P5/P6) | **Changed** (was remove) |
| D13 | Relation to upstream | Laleo tracks Web A continuously: low drift and 1:1 paths are invariants, and syncs follow the playbook in `UPSTREAM.md` | Added 2026-12-28 |
| D12 | Auth model | All Web A auth screens kept and driven by the `auth` capability (§6.8); headless mode kept as an option | **Changed** (was headless + generic step UI) |

---

## 9. Repository and history policy

These rules override any default behavior of tools used on the repository. `AGENTS.md` carries the operational version.

- **Single rolling commit.** `main` holds exactly one root commit with the latest state. Every change amends it; there are no phase or feature branches. If `main` ever holds more than one commit, it is rebuilt as an orphan.
- **Change history:** because git history is a single commit, the modification log in `NOTICE.md` is the change record, which also satisfies GPLv3 §5(a).
- **One identity:** author and committer of every commit are `Noormohammadiazad <Noormohammadiazad@users.noreply.github.com>`.
- **No automated tools or assistant attribution** in commit messages, trailers, pull requests, branch names, comments, docs or changelogs.
- **One workflow under a rotating name.** `.github/workflows/` holds exactly one file with the full pipeline: a verify job, the end-to-end tests split over several machines, then a deploy job gated on `main`. `npm run rotate:workflow` renames it to `<slug of its name:>-<UTC date>-<UTC time>.yml`, strictly later than the current name, without touching its contents. It refuses to run when the directory holds zero or several files. Docs and code refer to "the workflow in `.github/workflows/`", never to its file name.
- **`npm run verify`** runs type-checks, ESLint, Stylelint, unit tests and the workflow-name check. CI adds the production build and the bundle-size gate.
- **Deploy** publishes the demo to GitHub Pages after every push to `main` that passes all checks. A fork opts in with the repository variable `LALEO_DEPLOY_PAGES` (`docs/HOSTING.md`). A build carries its license texts, so it can be published as it is.
- **Push sequence:** rotate the workflow, verify, amend, check the history invariants (one identity line, no attribution text, no `refs/original/*` or backup refs, workflow shown as renamed), `git push --force-with-lease origin main`, then expire the reflog and prune.

---

## Appendix A — Feature disposition

| Disposition | Features |
| --- | --- |
| **Keep (always on)** | Chat list, folders, archive; message list (virtualization, albums, replies, forwards, pinned, service messages); composer (Tiptap rich text, mentions, emoji, attachments, voice recording, drafts); media viewer; audio player; spoilers; theming and wallpapers; settings; passcode lock; multitab; multi-account; keyboard shortcuts; local notifications; PWA; desktop-shell affordances |
| **Keep, capability-gated** | Auth (phone, code, password/2FA, registration, QR, passkey, headless); groups, channels, forums/topics; reactions; polls/todo; stickers and custom emoji; GIF search; read receipts, typing, presence; edit/delete windows; scheduled messages; contacts; global search; push; Stories; 1:1 and group calls; bots and mini apps; widgets; articles (ex-Instant View); statistics; business; AI compose; translation; sponsored content; account restrictions |
| **Keep, generalized vocabulary** | Premium → tiers; Stars → credits; boosts → supporter levels; gifts and collectibles; paid reactions, messages and media → credits; payments checkout; wallet (neutral asset model) |
| **Excise (bindings, not UI)** | GramJS, MTProto, TL schema and tooling, MTProto crypto deps, DC sessions, websync, web-login handoff, `lib/ton` and TON Connect, wallet deep-link schemes, Fragment links, Telegram call signaling and e2e handshake, payment-provider calls in client code, Telegram endpoints, domains, CSP entries and telemetry, Telegram brand assets, the web-version switcher |
