# @laleo/emoji-noto

[Noto Color Emoji](https://github.com/googlefonts/noto-emoji) as an emoji pack for Laleo, and the default one. `packages/engine/brand/assets.config.ts` picks the pack an app is built with; [docs/ASSETS.md](../../docs/ASSETS.md) describes how to make another.

- `src/index.ts` exports `CODES`, every emoji of the pack as hyphenated lowercase code points, and `readImage(size, code)`: a 64 px PNG for `small`, an SVG for `big`. It runs in Node while the app is built, so none of it reaches the browser except the images.
- `emoji-data.json` holds names, keywords and categories for the emoji picker.
- `images/` holds what the two npm packages below lack: large flags and the newest emoji.

## Licenses

| Part | License |
|---|---|
| The code in `src/` | GPL-3.0-only |
| Small images, from `emoji-datasource-google`, and large images, from `@iconify-json/noto` | [Apache-2.0](https://github.com/googlefonts/noto-emoji/blob/main/LICENSE), © Google LLC |
| `images/`, rendered from the Noto Color Emoji font | [OFL-1.1](https://github.com/googlefonts/noto-emoji/blob/main/fonts/LICENSE), © Google LLC and the Noto Emoji authors |
| `emoji-data.json`, derived from [emoji-data](https://github.com/iamcal/emoji-data) | MIT, © Cal Henderson |
