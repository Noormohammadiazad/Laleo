# Assets

Where every picture, animation, sound and font of Laleo comes from, how to replace them, and how to draw them again.

## Replace them with your own

There are three ways, from the smallest change to the largest:

1. **Logo and colors.** Edit `packages/engine/brand/logo.svg` and `packages/engine/brand/brand.config.ts`, then run `npm run brand:apply`. It draws every app icon, favicon and tray icon from the logo and writes the name and colors where they are needed.
2. **An overlay.** Make a directory with `assets/` and `public/` inside and list it in `overlays` of `packages/engine/brand/assets.config.ts`. A file in it replaces the file with the same path in `packages/engine/src/assets/` or `packages/engine/public/`, both in the dev server and in the build. Only the files you want to change have to be there, and the last overlay wins. Sounds, animations, previews, illustrations the 3D gem of the wallet card (`assets/models/diamond/model.bin`) and the 3D star of the tiers and credits (`assets/models/star3d/`) are all replaced this way.
3. **An emoji pack.** An emoji pack is a module with `CODES`, the emoji it has as hyphenated lowercase code points, and `readImage(size, code)`, which returns a 64 px PNG for `small` and an SVG for `big`. Name yours in `emoji` of `packages/engine/brand/assets.config.ts`. [`packages/emoji-noto`](../packages/emoji-noto/README.md) is the default one.

An overlay cannot change what a file is: an animation stays a Lottie file (`.tgs`, gzipped), a sound stays an MP3. Keep the proportions of the picture you replace.

## Draw the defaults again

`npm run assets:build` writes the animations, their previews, the illustrations, the wallpaper pattern, the digits font, the 3D gem and the 3D star from the code in `dev/artwork/`. `npm run assets:media` synthesizes the sounds and the video for browsers without JavaScript; it needs `ffmpeg`. `npm run icons:build` packs `packages/engine/src/assets/font-icons/` into the icon font.

## Origin and license

`npm run check:legal` fails if a file is missing from this table or a row matches no file. The first column holds paths and glob patterns. "Laleo" means drawn for this project by the code in `dev/artwork/`, by `npm run brand:apply`, or by hand; no part is traced from another product's art. "Web A" is Telegram Web A, see [NOTICE.md](../NOTICE.md).

| Files | Origin | License |
| --- | --- | --- |
| `packages/engine/brand/logo.svg` | Laleo | GPL-3.0-only |
| `packages/engine/public/*.{png,ico,svg}` | Laleo | GPL-3.0-only |
| `packages/engine/public/*.{mp3,mp4}` | Laleo, synthesized | GPL-3.0-only |
| `packages/engine/src/assets/app-*.{svg,avif}`, `packages/engine/src/assets/aiProvider.avif`, `packages/engine/src/assets/broken-gift.svg`, `packages/engine/src/assets/monkey.svg`, `packages/engine/src/assets/pattern.svg`, `packages/engine/src/assets/wallet-qr-logo.svg` | Laleo | GPL-3.0-only |
| `packages/engine/src/assets/{mastercard,mir,visa,smartglocal-logo,stripe-logo}.svg` | Laleo; generic card pictures under Web A's file names | GPL-3.0-only |
| `packages/engine/src/assets/premium/*.{svg,webp}` | Laleo | GPL-3.0-only |
| `packages/engine/src/assets/tgs/**/*.tgs`, `packages/engine/src/assets/tgs-previews/**/*.{svg,avif,webp}` | Laleo | GPL-3.0-only |
| `packages/engine/src/assets/icons/gram/*`, `packages/engine/src/assets/icons/star/*` | Laleo | GPL-3.0-only |
| `packages/engine/src/assets/models/diamond/model.bin`, `packages/engine/src/assets/models/star3d/*` | Laleo | GPL-3.0-only |
| `packages/engine/src/assets/{attribute-mask,map-pin,media_navigation_next,media_navigation_previous,square,stars-bg,wallet-card-qr,wallet-key}.svg`, `packages/engine/src/assets/blank.png`, `packages/engine/src/assets/spoiler-dots-*.webp` | Web A | GPL-3.0-or-later |
| `packages/engine/src/assets/filters/*`, `packages/engine/src/assets/spoilers/*` | Web A | GPL-3.0-or-later |
| `packages/engine/src/assets/icons/qr.svg`, `packages/engine/src/assets/icons/forumTopic/*.svg` | Web A | GPL-3.0-or-later |
| `packages/engine/src/assets/font-icons/**/*.svg`, `packages/engine/src/styles/icons.woff2` | Web A, with the star, coin and send icons redrawn for Laleo. The marks in `device/` and `bitcoin.svg` belong to their owners and only name a device or an asset | GPL-3.0-or-later |
| `packages/engine/src/assets/fonts/KFO*.woff2` | Roboto 2.137, © 2011 Google Inc. | Apache-2.0 |
| `packages/engine/src/assets/fonts/Roboto-Condensed-Regular.woff2` | Roboto Condensed, © 2011 Google | Apache-2.0 |
| `packages/engine/src/assets/fonts/Chewy-Regular.woff2` | Chewy, © 2010 Font Diner, Inc DBA Sideshow | Apache-2.0 |
| `packages/engine/src/assets/fonts/CourierPrime-Bold.woff2` | Courier Prime, © 2015 The Courier Prime Project Authors | OFL-1.1 |
| `packages/engine/src/assets/fonts/FugazOne-Regular.woff2` | Fugaz One, © 2011 LatinoType Limitada, with Reserved Font Names "Fugaz" and "Fugaz One" | OFL-1.1 |
| `packages/engine/src/assets/fonts/Nunito-ExtraBold.woff2` | Nunito, © 2014 The Nunito Project Authors | OFL-1.1 |
| `packages/engine/src/assets/fonts/Numbers-Rounded.woff2` | Numbers Rounded, digits derived from Nunito, © 2014 The Nunito Project Authors | OFL-1.1 |
| `packages/engine/src/assets/fonts/PlaywriteBEVLG-Regular.woff2` | Playwrite BE VLG, © 2023 The Playwrite Project Authors | OFL-1.1 |
| `packages/engine/src/assets/fonts/RubikBubbles-Regular.woff2` | Rubik Bubbles, © 2020 The Rubik Filtered Project Authors | OFL-1.1 |
| `packages/engine/src/assets/fonts/Sedan-Regular.woff2` | Sedan, © 2023 The Sedan Project Authors | OFL-1.1 |
| `packages/engine/src/assets/fonts/SuezOne-Regular.woff2` | Suez One, © 2016 Michal Sahar | OFL-1.1 |
| `packages/emoji-noto/images/**` | Noto Color Emoji, © Google LLC and the Noto Emoji authors | Apache-2.0, OFL-1.1 |
| `packages/adapter-memory/src/assets/*` | Laleo, synthesized; see its [README](../packages/adapter-memory/src/assets/README.md) | GPL-3.0-only |
| `packages/language-detector-fasttext/src/fasttext.wasm` | fastText and its language identification model. Not part of the default build; see its [README](../packages/language-detector-fasttext/README.md) | MIT, CC-BY-SA-3.0 |
| `packages/engine/src/lib/tlottie/*.wasm` | [tlottie](https://github.com/dkaraush/tlottie) | MIT |
| `packages/engine/src/lib/widget-sandbox/nova/prebuilt/nova.wasm` | [Nova](https://github.com/trynova/nova), see the sandbox's [NOTICE.md](../packages/engine/src/lib/widget-sandbox/NOTICE.md) | MPL-2.0, MIT, Apache-2.0 and others, all in `nova/LICENSES.txt` |
| `packages/engine/src/lib/speech/*.wasm` | [tinyasr](https://github.com/dkaraush/tinyasr) and [tinylid](https://github.com/dkaraush/tinylid), see their [README](../packages/engine/src/lib/speech/README.md) | GPL-3.0-or-later |
| `apps/desktop/icons/**` | Laleo | GPL-3.0-only |
| `apps/desktop/fonts/Roboto-Bold.ttf` | Roboto 3.009, © 2011 The Roboto Project Authors | OFL-1.1 |
| `tests/e2e/__screenshots__/**`, `docs/showcase/*` | Laleo | GPL-3.0-only |

Two fonts come from npm packages and have no file here: Vazirmatn (© 2015 The Vazirmatn Project Authors) and Noto Sans Arabic (© 2022 The Noto Project Authors), both OFL-1.1.

The build puts the license texts for fonts and emoji into `asset-licenses.txt` and those of the bundled packages into `third-party-licenses.md`, next to `index.html`.
