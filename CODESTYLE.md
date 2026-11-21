# Code style

Follow nearby code and the repository's ESLint and Stylelint configurations; the rules below capture project-specific conventions and review feedback. Paths that start with `src/` are inside `packages/engine/`.

## Code conventions

- Name component and class files in PascalCase after the component or class, and hook and utility files in camelCase. Tests and CSS modules keep their subject's base name (`Foo.test.tsx`, `Foo.module.scss`). Do not use kebab-case or snake_case in application source filenames; `index` entrypoints and the leading underscore of Sass partials are fine, and `src/lib/`, generated, and vendored files keep their own conventions.
- Functions and methods start with an imperative verb; `callback` is an exception. Use camelCase for acronyms (`parseJson`, `isUiReady`).
- Boolean names use `is`, `has`, `are` (for plurals), `should`, `can`, or `will`; the argument `force` is an exception.
- Optional boolean arguments and props default to `undefined`. Use a negative prop such as `noAvatar` for opt-out behavior. Preserve intentionally `undefined` or `false` prop values instead of adding defaults.
- Allowed abbreviations: `e` for events, `err` for errors, `cb` for callbacks; single-letter names are allowed in one-line lambdas.
- Hoist reused static constants to module scope with `UPPER_SNAKE_CASE`. Do not inline magic numbers inside functions, except 0 and 1.
- Prefer function declarations, except where arrow functions bind `this`; order functions by call hierarchy, with high-level functions first. Follow the component signature convention below for components.
- Prefer early returns. Check required arguments at the call site instead of making them optional solely to guard inside the callee.
- Cache a pure function's result when using it more than once in the same scope.
- When a value is guaranteed at runtime but TypeScript cannot infer it, use `!` instead of a guard that silently skips work. Avoid unnecessary `as` casts; prefer `satisfies` where appropriate.
- Use `undefined`, not `null`.
- Compare with server dates (message dates, expiries, `validUntil`) through `getServerTime()` from `src/util/serverTime.ts`, not `Date.now()`: the device clock can be off. Use `Date.now()` or `performance.now()` only for local durations.
- Avoid conditional object spreads: use `{ field: condition ? value : undefined }` so TypeScript checks the field against the target type.
- Write no comment by default. Add one only where a reader who knows this codebase would otherwise change the code wrongly: a constraint from outside it (browser behavior, server limits, protocol), an ordering or timing requirement, or a deliberate choice that looks like a mistake. Keep it to one line where possible.
- Do not comment what a name already says (variables, refs, state, props), what the following lines do, why a fix or review finding was needed (that goes in the PR), or behavior a test pins down.
- Start comments with a capital letter, wrap code entities in backticks, and omit the trailing period for single-sentence comments; punctuate each sentence in multi-sentence comments.
- Docs and comments assert current behavior in the present tense. Keep bug/change history and comparisons to prior code in Git history. Comparisons with hypothetical alternatives are fine when they explain the current design.

## Teact components

- Import built-in hooks from `src/lib/teact/teact.ts`; do not import `react`. React types are globally available in the `React` namespace.
- Type props on the component parameter instead of using `FC`. Migrate existing `FC` signatures in components you change.
- Use `OwnProps` for parent props and `StateProps` for `withGlobal` props; omit unused types. Put handlers and functions last in prop types.
- If used, `getActions()` is the first statement in the component. Call `useLang()` near the top.
- Prefer `useLastCallback` for stable callbacks with the latest scope. Use `useCallback` when a render function needs memoization.
- Prefer `useFlag` for simple toggles; use `useState` when setting a boolean from another variable. Avoid adding `useEffect` when existing hooks or direct callbacks suffice.
- Wrap components with `memo` when their props can remain stable. Skip wrappers with frequently changing `children` and primitives such as `ListItem`, `Button`, and `MenuItem`.
- Do not pass freshly allocated objects or arrays to memoized components. Use `useMemo` only for loops/expensive work or complex values passed to memoized children.
- Use the shared `Icon` component; available names are in `src/types/icons/index.ts`.
- Give icons placed inline with text the `in-text-icon` class, so they align with the text.

## Global state

- Prefer a component's existing `withGlobal`. If it is absent and a simple selector suffices, use `useSelector`. Use `getGlobal` only inside callbacks for one-off, non-reactive reads.
- Annotate `withGlobal`'s mapping function with `Complete<StateProps>` so every state prop is returned. Wrap connected components in `memo` when their props can remain stable.
- Selectors are pure and preserve object/array identity. Keep caches out of selectors: move a computation that needs one into a memoized helper under `src/global/helpers/`. Avoid loops and new objects or arrays in `withGlobal` mappings. For list computations, use `useShallowSelector` and perform the computation in `useMemo`.
- Put state selection/update logic longer than one line in the appropriate selector/reducer under `src/global/`.
- Update state through actions: return state from synchronous handlers or use `setGlobal`. Sync handlers return `ActionReturnType`; async handlers return `Promise<void>`. Actions under `src/global/actions/ui/` are synchronous.
- Update `src/global/types/actions.ts` when adding or removing an action.
- Pass `tabId` when calling an action or selector that accepts it. UI component calls may omit it because they receive it automatically.
- Store serializable data in global state: primitives and plain objects/arrays containing them, not class instances or functions.
- A cached type that changes incompatibly, including nested objects or a new required `GlobalState` section, needs a migration: raise `GLOBAL_STATE_CACHE_VERSION` or `SHARED_STATE_CACHE_VERSION` in `src/global/initialState.ts` and add the step from the previous version to `src/global/cacheMigrations.ts`. A cache without a chain of steps to the current version is discarded.

## Styles

- Use camelCase classes in SCSS modules, import them as `styles`, and combine classes with `src/util/buildClassName.ts`.
- Add styles to the stylesheet already imported by the component. Extract styles to files; use inline styles only for values that need them.
- Teact's `style` prop accepts strings, not objects. Use a template literal for dynamic styles, e.g. ``style={`transform: translateX(${value}%)`}``.
- Prefer `rem` measurements (`N px = N / 16 rem`), with exceptions only when needed.
- Give each styled element a class. Avoid broad, complex, and tag-based selectors; nest only for meaningful relationships such as `.parentModifier .child`.
- Use existing font-weight variables, such as `var(--font-weight-medium)` and `var(--font-weight-semibold)`; never numeric weights, `bold`, or custom values.
- Give every interactive element a hover style. Add a distinct pressed (`:active`) style only where the app has one for that kind of element: rows, list and menu items (a ripple, or a fill where the ripple is off), sliders, and drag handles. Small controls such as links, chips, badges, icons, and avatars react to hover only.

## Localization

- Use `lang()` for all user-facing text. In components, get it from `useLang()`.
- Before adding a key, search `src/assets/localization/fallback.strings` for matching wording. Reuse a key only in the same context: when the same text needs a different translation elsewhere, add a separate context-prefixed key, such as `AspectRatioFree` next to `QrFree`. Add new keys there without comments and, translated, to `fa.strings` and `ar.strings`, then run `npm run lang:ts`. English, Persian and Arabic are always complete; `npm run check:lang` compares their keys, variables and plural forms.
- Raise `LANG_PACK_VERSION` in `src/runtime/assets/langPacks.ts` when a `.strings` file changes, so that browsers replace the pack they have cached.
- Write Persian and Arabic as a native speaker would say it, not word by word. Prefer a sentence that does not start with a variable, since a Latin name at the start turns the line around.
- Show numbers with `lang.number`, and dates and prices with the shared formatters: digits, calendar and separators depend on the language. Rows, menus and dialogs get their direction from `lang.isRtl` or `src/styles/rtl.scss`; use logical properties (`margin-inline-start`) in new styles, and give a name or an amount that can be in another script `dir="auto"`.
- Keys use PascalCase without dots, short context prefixes, and roughly fewer than 30 characters. Plurals need `_one` and `_other` forms.
- Replacements are the second argument; plural selection is an option in the third. Include replacements when the plural string has variables: `lang('PluralKey', { count }, { pluralValue: count })`.
- Use `{ withNodes: true }` for JSX replacements and add `withMarkdown: true` for Markdown. Reuse `lang.number`, `lang.region`, and conjunction/disjunction helpers where appropriate.
- Outside components, prefer translation objects supported by actions, such as `showNotification({ key: 'LangKey' })`, over calling `getTranslationFn()`.

## Commits

The rules for commits are under "Repository history" in [AGENTS.md](AGENTS.md).
