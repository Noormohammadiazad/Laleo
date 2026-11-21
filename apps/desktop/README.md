# Desktop template

A [Tauri](https://tauri.app/) shell that shows a deployed Laleo web app in a native window on macOS, Windows and Linux. It is optional: the web app does not depend on it, and `npm run verify` does not build it.

The template has no update server, signing identity or release workflow. Those belong to the product built on it; see [What a product adds](#what-a-product-adds).

## Run and build

[Install Rust and the system libraries for your platform](https://tauri.app/start/prerequisites/) first. Each platform is built on that platform. Run the commands from the repository root:

- `npm run tauri:dev` starts the web app's dev server and opens it in the desktop window.
- `npm run tauri:build` builds an unsigned installer into `apps/desktop/target/release/bundle/`.
- `npm run tauri <command>` runs any other [Tauri CLI](https://tauri.app/reference/cli/) command.

The window loads the web app from an address that is compiled in. It is `http://localhost:1234` unless `BASE_URL` names another one:

```bash
BASE_URL=https://chat.example.org/ npm run tauri:build
```

Set `build.frontendDist` and `build.devUrl` in `tauri.conf.json` to the same address: Tauri treats that origin as the app's own and gives only it access to the commands below.

## Frame rate on macOS

On displays faster than 60 Hz, such as ProMotion, WKWebView keeps page rendering updates (`requestAnimationFrame`, style, layout and main-thread animations) near 60 fps. `apps/desktop/src/webkit.rs` turns off WebKit's internal `PreferPageRenderingUpdatesNear60FPSEnabled` feature in the `WKWebViewConfiguration` of each window, so the app renders at the display rate.

This uses private WebKit API (`+[WKPreferences _features]` and `-[WKPreferences _setEnabled:forFeature:]`), which is fine for direct distribution but not for the Mac App Store. If the API is missing, the app logs a warning and keeps the 60 fps cap. The configuration can only be created on the main thread, so `open_new_window` moves window creation there on macOS.

## Branding

`npm run brand:apply` writes the product name, bundle identifier, copyright line, link scheme and package name from `packages/engine/brand/brand.config.ts` into `tauri.conf.json` and `Cargo.toml`, and draws every icon in `icons/` from `brand/logo.svg`. Edit the brand files, not the copies here.

## How it works

- **Commands.** The web app reaches the shell through `window.tauri` (`packages/engine/src/util/tauri/initTauriApi.ts`, types in `packages/engine/src/types/tauri.ts`): window title, unread counter, a new window, menu translations. A new Rust command goes into `src/lib.rs`, `build.rs`, that file and `capabilities/default.json`.
- **Capabilities.** `capabilities/default.json` lists everything the web app may call. Keep it minimal, and write a command of your own in Rust rather than granting the page a broad permission.
- **Links.** The operating system opens links with the brand's scheme in the app (`src/deeplink.rs`), which passes them to the web app.
- **Tray.** `src/tray/` draws the unread counter on the tray icon with the bundled Roboto Bold (`fonts/`, OFL-1.1).
- **Title bar.** On macOS `src/mac.rs` places the window buttons over the page, because Tauri's overlay title bar [does not keep their position](https://github.com/tauri-apps/tauri/issues/13044).
- **Notifications.** The notification plugin replaces the web `Notification` API. A click on a notification [cannot open its chat yet](https://github.com/tauri-apps/plugins-workspace/issues/1903).
- **Developer tools** are on through the `devtools` feature in `Cargo.toml`. Remove it for a release that should not have them.

## What a product adds

- **Updates.** Add `tauri-plugin-updater` to `Cargo.toml`, register it in `src/lib.rs`, allow `updater:default` in the capabilities, and put your endpoint and public key into `tauri.conf.json` ([guide](https://tauri.app/plugin/updater/)). The web app already asks for updates and shows its Update button once the plugin answers.
- **Signing.** Set up [macOS](https://tauri.app/distribute/sign/macos/) and [Windows](https://tauri.app/distribute/sign/windows/) signing in your own release pipeline.
